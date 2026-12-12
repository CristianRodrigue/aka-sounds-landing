import { isIP } from "node:net";
import { after } from "next/server";
import { christmasReturningWindow, getLiveReturningCheckoutConfig } from "../../../../lib/campaigns/christmas-returning-config";
import { returningLivePriceIds } from "../../../../lib/commerce/christmas-checkout-discount";
import { createPaddleReturningCheckout, PADDLE_LIVE_API_KEY_PATTERN, PADDLE_SANDBOX_API_KEY_PATTERN } from "../../../../lib/commerce/paddle-returning-checkout";
import { NeonReceiptStore } from "../../../../lib/commerce/receipt-store";
import { createReturningCheckoutProofStore } from "../../../../lib/commerce/returning-checkout-store";
import { createReturningCheckoutCodeSender, handleReturningCheckout, normalizeReturningCheckoutEmail } from "../../../../lib/commerce/returning-checkout";
import { ALLOWED_FRONTEND_ORIGIN, purchaseAccessOptions, withPurchaseAccessCors } from "../cors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const methods = "POST, OPTIONS";

export function OPTIONS(request: Request) {
  return purchaseAccessOptions(request, methods);
}

export async function POST(request: Request): Promise<Response> {
  const live = getLiveReturningCheckoutConfig();
  const sandbox = process.env.PADDLE_ENVIRONMENT === "sandbox" && process.env.AKA_RETURNING_CHECKOUT_SANDBOX_ENABLED === "true";
  const reply = (response: Response) => withPurchaseAccessCors(request, response, methods);
  const error = (status: number, reason: string) => reply(Response.json({ status: reason }, { status, headers: { "Cache-Control": "no-store" } }));
  if (!sandbox && !live) return error(404, "UNAVAILABLE");

  const origin = request.headers.get("origin");
  const allowedOrigin = live ? ALLOWED_FRONTEND_ORIGIN : new URL(request.url).origin;
  if (origin !== allowedOrigin || !/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) return error(403, "INVALID_REQUEST");
  if (Number(request.headers.get("content-length")) > 4096) return error(413, "INVALID_REQUEST");

  const paddleKey = (live ? process.env.PADDLE_LIVE_RETURNING_API_KEY : process.env.PADDLE_SANDBOX_RETURNING_API_KEY) ?? "";
  const databaseUrl = live ? process.env.DATABASE_URL : process.env.AKA_RETURNING_CHECKOUT_SANDBOX_DATABASE_URL;
  const resendKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const proofSecret = process.env.AKA_RETURNING_CHECKOUT_CODE_SECRET;
  const window = live?.window ?? christmasReturningWindow(process.env.AKA_CHRISTMAS_2026_STARTS_AT);
  if (!window || !(window.startsAt <= Date.now() && Date.now() < window.endsAt)) return error(404, "UNAVAILABLE");
  if (!(live ? PADDLE_LIVE_API_KEY_PATTERN : PADDLE_SANDBOX_API_KEY_PATTERN).test(paddleKey) || !databaseUrl || databaseUrl !== process.env.DATABASE_URL
    || !resendKey || !from || !proofSecret || proofSecret.length < 32) return error(503, "RETURNING_CHECKOUT_NOT_CONFIGURED");

  const proofs = createReturningCheckoutProofStore(databaseUrl);
  const shared = {
    startsAt: window.startsAt, proofSecret, proofs,
    sessions: new NeonReceiptStore(), sendCode: createReturningCheckoutCodeSender(resendKey, from),
  };
  if (live) {
    const clientAddress = request.headers.get("x-vercel-forwarded-for")?.trim() ?? "";
    if (process.env.VERCEL !== "1" || process.env.VERCEL_ENV !== "production" || !isIP(clientAddress) || process.env.V2_SAFE_TEST_MODE === "true") {
      return error(503, "RETURNING_CHECKOUT_NOT_CONFIGURED");
    }
    return reply(await handleReturningCheckout(request, {
      ...shared,
      live: { endsAt: window.endsAt, clientAddress, reserveRequest: proofs.reserveRequest, schedule: (task) => after(task) },
      paddle: createPaddleReturningCheckout(paddleKey, fetch, { id: live.discountId, expiresAt: window.endsAt, priceIds: returningLivePriceIds }),
    }));
  }

  const allowedEmail = normalizeReturningCheckoutEmail(process.env.AKA_RETURNING_CHECKOUT_SANDBOX_EMAIL);
  if (!allowedEmail) return error(503, "RETURNING_CHECKOUT_NOT_CONFIGURED");
  return reply(await handleReturningCheckout(request, { ...shared, allowedEmail, paddle: createPaddleReturningCheckout(paddleKey) }));
}
