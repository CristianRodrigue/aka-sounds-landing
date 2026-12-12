import "server-only";

import { canonicalCommerceModel } from "@/lib/commerce/server-catalog";
import { protocolEditions, type ProtocolEdition } from "./protocol-editions";

export function getProtocolStorefront() {
  const previewPricing = process.env.NODE_ENV === "development" && process.env.AKA_CHRISTMAS_2026_PREVIEW === "true";
  const sandboxClientToken = process.env.PADDLE_SANDBOX_CLIENT_TOKEN ?? "";
  const sandboxDatabase = process.env.AKA_RETURNING_CHECKOUT_SANDBOX_DATABASE_URL;
  const sandboxCheckoutEnabled = process.env.PADDLE_ENVIRONMENT === "sandbox" && process.env.AKA_RETURNING_CHECKOUT_SANDBOX_ENABLED === "true"
    && Boolean(sandboxDatabase) && sandboxDatabase === process.env.DATABASE_URL && /^test_[A-Za-z0-9_]+$/.test(sandboxClientToken);
  const sandboxDiscountId = process.env.PADDLE_SANDBOX_CHRISTMAS_PUBLIC_DISCOUNT_ID ?? "";
  const sandboxCheckout = sandboxCheckoutEnabled ? {
    clientToken: sandboxClientToken,
    publicDiscountId: /^dsc_[a-z0-9]{26}$/.test(sandboxDiscountId) ? sandboxDiscountId : undefined,
  } : undefined;

  const priceIds: Partial<Record<ProtocolEdition, string>> = {};
  if (sandboxCheckoutEnabled || (!previewPricing && process.env.PADDLE_ENVIRONMENT !== "sandbox" && process.env.AKA_HARD_DANCE_PROTOCOL_CHECKOUT_ENABLED === "true")) {
    for (const key of Object.keys(protocolEditions) as ProtocolEdition[]) {
      const offer = canonicalCommerceModel.offers.find((entry) => entry.catalogProductSlug === protocolEditions[key].slug);
      const priceId = sandboxCheckoutEnabled ? offer?.paddle.sandbox?.priceId : offer?.paddle.live.priceId;
      if (priceId && offer?.verification === "verified" && offer.availability === "active") {
        priceIds[key] = priceId;
      }
    }
  }

  const checkoutEnabled = Object.keys(priceIds).length === Object.keys(protocolEditions).length;
  return {
    previewPricing,
    checkoutEnabled,
    priceIds: checkoutEnabled ? priceIds : {},
    saleEnabled: checkoutEnabled && !sandboxCheckoutEnabled && process.env.AKA_CHRISTMAS_2026_PROTOCOL_SALE_ENABLED === "true",
    sandboxCheckout: checkoutEnabled ? sandboxCheckout : undefined,
  };
}
