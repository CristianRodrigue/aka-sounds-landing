"use client";

import { useState, type FormEvent } from "react";
import { captureCheckoutAdvertising } from "./purchase-advertising";

export interface ReturningPurchaseSession {
  readonly sessionId: string;
  readonly browserSecret: string;
  readonly expiresAt: string;
}

interface ReturningCheckoutVerificationProps {
  readonly priceId: string;
  readonly endpoint: string;
  readonly ready: boolean;
  readonly advertising?: boolean;
  readonly onCheckout: (session: ReturningPurchaseSession, transactionId: string, customerAuthToken: string) => boolean;
}

async function send(endpoint: string, body: object): Promise<Record<string, unknown>> {
  const response = await fetch(endpoint, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return response.json() as Promise<Record<string, unknown>>;
}

function isSession(value: unknown): value is ReturningPurchaseSession {
  return Boolean(value && typeof value === "object" && "sessionId" in value && typeof value.sessionId === "string"
    && "browserSecret" in value && typeof value.browserSecret === "string" && "expiresAt" in value && typeof value.expiresAt === "string");
}

export function ReturningCheckoutVerification({ priceId, endpoint, ready, advertising = false, onCheckout }: ReturningCheckoutVerificationProps) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [session, setSession] = useState<ReturningPurchaseSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNote("");
    try {
      const result = session ? await send(endpoint, { action: "verify", email, code, sessionId: session.sessionId, browserSecret: session.browserSecret,
          advertising: captureCheckoutAdvertising(advertising) })
        : await send(endpoint, { action: "send", email, priceId });
      if (result.status === "CODE_REQUESTED" && isSession(result.session)) {
        setSession(result.session);
        setCode("");
        setNote("If this email is eligible for verification, a code has been sent. Check your inbox.");
      } else if (session && result.status === "CHECKOUT_READY" && typeof result.transactionId === "string" && typeof result.customerAuthToken === "string") {
        const opened = onCheckout(session, result.transactionId, result.customerAuthToken);
        setSession(null);
        setCode("");
        setNote(opened ? "Your private checkout is ready." : "The checkout could not open. Reload this page and verify again.");
      } else if (result.status === "NOT_ELIGIBLE") {
        setSession(null);
        setCode("");
        setNote("This email has no eligible paid order. You can continue with the standard checkout.");
      } else if (result.status === "CODE_INVALID") {
        setNote("The code is invalid or expired. Check the code or request a new one.");
      } else if (result.status === "RATE_LIMITED") {
        setNote("Too many requests. Please try again in 15 minutes.");
      } else {
        setNote("Verification is temporarily unavailable. Try again shortly.");
      }
    } catch {
      setNote("Verification is temporarily unavailable. Try again shortly.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="product-v2-returning-checkout">
      <summary>Returning customer offer · 45% off</summary>
      <form onSubmit={submit}>
        {session ? (
          <label>Verification code <input value={code} onChange={(event) => setCode(event.target.value)} autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required /></label>
        ) : (
          <label>Email used for your purchase <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" maxLength={254} required /></label>
        )}
        <button className="product-v2-text-button" type="submit" disabled={busy || (Boolean(session) && !ready)}>
          {busy ? "PLEASE WAIT" : session ? "VERIFY AND OPEN CHECKOUT" : "SEND VERIFICATION CODE"}
        </button>
        {session && <button className="product-v2-text-button" type="button" disabled={busy} onClick={() => { setSession(null); setCode(""); setNote("Wait at least one minute before requesting another code."); }}>START AGAIN</button>}
        <p className="product-v2-checkout-note" aria-live="polite">{note}</p>
      </form>
    </details>
  );
}
