import assert from "node:assert/strict";
import { test } from "node:test";
import { discountedMinorUnits } from "../lib/campaigns/halloween-2026";
import { PROTOCOL_ENDS_AT, protocolEditions } from "../lib/campaigns/protocol-editions";
import { decideChristmasCheckoutDiscount } from "../lib/commerce/christmas-checkout-discount";
import { protocolCatalog } from "../lib/commerce/protocol-catalog";
import { canonicalCommerceModel } from "../lib/commerce/server-catalog";

const buyer = "ctm_00000000000000000000000001";
const anotherBuyer = "ctm_00000000000000000000000002";
const discountId = "dsc_00000000000000000000000001";
const now = Date.parse("2026-12-11T21:00:00Z");
const activeCampaign = { mode: "live", discountId, startsAt: Date.parse("2026-12-01T05:00:00Z"), endsAt: Date.parse(PROTOCOL_ENDS_AT) } as const;
const { offers } = protocolCatalog();

function sandboxOffer(edition: keyof typeof protocolEditions) {
  const offer = offers.find((entry) => entry.catalogProductSlug === protocolEditions[edition].slug)?.paddle.sandbox;
  assert.ok(offer?.productId);
  return { priceId: offer.priceId, productId: offer.productId };
}

// Use the verified Sandbox prices and totals from the prior checkout run. Customer and payment records are QA fixtures.
function purchase(edition: keyof typeof protocolEditions) {
  const { priceId, productId } = sandboxOffer(edition);
  const total = String(protocolEditions[edition].amount);
  return {
    status: "completed", customer_id: buyer, subscription_id: null,
    items: [{ price: { id: priceId, product_id: productId } }],
    details: { totals: { grand_total: total }, adjusted_totals: { grand_total: total }, line_items: [{ price_id: priceId, totals: { total } }] },
    payments: edition === "free" ? [] : [{ status: "captured", amount: total, captured_at: "2026-12-11T19:57:00Z" }],
  };
}

const base = { campaign: activeCampaign, checkoutPriceId: sandboxOffer("preset").priceId, environment: "sandbox", now } as const;
type Input = Parameters<typeof decideChristmasCheckoutDiscount>[0];
type Purchase = NonNullable<Input["verifiedBuyer"]>["purchases"][number];

function decide(purchases: readonly Purchase[], overrides: Partial<Input> = {}) {
  return decideChristmasCheckoutDiscount({ ...base, verifiedBuyer: { customerId: buyer, purchases }, ...overrides });
}

test("a verified former paid buyer receives one private 45% discount bound to their Paddle customer", () => {
  for (const edition of ["preset", "project", "bundle"] as const) {
    const result = decide([purchase("project"), purchase("free")], { checkoutPriceId: sandboxOffer(edition).priceId });
    assert.equal(result.kind, "returning");
    assert.equal(result.percent, 45);
    assert.equal(result.paddle.customer_id, buyer);
    assert.equal(result.paddle.discount.amount, "45");
    assert.equal(result.paddle.discount.recur, false);
    assert.equal(Object.hasOwn(result.paddle, "discount_id"), false);
  }
});

test("a free-only customer, new customer, and unverified customer only receive the public offer", () => {
  const expected = { kind: "public", percent: 30, paddle: { discount_id: discountId } };
  assert.deepEqual(decide([purchase("free")]), expected);
  assert.deepEqual(decide([]), expected);
  assert.deepEqual(decide([purchase("preset")], { verifiedBuyer: null }), expected);
});

test("other customers' purchases, uncaptured payments, fully refunded sales, and future payments cannot unlock 45%", () => {
  const paid = purchase("preset");
  const invalid = [
    { ...paid, customer_id: anotherBuyer },
    { ...paid, status: "paid" },
    { ...paid, payments: [{ ...paid.payments[0], status: "authorized" }] },
    { ...paid, payments: [{ ...paid.payments[0], captured_at: new Date(now).toISOString() }] },
    { ...paid, details: { ...paid.details, adjusted_totals: { grand_total: "0" } } },
    { ...paid, details: { ...paid.details, totals: { grand_total: "0" } }, payments: [] },
    { ...paid, subscription_id: "sub_00000000000000000000000001" },
    { ...paid, items: [{ price: { id: paid.items[0].price.id, product_id: "pro_00000000000000000000000001" } }] },
    { ...paid, details: undefined },
  ];
  for (const row of invalid) assert.equal(decide([row]).percent, 30);
  assert.equal(decide([{ ...paid, details: { ...paid.details, adjusted_totals: { grand_total: "2499" } } }]).percent, 45);
});

test("free targets, unknown targets, inactive campaigns, and expired promotions receive no discount", () => {
  const history = [purchase("preset")];
  const variants: Partial<Input>[] = [
    { checkoutPriceId: sandboxOffer("free").priceId },
    { checkoutPriceId: "pri_00000000000000000000000001" },
    { environment: "production" },
    { campaign: null },
    { campaign: { mode: "preview" } },
    { now: activeCampaign.startsAt - 1 },
    { now: activeCampaign.endsAt },
    { now: activeCampaign.endsAt, campaign: { ...activeCampaign, endsAt: activeCampaign.endsAt + 60000 } },
  ];
  for (const input of variants) assert.deepEqual(decide(history, input), { kind: "none", percent: 0 });
});

test("the return offer covers all five commercial products and preserves the base bundle price", () => {
  const paidProducts = canonicalCommerceModel.products.filter((product) => product.kind === "paid");
  assert.equal(paidProducts.length, 5);
  const legacy = canonicalCommerceModel.offers.find((offer) => offer.catalogProductSlug === "hardtechno-essentials-vol-1");
  assert.ok(legacy?.paddle.live.productId);
  const legacyPriceId = legacy.historicalPriceIds[0];
  assert.ok(legacyPriceId);
  const paid = purchase("preset");
  const legacyPurchase = {
    ...paid,
    items: [{ price: { id: legacyPriceId, product_id: legacy.paddle.live.productId } }],
    details: { ...paid.details, line_items: [{ price_id: legacyPriceId, totals: { total: "2999" } }] },
  };
  for (const product of paidProducts) {
    const target = canonicalCommerceModel.offers.find((offer) => offer.catalogProductSlug === product.slug);
    assert.ok(target);
    assert.equal(decide([legacyPurchase], { environment: "production", checkoutPriceId: target.paddle.live.priceId }).percent, 45);
  }
  assert.equal(protocolEditions.bundle.amount, 4673);
  assert.equal(discountedMinorUnits(protocolEditions.bundle.amount, decide([]).percent), 3271);
  assert.equal(discountedMinorUnits(protocolEditions.bundle.amount, decide([paid]).percent), 2570);
});
