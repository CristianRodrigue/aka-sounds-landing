"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { C6PurchaseModal, type C6ModalState } from "./c6-purchase-modal";
import { commerceApiUrl } from "./commerce-api";
import { captureCheckoutAdvertising } from "./purchase-advertising";
import { privacyPreferenceChanged } from "@/lib/privacy-preference";
import { freeAction, observeCheckout, saleItem, trackStore } from "@/lib/store-analytics";
import { ReturningCheckoutVerification } from "./returning-checkout-verification";
import { halloweenCheckoutDiscount, halloweenProduct } from "@/lib/campaigns/halloween-2026";
import { trackHalloween } from "@/lib/campaigns/halloween-analytics";
import { useHalloweenSale } from "../campaigns/halloween-campaign";
import { useChristmasPackOffer, useChristmasPreview, useChristmasReturningOffer } from "../campaigns/christmas-offer";
import { isChristmasOfferActive } from "@/lib/campaigns/christmas-offer";
import {
  isPaddleCheckoutCompletedEvent,
  paddleTransactionId,
  type PaddleCheckoutEvent,
} from "./paddle-checkout-events";

type PaddleCheckout = {
  open: (options: {
    items: Array<{ priceId: string; quantity: number }>;
    customData?: { readonly purchase_session_id: string; readonly store_meta_advertising?: true };
    discountId?: string;
  } | {
    transactionId: string;
    customerAuthToken: string;
    settings: { allowLogout: false; showAddDiscounts: false; variant: "multi-page" };
  }) => void;
  close?: () => void;
};

type PaddleApi = {
  Initialize: (options: { token: string; eventCallback: (event: PaddleCheckoutEvent) => void }) => void;
  Environment?: { set(environment: "sandbox"): void };
  Checkout: PaddleCheckout;
};

type ActivePaddleCheckout = {
  readonly sessionId: string;
  readonly onCompleted: (event: PaddleCheckoutEvent) => void;
  readonly onLoaded: () => void;
};

type PurchaseSessionResponse = {
  readonly sessionId: string;
  readonly browserSecret: string;
  readonly expiresAt: string;
};

type PurchaseStatusResponse =
  | { readonly status: "PENDING" | "FAILED" }
  | { readonly status: "READY"; readonly productName: string; readonly downloadUrl: string };

declare global {
  interface Window {
    Paddle?: PaddleApi;
    __akaPaddleInitialized?: boolean;
    __akaPaddleEnvironment?: "sandbox" | "production";
    __akaPaddleActiveCheckout?: ActivePaddleCheckout;
  }
}

const PADDLE_CLIENT_TOKEN = "live_84024e2add60d6337f992cc003a";
const PREPARING_TIMEOUT_MS = 10_000;
const STATUS_POLL_INTERVAL_MS = 1_000;

function dispatchPaddleEvent(event: PaddleCheckoutEvent): void {
  if (event?.name === "checkout.loaded") window.__akaPaddleActiveCheckout?.onLoaded();
  if (!isPaddleCheckoutCompletedEvent(event)) return;
  window.__akaPaddleActiveCheckout?.onCompleted(event);
}

function sessionStorageKey(priceId: string): string {
  return `aka-c6-purchase-session:${priceId}`;
}

function sessionLifecycleStorageKey(priceId: string): string {
  return `${sessionStorageKey(priceId)}:lifecycle`;
}

function readSessionLifecycle(priceId: string): "active" | "completed" | null {
  try {
    const value = window.sessionStorage.getItem(sessionLifecycleStorageKey(priceId));
    return value === "active" || value === "completed" ? value : null;
  } catch {
    return null;
  }
}

function writeSessionLifecycle(priceId: string, lifecycle: "active" | "completed"): void {
  try {
    window.sessionStorage.setItem(sessionLifecycleStorageKey(priceId), lifecycle);
  } catch {
    // In-memory flow state remains sufficient when browser storage is unavailable.
  }
}

