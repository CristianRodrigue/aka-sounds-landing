import {
  CHRISTMAS_PUBLIC_PERCENT,
  CHRISTMAS_RETURNING_PERCENT,
  PROTOCOL_ENDS_AT,
} from "../campaigns/protocol-editions";
import type { ChristmasOffer } from "../campaigns/christmas-offer";
import { resolvePaddleEnvironment } from "./paddle-customer";
import { canonicalCommerceModel, findOfferByPriceId } from "./server-catalog";

export type PaddlePurchase = {
  readonly status: string;
  readonly customer_id: string | null;
  readonly subscription_id: string | null;
  readonly items: readonly { readonly price: { readonly id: string; readonly product_id: string } }[];
  readonly details?: {
    readonly totals: { readonly grand_total: string };
    readonly adjusted_totals?: { readonly grand_total: string } | null;
    readonly line_items: readonly { readonly price_id: string; readonly totals: { readonly total: string } }[];
  } | null;
  readonly payments: readonly { readonly status: string; readonly amount: string; readonly captured_at: string | null }[];
};

interface ChristmasCheckoutDiscountInput {
  readonly campaign: ChristmasOffer | null;
  readonly checkoutPriceId: string;
  readonly now: number;
  readonly environment?: "sandbox" | "production";
  /** Supply only after the server has verified the buyer and fetched their Paddle purchase history. */
  readonly verifiedBuyer: { readonly customerId: string; readonly purchases: readonly PaddlePurchase[] } | null;
}

type ChristmasCheckoutDiscount =
  | { readonly kind: "none"; readonly percent: 0 }
  | { readonly kind: "public"; readonly percent: typeof CHRISTMAS_PUBLIC_PERCENT; readonly paddle: { readonly discount_id: string; readonly discount?: never } }
  | {
      readonly kind: "returning";
      readonly percent: typeof CHRISTMAS_RETURNING_PERCENT;
      readonly paddle: {
        readonly customer_id: string;
        readonly discount_id?: never;
        readonly discount: { readonly type: "percentage"; readonly amount: string; readonly description: string; readonly recur: false };
      };
    };

const paidProducts = new Set(canonicalCommerceModel.products.filter((product) => product.kind === "paid").map((product) => product.slug));

export const returningLivePriceIds = canonicalCommerceModel.offers
  .filter((offer) => offer.verification === "verified" && offer.availability === "active" && paidProducts.has(offer.catalogProductSlug))
  .map((offer) => offer.paddle.live.priceId);

export function isChristmasCommercialPrice(priceId: string, environment: ReturnType<typeof resolvePaddleEnvironment>): boolean {
  const target = findOfferByPriceId(priceId, canonicalCommerceModel, environment);
  return Boolean(target && target.verification === "verified" && target.availability === "active" && paidProducts.has(target.catalogProductSlug));
}

function minorUnits(amount: string | undefined): number | null {
  return amount && /^\d{1,13}$/.test(amount) ? Number(amount) : null;
}

function qualifies(
  purchase: PaddlePurchase,
  customerId: string,
  now: number,
  environment: ReturnType<typeof resolvePaddleEnvironment>,
): boolean {
  if (!environment.valid || purchase.customer_id !== customerId || purchase.status !== "completed" || purchase.subscription_id !== null) return false;

  const grossTotal = minorUnits(purchase.details?.totals.grand_total);
  const adjusted = purchase.details?.adjusted_totals;
  const adjustedTotal = adjusted ? minorUnits(adjusted.grand_total) : grossTotal;
  if (grossTotal === null || adjustedTotal === null || grossTotal <= 0 || adjustedTotal <= 0 || adjustedTotal > grossTotal) return false;

  const collected = purchase.payments.reduce((total, payment) => {
    const capturedAt = Date.parse(payment.captured_at ?? "");
    if (payment.status !== "captured" || !(capturedAt < now)) return total;
    return total + (minorUnits(payment.amount) ?? 0);
  }, 0);
  const adjustments = grossTotal - adjustedTotal;
  if (collected <= adjustments) return false;

  const paidPrices = new Set<string>();
  const mappingKey = environment.name === "sandbox" ? "sandbox" : "live";
  for (const { price } of purchase.items) {
    const offer = canonicalCommerceModel.offers.find((entry) => {
      const mapping = entry.paddle[mappingKey];
      return entry.verification === "verified" && mapping?.productId === price.product_id
        && (mapping.priceId === price.id || (mappingKey === "live" && entry.historicalPriceIds.includes(price.id)));
    });
    if (offer && paidProducts.has(offer.catalogProductSlug)) paidPrices.add(price.id);
  }
  const paidTotal = purchase.details?.line_items.reduce((total, item) => (
    paidPrices.has(item.price_id) ? total + (minorUnits(item.totals.total) ?? 0) : total
  ), 0) ?? 0;

  // In a mixed cart, an adjustment could have refunded the commercial item first.
  return paidTotal > adjustments;
}

export function decideChristmasCheckoutDiscount(input: ChristmasCheckoutDiscountInput): ChristmasCheckoutDiscount {
  const { campaign, checkoutPriceId, now, verifiedBuyer } = input;
  const environment = resolvePaddleEnvironment(input.environment);
  if (!isChristmasCommercialPrice(checkoutPriceId, environment)
    || campaign?.mode !== "live" || !Number.isFinite(now) || !(campaign.startsAt <= now && now < Math.min(campaign.endsAt, Date.parse(PROTOCOL_ENDS_AT)))) {
    return { kind: "none", percent: 0 };
  }

  if (verifiedBuyer && /^ctm_[a-z0-9]{26}$/.test(verifiedBuyer.customerId)
    && verifiedBuyer.purchases.some((purchase) => qualifies(purchase, verifiedBuyer.customerId, now, environment))) {
    return {
      kind: "returning", percent: CHRISTMAS_RETURNING_PERCENT,
      paddle: {
        customer_id: verifiedBuyer.customerId,
        discount: { type: "percentage", amount: String(CHRISTMAS_RETURNING_PERCENT), description: "AKA Sounds Christmas returning customer offer", recur: false },
      },
    };
  }

  return /^dsc_[a-z0-9]{26}$/.test(campaign.discountId)
    ? { kind: "public", percent: CHRISTMAS_PUBLIC_PERCENT, paddle: { discount_id: campaign.discountId } }
    : { kind: "none", percent: 0 };
}
