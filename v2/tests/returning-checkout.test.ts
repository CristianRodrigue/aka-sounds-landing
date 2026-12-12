import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "../app/api/purchase-access/returning/route";
import { protocolCatalog } from "../lib/commerce/protocol-catalog";
import { createPaddleReturningCheckout } from "../lib/commerce/paddle-returning-checkout";
import { InMemoryReceiptStore } from "../lib/commerce/receipt-store";
import { createReturningCheckoutCodeSender, handleReturningCheckout } from "../lib/commerce/returning-checkout";
import type { ReturningCheckoutProofStore } from "../lib/commerce/returning-checkout-store";

const qaEmail = "checkout-buyer@example.test";
const customerId = "ctm_00000000000000000000000001";
const transactionId = "txn_00000000000000000000000001";
const discountId = "dsc_00000000000000000000000001";
const purchasePrice = protocolCatalog().offers[0].paddle.sandbox!;
const freePrice = protocolCatalog().offers[3].paddle.sandbox!;
const checkoutPrice = protocolCatalog().offers[2].paddle.sandbox!;
const now = Date.parse("2026-12-11T21:00:00Z");
const key = "pdl_sdbx_apikey_" + "0".repeat(26) + "_" + "1".repeat(22) + "_000";
process.env.PADDLE_ENVIRONMENT = "sandbox";

function request(body: object, origin = "http://localhost:3031") {
  return new Request("http://localhost:3031/api/purchase-access/returning", {
    method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(body),
  });
}

function checkoutFixture(paid: boolean, useNextPage = false) {
  const record = { status: "completed", customer_id: customerId, subscription_id: null };
  const sandboxMapping = paid ? purchasePrice : freePrice;
  const total = paid ? "2999" : "0";
  const purchase = {
    ...record,
    items: [{ price: { id: sandboxMapping.priceId, product_id: sandboxMapping.productId } }],
    details: { totals: { grand_total: total }, line_items: [{ price_id: sandboxMapping.priceId, totals: { total } }] },
    payments: paid ? [{ status: "captured", amount: total, captured_at: "2026-12-11T18:00:00Z" }] : [],
  };
  const outbound: Array<{ path: string; payload: Record<string, unknown> | null }> = [];
  const paddle = createPaddleReturningCheckout(key, async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://sandbox-api.paddle.com");
    const payload = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null;
    outbound.push({ path: url.pathname, payload });
    if (url.pathname === "/customers") {
      assert.equal(url.searchParams.get("email"), qaEmail);
      return Response.json({ data: [{ id: customerId, email: qaEmail, status: "active" }] });
    }
    if (url.pathname === `/customers/${customerId}/auth-token`) {
      assert.equal(init?.method, "POST");
      assert.equal(init?.body, undefined);
      return Response.json({ data: { customer_auth_token: "pca_test_token", expires_at: new Date(Date.now() + 60_000).toISOString() } });
    }
    assert.equal(url.pathname, "/transactions");
    if (init?.method === "GET") {
      assert.equal(url.searchParams.get("customer_id"), customerId);
      if (useNextPage && !url.searchParams.has("after")) {
        return Response.json({ data: [], meta: { pagination: { has_more: true, next: `${url.origin}/transactions?after=txn_sandbox_cursor` } } });
      }
      return Response.json({ data: [purchase] });
    }
    assert.equal(url.searchParams.get("include"), "discount");
    return Response.json({ data: {
      id: transactionId, customer_id: customerId, status: "draft", discount_id: discountId,
      discount: { id: discountId, amount: "45.00", type: "percentage", mode: "custom", enabled_for_checkout: false },
    } });
  });

  let saved: Parameters<ReturningCheckoutProofStore["issue"]>[0] | undefined;
  let code = "";
  const proofs: ReturningCheckoutProofStore = {
    async issue(input) { saved = input; return true; },
    async consume(input) {
      if (!saved || input.sessionId !== saved.sessionId || input.emailKey !== saved.emailKey || input.codeDigest !== saved.codeDigest) return null;
      const verified = saved.customerId;
      saved = undefined;
      return verified;
    },
  };
  const handler = (body: object) => handleReturningCheckout(request(body), {
    startsAt: Date.parse("2026-12-01T05:00:00Z"),
    allowedEmail: qaEmail, proofSecret: "sandbox-proof-secret-only-for-tests", sessions, proofs, paddle,
    sendCode: async (recipient, issuedCode) => { assert.equal(recipient, qaEmail); code = issuedCode; },
    now: () => now,
  });
  const sessions = new InMemoryReceiptStore();
  return { handler, outbound, code: () => code };
}