function clearStoredSession(priceId: string): void {
  try {
    window.sessionStorage.removeItem(sessionStorageKey(priceId));
    window.sessionStorage.removeItem(sessionLifecycleStorageKey(priceId));
  } catch {
    // Nothing else is required when browser storage is unavailable.
  }
}

function readStoredSession(priceId: string): PurchaseSessionResponse | null {
  try {
    const raw = window.sessionStorage.getItem(sessionStorageKey(priceId));
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    if (
      !("sessionId" in value) || typeof value.sessionId !== "string"
      || !("browserSecret" in value) || typeof value.browserSecret !== "string"
      || !("expiresAt" in value) || typeof value.expiresAt !== "string"
      || Date.parse(value.expiresAt) <= Date.now()
    ) return null;
    return value as PurchaseSessionResponse;
  } catch {
    return null;
  }
}

function storeSession(priceId: string, session: PurchaseSessionResponse): void {
  try {
    window.sessionStorage.setItem(sessionStorageKey(priceId), JSON.stringify(session));
  } catch {
    // In-memory sessionRef remains sufficient when browser storage is unavailable.
  }
}

function isCurrentSessionResponse(value: unknown): value is PurchaseSessionResponse {
  return Boolean(
    value && typeof value === "object"
      && "sessionId" in value && typeof value.sessionId === "string"
      && "browserSecret" in value && typeof value.browserSecret === "string"
      && "expiresAt" in value && typeof value.expiresAt === "string",
  );
}

