import { discountedMinorUnits, HALLOWEEN_2026 } from "./halloween-2026";

export const CHRISTMAS_EXISTING_PACK_PERCENT = 30;

export type ChristmasOffer =
  | { mode: "preview" }
  | { mode: "live"; discountId: string; startsAt: number; endsAt: number };

export function isChristmasOfferActive(offer: ChristmasOffer | null, now = Date.now()) {
  return offer?.mode === "preview" ||
    (offer?.mode === "live" && offer.startsAt <= now && now < offer.endsAt);
}

export function christmasPackPrice(priceId: string) {
  // Both packs use the existing one-time checkout prices from the store.
  const product = HALLOWEEN_2026.products.find((pack) => pack.priceId === priceId);
  if (!product) return null;
  return {
    ...product,
    saleAmount: discountedMinorUnits(product.amount, CHRISTMAS_EXISTING_PACK_PERCENT),
  };
}