test("mailbox verification creates a single buyer-linked 45% transaction without a public promo ID", async () => {
  const fixture = checkoutFixture(true, true);
  const start = await fixture.handler({ action: "send", email: qaEmail.toUpperCase(), priceId: checkoutPrice.priceId });
  assert.equal(start.status, 202);
  const { session } = await start.json();
  assert.match(fixture.code(), /^\d{6}$/);
  const verify = { action: "verify", ...session, email: qaEmail, code: fixture.code(), discount_id: discountId };
  assert.equal((await fixture.handler({ ...verify, browserSecret: "x".repeat(43) })).status, 401);
  const wrongCode = fixture.code() === "000000" ? "000001" : "000000";
  assert.equal((await fixture.handler({ ...verify, code: wrongCode })).status, 401);

  const confirmed = await fixture.handler(verify);
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.headers.get("cache-control"), "no-store");
  assert.deepEqual(await confirmed.json(), { status: "CHECKOUT_READY", transactionId, customerAuthToken: "pca_test_token" });
  assert.equal((await fixture.handler(verify)).status, 401);

  const transactions = fixture.outbound.filter((call) => call.path === "/transactions" && call.payload);
  assert.equal(transactions.length, 1);
  assert.deepEqual(transactions[0].payload, {
    collection_mode: "automatic", customer_id: customerId,
    items: [{ price_id: checkoutPrice.priceId, quantity: 1 }],
    custom_data: { purchase_session_id: session.sessionId },
    discount: { type: "percentage", amount: "45", recur: false, description: "AKA Sounds Christmas returning customer offer" },
  });
});

test("verified free-only buyer cannot mint a discounted Sandbox transaction", async () => {
  const fixture = checkoutFixture(false);
  const issued = await fixture.handler({ action: "send", email: qaEmail, priceId: checkoutPrice.priceId });
  const { session } = await issued.json();
  const result = await fixture.handler({ action: "verify", email: qaEmail, code: fixture.code(), ...session });
  assert.equal(result.status, 403);
  assert.deepEqual(await result.json(), { status: "NOT_ELIGIBLE" });
  assert.equal(fixture.outbound.some((call) => call.payload !== null), false);
});

test("free checkouts and emails outside the single Sandbox inbox cannot request a returning checkout", async () => {
  const fixture = checkoutFixture(true);
  assert.equal((await fixture.handler({ action: "send", email: qaEmail, priceId: freePrice.priceId })).status, 404);
  assert.equal((await fixture.handler({ action: "send", email: "another@example.test", priceId: checkoutPrice.priceId })).status, 202);
  assert.equal(fixture.code(), "");
  assert.deepEqual(fixture.outbound, []);
});

test("verification email uses the existing transactional sender and carries an idempotency key", async () => {
  const send = createReturningCheckoutCodeSender("stub-api-key", "AKA SOUNDS <info@example.test>", async (input, init) => {
    assert.equal(String(input), "https://api.resend.com/emails");
    assert.equal(new Headers(init?.headers).get("Idempotency-Key"), "aka-returning-verify/session-test");
    const payload = JSON.parse(String(init?.body));
    assert.deepEqual(payload.to, [qaEmail]);
    assert.match(payload.text, /123456.*10 minutes/);
    assert.doesNotMatch(payload.subject, /123456|discount/i);
    return new Response(null, { status: 202 });
  });
  await send(qaEmail, "123456", "session-test");
});

test("the route stays disabled in Live and a Live key cannot initialize the Sandbox client", async () => {
  const oldEnvironment = process.env.PADDLE_ENVIRONMENT;
  const oldFlag = process.env.AKA_RETURNING_CHECKOUT_SANDBOX_ENABLED;
  try {
    process.env.PADDLE_ENVIRONMENT = "production";
    process.env.AKA_RETURNING_CHECKOUT_SANDBOX_ENABLED = "true";
    const response = await POST(request({ action: "send", email: qaEmail, priceId: checkoutPrice.priceId }));
    assert.equal(response.status, 404);
    assert.throws(() => createPaddleReturningCheckout(key.replace("sdbx", "live")), /PADDLE_SANDBOX_KEY_REQUIRED/);
  } finally {
    if (oldEnvironment === undefined) delete process.env.PADDLE_ENVIRONMENT;
    else process.env.PADDLE_ENVIRONMENT = oldEnvironment;
    if (oldFlag === undefined) delete process.env.AKA_RETURNING_CHECKOUT_SANDBOX_ENABLED;
    else process.env.AKA_RETURNING_CHECKOUT_SANDBOX_ENABLED = oldFlag;
  }
});