function isStatusResponse(value: unknown): value is PurchaseStatusResponse {
  return Boolean(value && typeof value === "object" && "status" in value && ["PENDING", "READY", "FAILED"].includes(value.status as string));
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

type ProductPurchaseButtonProps = {
  priceId: string;
  productName?: string;
  analyticsSlug?: string;
  compact?: boolean;
  label?: string;
  variant?: "button" | "text" | "custom";
  buttonClassName?: string;
  christmasEligiblePrice?: boolean;
  returningEligiblePrice?: boolean;
  sandboxCheckout?: { readonly clientToken: string; readonly returningVerification?: boolean; readonly publicDiscountId?: string };
};

export function ProductPurchaseButton({
  priceId,
  productName = "YOUR SOUNDS",
  analyticsSlug,
  compact = false,
  label = "BUY NOW",
  variant = "button",
  buttonClassName,
  christmasEligiblePrice = false,
  returningEligiblePrice = false,
  sandboxCheckout,
}: ProductPurchaseButtonProps) {
  const halloweenSaleActive = useHalloweenSale();
  const christmasOffer = useChristmasPackOffer(priceId, christmasEligiblePrice);
  const returningOffer = useChristmasReturningOffer(priceId, returningEligiblePrice);
  const christmasPreview = useChristmasPreview();
  const sandboxClientToken = sandboxCheckout?.clientToken;
  const analyticsDisabled = Boolean(sandboxCheckout || christmasPreview);
  const item = analyticsDisabled ? undefined : saleItem(priceId, analyticsSlug);
  const sandboxPublicDiscountId = sandboxCheckout?.publicDiscountId;
  const showReturningCheckout = Boolean(sandboxCheckout?.returningVerification || (!sandboxClientToken && !compact && !christmasPreview && returningOffer));
  const [checkoutReady, setCheckoutReady] = useState(false);
  const [message, setMessage] = useState("");
  const [modalState, setModalState] = useState<C6ModalState | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [readyProductName, setReadyProductName] = useState(productName);
  const [checking, setChecking] = useState(false);
  const measuredReady = useRef<string | null>(null);
  const pendingCheckoutRef = useRef(false);
  const sessionRef = useRef<PurchaseSessionResponse | null>(null);
  useEffect(() => {
    if (modalState !== "ready" || !downloadUrl || !sessionRef.current || measuredReady.current === sessionRef.current.sessionId) return;
    measuredReady.current = sessionRef.current.sessionId;
    freeAction(item, "ready");
  }, [modalState, downloadUrl, item]);
  const flowIdRef = useRef(0);
  const statusRequestIdRef = useRef(0);
  const transactionIdRef = useRef<string | null>(null);
  const privateTransactionRef = useRef<string | null>(null);
  const campaignCheckoutRef = useRef(false);
  const christmasCheckoutRef = useRef(false);
  const campaignPurchaseTrackedRef = useRef(false);
  const reportCampaignPurchase = useCallback(() => {
    if (sandboxClientToken || !campaignCheckoutRef.current || campaignPurchaseTrackedRef.current || !transactionIdRef.current) return;
    campaignPurchaseTrackedRef.current = true;
    trackHalloween("halloween_purchase", { price_id: priceId, transaction_id: transactionIdRef.current });
  }, [priceId, sandboxClientToken]);
  const isTextVariant = variant === "text";
  const isCustomVariant = variant === "custom";
  const isLinkLikeVariant = isTextVariant || isCustomVariant;
  const checkoutPath = useCallback((path: string) => {
    return sandboxClientToken ? path : commerceApiUrl(path);
  }, [sandboxClientToken]);

  const updateCheckoutAdvertising = useCallback(async (session: PurchaseSessionResponse) => {
    const advertising = captureCheckoutAdvertising();
    if (!advertising) return;
    await fetch(checkoutPath("/api/purchase-access/session"), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "advertising", sessionId: session.sessionId, browserSecret: session.browserSecret, advertising }),
      signal: AbortSignal.timeout(1500),
    }).catch(() => undefined);
  }, [checkoutPath]);

  useEffect(() => {
    const revoke = () => {
      const session = sessionRef.current;
      if (session && captureCheckoutAdvertising()?.consent === false) void updateCheckoutAdvertising(session);
    };
    window.addEventListener(privacyPreferenceChanged, revoke);
    window.addEventListener("focus", revoke);
    return () => {
      window.removeEventListener(privacyPreferenceChanged, revoke);
      window.removeEventListener("focus", revoke);
    };
  }, [updateCheckoutAdvertising]);

  const ensureSession = useCallback(async (): Promise<PurchaseSessionResponse | null> => {
    const stored = sessionRef.current ?? readStoredSession(priceId);
    if (stored && readSessionLifecycle(priceId) === "active" && Date.parse(stored.expiresAt) > Date.now()) {
      sessionRef.current = stored;
      await updateCheckoutAdvertising(stored);
      return stored;
    }

    try {
      const response = await fetch(checkoutPath("/api/purchase-access/session"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priceId, advertising: captureCheckoutAdvertising() }),
      });
      if (!response.ok) return null;
      const body: unknown = await response.json();
      if (!isCurrentSessionResponse(body)) return null;
      sessionRef.current = body;
      storeSession(priceId, body);
      return body;
    } catch {
      return null;
    }
  }, [checkoutPath, priceId, updateCheckoutAdvertising]);

  const fetchStatus = useCallback(async (session: PurchaseSessionResponse): Promise<PurchaseStatusResponse | null> => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 3_000);
    try {
      const response = await fetch(checkoutPath("/api/purchase-access/status"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.sessionId, browserSecret: session.browserSecret }),
        signal: controller.signal,
      });
      const body: unknown = await response.json().catch(() => null);
      return response.ok && isStatusResponse(body) ? body : null;
    } catch {
      return null;
    } finally {
      window.clearTimeout(timeout);
    }
  }, [checkoutPath]);

  const pollUntilSettled = useCallback(async (session: PurchaseSessionResponse, flowId: number) => {
    const deadline = Date.now() + PREPARING_TIMEOUT_MS;
    while (flowIdRef.current === flowId && Date.now() < deadline) {
      const requestId = statusRequestIdRef.current + 1;
      statusRequestIdRef.current = requestId;
      const status = await fetchStatus(session);
      if (flowIdRef.current !== flowId || statusRequestIdRef.current !== requestId) return;
      if (status?.status === "READY") {
        reportCampaignPurchase();
        setReadyProductName(status.productName);
        setDownloadUrl(checkoutPath(status.downloadUrl));
        setModalState("ready");
        return;
      }
      if (status?.status === "FAILED") {
        setModalState("delay");
        return;
      }
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      await wait(Math.min(STATUS_POLL_INTERVAL_MS, remaining));
      if (flowIdRef.current !== flowId || statusRequestIdRef.current !== requestId) return;
    }
    if (flowIdRef.current === flowId) setModalState("delay");
  }, [checkoutPath, fetchStatus, reportCampaignPurchase]);

  const handlePaddleEvent = useCallback((event: PaddleCheckoutEvent) => {
    if (!isPaddleCheckoutCompletedEvent(event)) return;
    const session = sessionRef.current;
    if (!session) return;
    const transactionId = paddleTransactionId(event);
    if (privateTransactionRef.current && transactionId !== privateTransactionRef.current) return;
    transactionIdRef.current = transactionId;
    if (window.__akaPaddleActiveCheckout?.sessionId === session.sessionId) {
      window.__akaPaddleActiveCheckout = undefined;
    }
    try {
      window.Paddle?.Checkout.close?.();
    } catch {
      // The C6 confirmation flow must still surface if Paddle is already closing.
    }
    writeSessionLifecycle(priceId, "completed");
    const flowId = flowIdRef.current + 1;
    flowIdRef.current = flowId;
    statusRequestIdRef.current += 1;
    setDownloadUrl(null);
    setReadyProductName(productName);
    setModalState("preparing");
    void pollUntilSettled(session, flowId);
  }, [pollUntilSettled, priceId, productName]);

  const beginCheckout = useCallback(async () => {
    if (christmasPreview && !sandboxClientToken) return;
    const session = await ensureSession();
    if (!session) {
      setMessage("PURCHASE SESSION UNAVAILABLE");
      return;
    }
    if (!window.Paddle) {
      pendingCheckoutRef.current = true;
      setMessage("CHECKOUT LOADING");
      return;
    }
    if (window.__akaPaddleEnvironment !== (sandboxClientToken ? "sandbox" : "production")) {
      setMessage("RELOAD THIS PAGE TO INITIALIZE CHECKOUT");
      return;
    }
    if (!sandboxClientToken && christmasOffer && !isChristmasOfferActive(christmasOffer, Date.now())) {
      setMessage("THE CHRISTMAS OFFER HAS ENDED. TRY AGAIN FOR THE REGULAR PRICE.");
      return;
    }
    setMessage("");
    privateTransactionRef.current = null;
    writeSessionLifecycle(priceId, "active");
    window.__akaPaddleActiveCheckout = {
      sessionId: session.sessionId,
      onCompleted: handlePaddleEvent,
      onLoaded: observeCheckout(item, session, analyticsDisabled),
    };
    const campaignDiscount = sandboxClientToken
      ? (sandboxPublicDiscountId ? { discountId: sandboxPublicDiscountId } : {})
      : christmasOffer?.mode === "live"
      ? { discountId: christmasOffer.discountId }
      : halloweenCheckoutDiscount(priceId);
    christmasCheckoutRef.current = !sandboxClientToken && christmasOffer?.mode === "live";
    campaignCheckoutRef.current = !sandboxClientToken && !christmasCheckoutRef.current && Boolean(campaignDiscount.discountId);
    campaignPurchaseTrackedRef.current = false;
    if (campaignCheckoutRef.current) trackHalloween("halloween_checkout_start", { price_id: priceId, product_id: halloweenProduct(priceId)!.productId });
    const checkoutOptions: Parameters<PaddleCheckout["open"]>[0] = {
      items: [{ priceId, quantity: 1 }],
      customData: { purchase_session_id: session.sessionId },
      ...campaignDiscount,
    };
    if (captureCheckoutAdvertising()?.consent && checkoutOptions.customData) {
      checkoutOptions.customData = { ...checkoutOptions.customData, store_meta_advertising: true };
    }
    window.Paddle.Checkout.open(checkoutOptions);
  }, [analyticsDisabled, item, christmasOffer, christmasPreview, ensureSession, handlePaddleEvent, priceId, sandboxClientToken, sandboxPublicDiscountId]);

  const openReturningCheckout = (session: PurchaseSessionResponse, transactionId: string, customerAuthToken: string): boolean => {
    if (!showReturningCheckout || (!sandboxClientToken && (!returningOffer || Date.now() >= returningOffer.endsAt))
      || !checkoutReady || !window.Paddle || window.__akaPaddleEnvironment !== (sandboxClientToken ? "sandbox" : "production")) return false;
    privateTransactionRef.current = transactionId;
    sessionRef.current = session;
    storeSession(priceId, session);
    writeSessionLifecycle(priceId, "active");
    campaignCheckoutRef.current = false;
    christmasCheckoutRef.current = false;
    setMessage("");
    trackStore("checkout_click", item, "returning");
    window.__akaPaddleActiveCheckout = { sessionId: session.sessionId, onCompleted: handlePaddleEvent,
      onLoaded: observeCheckout(item, session, analyticsDisabled) };
    try {
      window.Paddle.Checkout.open({ transactionId, customerAuthToken, settings: { allowLogout: false, showAddDiscounts: false, variant: "multi-page" } });
      return true;
    } catch {
      window.__akaPaddleActiveCheckout = undefined;
      privateTransactionRef.current = null;
      sessionRef.current = null;
      clearStoredSession(priceId);
      return false;
    }
  };

  const initializePaddle = useCallback(() => {
    if (!window.Paddle) return;
    const environment = sandboxClientToken ? "sandbox" : "production";
    if (window.__akaPaddleInitialized && window.__akaPaddleEnvironment !== environment) {
      setMessage("RELOAD THIS PAGE TO SWITCH CHECKOUT ENVIRONMENTS");
      return;
    }
    if (!window.__akaPaddleInitialized) {
      if (sandboxClientToken) {
        if (!window.Paddle.Environment || !sandboxClientToken.startsWith("test_")) return;
        window.Paddle.Environment.set("sandbox");
      }
      window.Paddle.Initialize({
        token: sandboxClientToken ?? PADDLE_CLIENT_TOKEN,
        eventCallback: dispatchPaddleEvent,
      });
      window.__akaPaddleInitialized = true;
      window.__akaPaddleEnvironment = environment;
    }
    setCheckoutReady(true);
    if (pendingCheckoutRef.current) {
      pendingCheckoutRef.current = false;
      void beginCheckout();
    }
  }, [beginCheckout, sandboxClientToken]);

  useEffect(() => {
    if (christmasPreview && !sandboxClientToken) return;
    if (window.Paddle) {
      const timer = window.setTimeout(initializePaddle, 0);
      return () => window.clearTimeout(timer);
    }

    const existing = document.querySelector<HTMLScriptElement>('script[data-aka-paddle="true"]');
    if (existing) {
      existing.addEventListener("load", initializePaddle, { once: true });
      return () => existing.removeEventListener("load", initializePaddle);
    }

    const script = document.createElement("script");
    script.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    script.async = true;
    script.dataset.akaPaddle = "true";
    script.addEventListener("load", initializePaddle, { once: true });
    document.head.appendChild(script);
    return () => script.removeEventListener("load", initializePaddle);
  }, [christmasPreview, initializePaddle, sandboxClientToken]);

  useEffect(() => () => {
    if (window.__akaPaddleActiveCheckout?.sessionId === sessionRef.current?.sessionId) {
      window.__akaPaddleActiveCheckout = undefined;
    }
  }, []);

  useEffect(() => {
    const expired = (campaignCheckoutRef.current && !halloweenSaleActive) ||
      (christmasCheckoutRef.current && !christmasOffer) ||
      (privateTransactionRef.current && !sandboxClientToken && !returningOffer);
    if (!expired) return;
    if (window.__akaPaddleActiveCheckout?.sessionId !== sessionRef.current?.sessionId) return;
    // An open sale checkout must not remain payable in the UI after the deadline.
    // Reopening uses the existing flow and the unchanged base price, without a discount.
    // Preserve the completion callback: an already-paid transaction may still report success.
    window.Paddle?.Checkout.close?.();
  }, [christmasOffer, halloweenSaleActive, returningOffer, sandboxClientToken]);

  const openCheckout = () => {
    trackStore("checkout_click", item, compact ? "compact" : "primary");
    freeAction(item,"request");
    if (!window.Paddle) {
      pendingCheckoutRef.current = true;
      setMessage("CHECKOUT LOADING");
      void beginCheckout();
      return;
    }
    void beginCheckout();
  };

  const checkAgain = useCallback(async () => {
    const session = sessionRef.current;
    if (!session || checking) return;
    const flowId = flowIdRef.current;
    const requestId = statusRequestIdRef.current + 1;
    statusRequestIdRef.current = requestId;
    setChecking(true);
    try {
      const status = await fetchStatus(session);
      if (flowIdRef.current !== flowId || statusRequestIdRef.current !== requestId) return;
      if (status?.status === "READY") {
        reportCampaignPurchase();
        setReadyProductName(status.productName);
        setDownloadUrl(checkoutPath(status.downloadUrl));
        setModalState("ready");
      }
    } finally {
      if (flowIdRef.current === flowId && statusRequestIdRef.current === requestId) {
        setChecking(false);
      }
    }
  }, [checking, checkoutPath, fetchStatus, reportCampaignPurchase]);

  const closeModal = useCallback(() => {
    if (window.__akaPaddleActiveCheckout?.sessionId === sessionRef.current?.sessionId) {
      window.__akaPaddleActiveCheckout = undefined;
    }
    flowIdRef.current += 1;
    statusRequestIdRef.current += 1;
    sessionRef.current = null;
    transactionIdRef.current = null;
    privateTransactionRef.current = null;
    clearStoredSession(priceId);
    setModalState(null);
    setChecking(false);
  }, [priceId]);

  const actionClassName = isTextVariant
    ? "product-v2-text-link product-v2-text-button"
    : isCustomVariant
      ? buttonClassName || "product-v2-text-button"
      : "product-v2-buy-button";
  const actionStyle = isLinkLikeVariant
    ? { padding: 0, border: 0, background: "transparent", cursor: "pointer", textAlign: "left" as const }
    : undefined;

  return (
    <>
      <div
        className={`product-v2-purchase${compact ? " is-compact" : ""}${isTextVariant ? " is-text-variant" : ""}`}
        style={isLinkLikeVariant ? { marginTop: 0 } : undefined}
      >
        <button type="button" className={actionClassName} style={actionStyle} onClick={openCheckout} disabled={christmasPreview && !sandboxClientToken}>
          {christmasPreview && !sandboxClientToken ? "CHECKOUT UNAVAILABLE IN PREVIEW" : label} <span aria-hidden="true">→</span>
        </button>
        {message ? (
          <span className="product-v2-checkout-note" aria-live="polite">{message}</span>
        ) : !isLinkLikeVariant ? (
          <span className="product-v2-checkout-note" aria-live="polite">
            {checkoutReady ? "SECURE PADDLE CHECKOUT" : "PADDLE CHECKOUT"}
          </span>
        ) : null}
        {showReturningCheckout && <ReturningCheckoutVerification priceId={priceId} endpoint={checkoutPath("/api/purchase-access/returning")} ready={checkoutReady} onCheckout={openReturningCheckout} />}
      </div>
      <C6PurchaseModal
        state={modalState}
        productName={readyProductName}
        downloadUrl={downloadUrl}
        checking={checking}
        allowEscape={modalState !== "preparing"}
        onCheckAgain={checkAgain}
        onDone={closeModal}
        onDownloadClick={() => freeAction(item,"download")}
      />
    </>
  );
}
