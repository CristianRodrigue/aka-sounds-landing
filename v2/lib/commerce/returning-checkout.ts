import { createHmac, randomInt } from "node:crypto";
import { PROTOCOL_ENDS_AT } from "../campaigns/protocol-editions";
import { decideChristmasCheckoutDiscount, isChristmasCommercialPrice } from "./christmas-checkout-discount";
import { resolvePaddleEnvironment } from "./paddle-customer";
import type { createPaddleReturningCheckout } from "./paddle-returning-checkout";
import { createPurchaseSessionCredentials, isValidPurchaseSessionId, purchaseOfferForPrice, secretMatchesHash, type PurchaseAccessStore } from "./purchase-access";
import type { ReturningCheckoutProofStore } from "./returning-checkout-store";

type CheckoutDependencies = {
  readonly startsAt: number;
  readonly proofSecret: string;
  readonly proofs: ReturningCheckoutProofStore;
  readonly sessions: Pick<PurchaseAccessStore, "createPurchaseAccessSession" | "getPurchaseAccessSession">;
  readonly paddle: ReturnType<typeof createPaddleReturningCheckout>;
  readonly sendCode: (email: string, code: string, sessionId: string) => Promise<void>;
  readonly now?: () => number;
} & ({ readonly allowedEmail: string; readonly live?: never } | {
  readonly allowedEmail?: never;
  readonly live: {
    readonly endsAt: number;
    readonly clientAddress: string;
    readonly reserveRequest: (ipKey: string) => Promise<boolean>;
    readonly schedule: (task: () => Promise<void>) => void;
  };
});

export function normalizeReturningCheckoutEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email) ? email : null;
}

function proofHash(secret: string, ...parts: string[]) {
  return createHmac("sha256", secret).update(JSON.stringify(parts)).digest("hex");
}

function json(body: object, status: number) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function handleReturningCheckout(request: Request, dependencies: CheckoutDependencies): Promise<Response> {
  const now = dependencies.now ?? Date.now;
  const endsAt = Math.min(dependencies.live?.endsAt ?? Infinity, Date.parse(PROTOCOL_ENDS_AT));
  const startedAt = now();
  const environment = resolvePaddleEnvironment();
  if (!environment.valid || environment.name !== (dependencies.live ? "production" : "sandbox")
    || !(dependencies.startsAt <= startedAt && startedAt < endsAt)) return json({ status: "UNAVAILABLE" }, 404);

  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return json({ status: "INVALID_REQUEST" }, 413);
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return json({ status: "INVALID_REQUEST" }, 400);
    body = value as Record<string, unknown>;
  } catch {
    return json({ status: "INVALID_REQUEST" }, 400);
  }

  const email = normalizeReturningCheckoutEmail(body.email);
  if (!email) return json({ status: "INVALID_REQUEST" }, 400);
  const emailKey = proofHash(dependencies.proofSecret, "email", email);
  const emailAllowed = Boolean(dependencies.live) || email === dependencies.allowedEmail;

  try {
    if (body.action === "send") {
      if (typeof body.priceId !== "string" || !isChristmasCommercialPrice(body.priceId, environment)) return json({ status: "UNAVAILABLE" }, 404);
      const offer = purchaseOfferForPrice(body.priceId);
      if (!offer) return json({ status: "UNAVAILABLE" }, 404);

      const { offerId: fulfillmentOfferId, priceId, productId } = offer;
      const { browserSecretHash, createdAt, ...session } = createPurchaseSessionCredentials(startedAt);
      async function issueCode(recipient: string) {
        const customerId = await dependencies.paddle.findCustomer(recipient);
        if (!customerId || now() >= endsAt) return;
        const code = randomInt(100_000, 1_000_000).toString();
        await dependencies.sessions.createPurchaseAccessSession({ ...session, browserSecretHash, createdAt, fulfillmentOfferId, priceId, productId });
        const codeDigest = proofHash(dependencies.proofSecret, "code", emailKey, session.sessionId, code);
        const issued = await dependencies.proofs.issue({ emailKey, sessionId: session.sessionId, customerId, codeDigest });
        if (issued) await dependencies.sendCode(recipient, code, session.sessionId);
      }
      if (dependencies.live) {
        const ipKey = proofHash(dependencies.proofSecret, "ip", dependencies.live.clientAddress);
        if (!await dependencies.live.reserveRequest(ipKey)) return json({ status: "RATE_LIMITED" }, 429);
        // Return the same response before looking up any account or sending an email.
        dependencies.live.schedule(async () => { await issueCode(email).catch(() => console.error("RETURNING_CHECKOUT_CODE_UNAVAILABLE")); });
      } else if (emailAllowed) {
        await issueCode(email);
      }
      return json({ status: "CODE_REQUESTED", session }, 202);
    }

    const { sessionId, browserSecret, code } = body;
    if (body.action !== "verify" || typeof sessionId !== "string" || !isValidPurchaseSessionId(sessionId)
      || typeof browserSecret !== "string" || !isValidPurchaseSessionId(browserSecret) || typeof code !== "string" || !/^\d{6}$/.test(code)) {
      return json({ status: "INVALID_REQUEST" }, 400);
    }
    const session = emailAllowed ? await dependencies.sessions.getPurchaseAccessSession(sessionId) : null;
    if (!session || session.boundTransactionId || !(Date.parse(session.expiresAt) > startedAt) || !secretMatchesHash(browserSecret, session.browserSecretHash)) {
      return json({ status: "CODE_INVALID" }, 401);
    }
    const codeDigest = proofHash(dependencies.proofSecret, "code", emailKey, sessionId, code);
    const customerId = await dependencies.proofs.consume({ emailKey, sessionId, codeDigest });
    if (!customerId || await dependencies.paddle.findCustomer(email) !== customerId) return json({ status: "CODE_INVALID" }, 401);

    for await (const purchases of dependencies.paddle.completedPurchasePages(customerId)) {
      const decision = decideChristmasCheckoutDiscount({
        campaign: { mode: "live", startsAt: dependencies.startsAt, endsAt, discountId: "" },
        checkoutPriceId: session.priceId, now: now(), environment: environment.name,
        verifiedBuyer: { customerId, purchases },
      });
      if (decision.kind !== "returning") continue;
      const checkout = await dependencies.paddle.createPrivateCheckout({
        customer_id: decision.paddle.customer_id,
        items: [{ price_id: session.priceId, quantity: 1 }],
        custom_data: { purchase_session_id: session.sessionId },
        discount: decision.paddle.discount,
      });
      return json({ status: "CHECKOUT_READY", ...checkout }, 200);
    }
    return json({ status: "NOT_ELIGIBLE" }, 403);
  } catch {
    return json({ status: "TEMPORARILY_UNAVAILABLE" }, 503);
  }
}

export function createReturningCheckoutCodeSender(apiKey: string, from: string, fetchImpl: typeof fetch = fetch) {
  return async (email: string, code: string, sessionId: string): Promise<void> => {
    const response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `aka-returning-verify/${sessionId}` },
      body: JSON.stringify({
        from, to: [email], subject: "Verify your AKA Sounds checkout",
        text: `Enter ${code} on the AKA Sounds checkout verification form. This code expires in 10 minutes. If you did not request it, you can ignore this email.`,
      }),
    });
    if (!response.ok) throw new Error("RETURNING_CHECKOUT_CODE_SEND_FAILED");
  };
}
