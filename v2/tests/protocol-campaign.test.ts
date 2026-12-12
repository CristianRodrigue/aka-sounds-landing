import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { handlePurchaseDownload } from "../app/api/purchase-access/download/handler";
import { discountedMinorUnits } from "../lib/campaigns/halloween-2026";
import {
  CHRISTMAS_PUBLIC_PERCENT, CHRISTMAS_RETURNING_PERCENT, PROTOCOL_ENDS_AT, PROTOCOL_PRESET_COUNT, protocolEditions,
} from "../lib/campaigns/protocol-editions";
import { processReceiptEvent } from "../lib/commerce/fulfillment-service";
import { createGcsAdapter } from "../lib/commerce/gcs";
import { resolvePaddleEnvironment } from "../lib/commerce/paddle-customer";
import { verifyOfficialPaddleWebhook } from "../lib/commerce/paddle-verifier";
import { protocolCatalog } from "../lib/commerce/protocol-catalog";
import { createPurchaseSessionCredentials, readPurchaseAccessStatus } from "../lib/commerce/purchase-access";
import { InMemoryReceiptStore } from "../lib/commerce/receipt-store";
import { canonicalCommerceModel, validateCommerceModel } from "../lib/commerce/server-catalog";
import { handleV2Webhook } from "../lib/commerce/webhook-handler";

const editions = ["preset", "project", "bundle", "free"] as const;
test("Protocol's approved prices, pack counts and Bogotá expiry", () => {
  assert.equal(PROTOCOL_PRESET_COUNT, 82);
  assert.equal(new Date(PROTOCOL_ENDS_AT).toISOString(), "2027-01-01T04:59:00.000Z");
  assert.equal(protocolEditions.preset.amount + protocolEditions.project.amount - protocolEditions.bundle.amount, 825);
  assert.deepEqual(editions.map((key) => discountedMinorUnits(protocolEditions[key].amount, CHRISTMAS_PUBLIC_PERCENT)), [2099, 1749, 3271, 0]);
  assert.deepEqual(editions.map((key) => discountedMinorUnits(protocolEditions[key].amount, CHRISTMAS_RETURNING_PERCENT)), [1649, 1374, 2570, 0]);
});

test("Protocol catalog adds four unique offers in each Paddle environment", () => {
  assert.deepEqual(validateCommerceModel(canonicalCommerceModel), []);
  const { offers } = protocolCatalog();
  assert.equal(offers.length, 4);
  assert.equal(new Set(offers.map((offer) => offer.paddleProductId)).size, 4);
  for (const offer of offers) {
    assert.match(offer.paddle.live.priceId, /^pri_[a-z0-9]{26}$/);
    assert.match(offer.paddle.live.productId, /^pro_[a-z0-9]{26}$/);
    assert.ok(offer.paddle.sandbox);
    assert.match(offer.paddle.sandbox.priceId, /^pri_[a-z0-9]{26}$/);
    assert.match(offer.paddle.sandbox.productId, /^pro_[a-z0-9]{26}$/);
    assert.notEqual(offer.paddle.live.priceId, offer.paddle.sandbox.priceId);
    assert.notEqual(offer.paddle.live.productId, offer.paddle.sandbox.productId);
  }
});

test("Each checkout completion reaches its own private download through the existing webhook and grant flow", async () => {
  const environment = resolvePaddleEnvironment();
  assert.ok(environment.valid);
  const { offers } = protocolCatalog();
  const receiptStore = new InMemoryReceiptStore();
  const signatureSecret = "protocol-local-test-webhook-secret";
  const requests: string[] = [];
  const transactionEmails: string[] = [];
  const zipObjects = [
    "AKA_SOUNDS_HARD_DANCE_PROTOCOL_SERUM_2_PRESET_PACK.zip",
    "AKA_SOUNDS_HARD_DANCE_PROTOCOL_FL_STUDIO_PROJECT.zip",
    "AKA_SOUNDS_HARD_DANCE_PROTOCOL_COMPLETE_BUNDLE.zip",
    "AKA_SOUNDS_HARD_DANCE_PROTOCOL_FREE_EDITION.zip",
  ];
  const signer = createGcsAdapter({
    signerUrl: "https://signer.example.test/api/sign",
    signerSecret: "unit-test-key",
    fetchImpl: async (_input, init) => {
      const { objectName } = JSON.parse(String(init?.body)) as { objectName: string };
      requests.push(objectName);
      return Response.json({ url: `https://signed.example.test/${objectName}` });
    },
  });

  assert.equal((await handlePurchaseDownload(new Request("https://download.akasounds.com/api/purchase-access/download"), { store: receiptStore, gcs: signer })).status, 403);

  for (const [index, offer] of offers.entries()) {
    const mapping = environment.name === "sandbox" ? offer.paddle.sandbox : offer.paddle.live;
    assert.ok(mapping);
    const { priceId, productId } = mapping;
    const session = createPurchaseSessionCredentials();
    await receiptStore.createPurchaseAccessSession({
      ...session, fulfillmentOfferId: offer.id, priceId, productId,
    });
    const eventId = `protocol_qa_event_${index}`;
    const payload = JSON.stringify({
      event_type: "transaction.completed",
      event_id: eventId,
      data: {
        id: `protocol_qa_txn_${index}`,
        status: "completed",
        customer_id: "protocol_qa_customer",
        items: [{
          price: {
            id: priceId, product_id: productId,
            unit_price: { amount: String(protocolEditions[editions[index]].amount), currency_code: "USD" },
            quantity: { minimum: 1, maximum: 1 },
          },
          quantity: 1,
        }],
        payments: [],
        custom_data: { purchase_session_id: session.sessionId },
      },
    });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", signatureSecret).update(`${timestamp}:${payload}`).digest("hex");
    const response = await handleV2Webhook(new Request("https://local.test/api/webhook", {
      method: "POST", body: payload, headers: { "Paddle-Signature": `ts=${timestamp};h1=${signature}` },
    }), {
      verify: (body, header) => verifyOfficialPaddleWebhook(body, header, signatureSecret),
      receiptStore,
      bindPurchaseSession: (binding) => receiptStore.bindPurchaseAccessSession(binding),
    });
    assert.deepEqual({ status: response.status, body: await response.json() }, {
      status: 200, body: { status: "RECEIVED", event_id: eventId },
    });
    assert.equal((await readPurchaseAccessStatus(receiptStore, session.sessionId, session.browserSecret)).status, "PENDING");

    const processed = await processReceiptEvent(eventId, {
      receiptStore, gcs: signer,
      customer: { getCustomer: async (id) => ({ accepted: true, value: { id, email: "qa@example.test", marketingConsent: false } }) },
      resend: { sendTransactionEmail: async ({ downloadUrl }) => {
        transactionEmails.push(downloadUrl);
        return { accepted: true };
      } },
    });
    assert.equal(processed.body.status, "FULFILLED", offer.id);

    const access = await readPurchaseAccessStatus(receiptStore, session.sessionId, session.browserSecret);
    assert.equal(access.status, "READY", offer.id);
    if (access.status !== "READY") throw Error("Expected a checkout download grant");
    for (const url of [access.downloadUrl, transactionEmails[index]]) {
      const download = await handlePurchaseDownload(new Request(url), { store: receiptStore, gcs: signer });
      assert.equal(download.status, 302);
      assert.equal(download.headers.get("location"), `https://signed.example.test/${zipObjects[index]}`);
    }
  }
  assert.deepEqual(requests, zipObjects.flatMap((objectName) => [objectName, objectName, objectName]));
});
