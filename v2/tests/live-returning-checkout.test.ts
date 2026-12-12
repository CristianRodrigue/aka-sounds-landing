import assert from "node:assert/strict";
import { test } from "node:test";
import { getLiveReturningCheckoutConfig } from "../lib/campaigns/christmas-returning-config";
import { PROTOCOL_ENDS_AT } from "../lib/campaigns/protocol-editions";
import { returningLivePriceIds } from "../lib/commerce/christmas-checkout-discount";
import { createPaddleReturningCheckout } from "../lib/commerce/paddle-returning-checkout";
import { protocolCatalog } from "../lib/commerce/protocol-catalog";

const privateId = "dsc_" + "1".repeat(26);
const publicId = "dsc_" + "2".repeat(26);
const customerId = "ctm_" + "1".repeat(26);
const transactionId = "txn_" + "1".repeat(26);
const testKey = "pdl_live_apikey_" + "0".repeat(26) + "_" + "1".repeat(22) + "_000";
const expiresAt = Date.parse(PROTOCOL_ENDS_AT);
const beforeExpiry = expiresAt - 60_000;
const live = { id: privateId, expiresAt, priceIds: returningLivePriceIds };
const privateDiscount = {
  id: privateId, mode: "standard", type: "percentage", amount: "45.00", status: "active", code: null,
  recur: false, enabled_for_checkout: false, expires_at: new Date(expiresAt).toISOString(), restrict_to: [...returningLivePriceIds],
};
const checkoutInput = {
  customer_id: customerId,
  items: [{ price_id: protocolCatalog().offers[0].paddle.live.priceId, quantity: 1 }],
  custom_data: { purchase_session_id: "checkout-session" },
  discount: { type: "percentage", amount: "45", description: "Returning customer offer", recur: false },
} as const;

test("Live returning checkout requires both flags, a bounded window, and a private discount distinct from the 30%", () => {
  const configuration = {
    PADDLE_ENVIRONMENT: "production", AKA_CHRISTMAS_2026_ENABLED: "true", AKA_CHRISTMAS_2026_STARTS_AT: "2026-12-11T00:00:00-05:00",
    AKA_RETURNING_CHECKOUT_LIVE_ENABLED: "false", PADDLE_LIVE_RETURNING_DISCOUNT_ID: privateId, AKA_CHRISTMAS_2026_EXISTING_PACKS_DISCOUNT_ID: publicId,
  };
  assert.equal(getLiveReturningCheckoutConfig(configuration), null);
  configuration.AKA_RETURNING_CHECKOUT_LIVE_ENABLED = "true";
  assert.equal(getLiveReturningCheckoutConfig(configuration)?.window.endsAt, expiresAt);
  assert.equal(getLiveReturningCheckoutConfig({ ...configuration, PADDLE_LIVE_RETURNING_DISCOUNT_ID: publicId }), null);
  assert.equal(getLiveReturningCheckoutConfig({ ...configuration, AKA_CHRISTMAS_2026_STARTS_AT: "2026-12-11T05:00:00Z" }), null);
  assert.equal(getLiveReturningCheckoutConfig({ ...configuration, AKA_CHRISTMAS_2026_ENDS_AT: "2027-01-03T00:00:00-05:00" })?.window.endsAt, expiresAt);
});

test("the Live provider attaches only the verified private 45% and returns a customer-bound checkout", async (t) => {
  t.mock.method(Date, "now", () => beforeExpiry);
  assert.equal(new Set(returningLivePriceIds).size, 5);
  assert.equal(returningLivePriceIds.includes(protocolCatalog().offers[3].paddle.live.priceId), false);
  const calls: string[] = [];
  const paddle = createPaddleReturningCheckout(testKey, async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://api.paddle.com");
    calls.push(url.pathname);
    if (url.pathname === `/discounts/${privateId}`) return Response.json({ data: privateDiscount });
    if (url.pathname === `/customers/${customerId}/auth-token`) {
      assert.equal(init?.method, "POST");
      assert.equal(init?.body, undefined);
      return Response.json({ data: { customer_auth_token: "pca_test_token", expires_at: new Date(expiresAt).toISOString() } });
    }
    assert.equal(url.pathname, "/transactions");
    assert.equal(url.searchParams.get("include"), "discount");
    assert.deepEqual(JSON.parse(String(init?.body)), {
      collection_mode: "automatic", customer_id: customerId, items: checkoutInput.items,
      custom_data: checkoutInput.custom_data, discount_id: privateId,
    });
    return Response.json({ data: { id: transactionId, customer_id: customerId, status: "draft", discount_id: privateId, discount: privateDiscount } });
  }, live);
  assert.deepEqual(await paddle.createPrivateCheckout(checkoutInput), { transactionId, customerAuthToken: "pca_test_token" });
  assert.deepEqual(calls, [`/discounts/${privateId}`, `/customers/${customerId}/auth-token`, "/transactions"]);
});

test("Live refuses to create a checkout if the discount is public, mis-scoped, or past the cutoff", async (t) => {
  const clock = t.mock.method(Date, "now", () => beforeExpiry);
  for (const change of [
    { enabled_for_checkout: true },
    { code: "PUBLIC45" },
    { amount: "30" },
    { status: "expired" },
    { expires_at: new Date(expiresAt + 1000).toISOString() },
    { restrict_to: [...returningLivePriceIds, protocolCatalog().offers[3].paddle.live.priceId] },
  ]) {
    const paddle = createPaddleReturningCheckout(testKey, async (input) => {
      assert.equal(new URL(String(input)).pathname, `/discounts/${privateId}`);
      return Response.json({ data: { ...privateDiscount, ...change } });
    }, live);
    await assert.rejects(paddle.createPrivateCheckout(checkoutInput), /PADDLE_LIVE_RETURNING_DISCOUNT_MISCONFIGURED/);
  }
  clock.mock.mockImplementation(() => expiresAt);
  const expired = createPaddleReturningCheckout(testKey, async () => assert.fail("An expired checkout must never call Paddle"), live);
  await assert.rejects(expired.createPrivateCheckout(checkoutInput), /PADDLE_LIVE_RETURNING_OFFER_NOT_ALLOWED/);
});

test("Live purchase history requires net totals so a refund cannot be mistaken for an eligible purchase", async () => {
  const adjusted = { details: { adjusted_totals: { grand_total: "0" } } };
  const paddle = createPaddleReturningCheckout(testKey, async (input) => {
    assert.equal(new URL(String(input)).searchParams.get("include"), "adjustments_totals");
    return Response.json({ data: [{ details: { totals: { grand_total: "2999" } } }, adjusted] });
  }, live);
  const page = await paddle.completedPurchasePages(customerId).next();
  assert.deepEqual(page, { done: false, value: [adjusted] });
});
