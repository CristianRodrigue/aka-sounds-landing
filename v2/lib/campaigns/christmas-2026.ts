import "server-only";
import type { ChristmasOffer } from "./christmas-offer";
import { PROTOCOL_ENDS_AT } from "./protocol-editions";
import { getLiveReturningCheckoutConfig } from "./christmas-returning-config";

export const CHRISTMAS_LAUNCH_HREF = "#hard-dance-protocol";
export const PROTOCOL_PRODUCT_HREF = "/sounds/hard-dance-protocol";

function parseBogotaDate(value: string | undefined) {
  if (!value?.endsWith("-05:00")) return NaN;
  return Date.parse(value);
}

export function isChristmasCampaignVisible(now = Date.now()) {
  if (process.env.NODE_ENV === "development" && process.env.AKA_CHRISTMAS_2026_PREVIEW === "true") {
    return true;
  }

  if (process.env.AKA_CHRISTMAS_2026_ENABLED !== "true") return false;

  const startsAt = parseBogotaDate(process.env.AKA_CHRISTMAS_2026_STARTS_AT);
  const endsAt = parseBogotaDate(process.env.AKA_CHRISTMAS_2026_ENDS_AT ?? PROTOCOL_ENDS_AT);

  return startsAt <= now && now < endsAt;
}

export function getChristmasOffer(): ChristmasOffer | null {
  if (process.env.NODE_ENV === "development" && process.env.AKA_CHRISTMAS_2026_PREVIEW === "true") {
    return { mode: "preview" };
  }
  if (process.env.AKA_CHRISTMAS_2026_ENABLED !== "true") return null;

  const discountId = process.env.AKA_CHRISTMAS_2026_EXISTING_PACKS_DISCOUNT_ID;
  const startsAt = parseBogotaDate(process.env.AKA_CHRISTMAS_2026_STARTS_AT);
  const endsAt = Math.min(
    parseBogotaDate(process.env.AKA_CHRISTMAS_2026_ENDS_AT ?? PROTOCOL_ENDS_AT),
    Date.parse(PROTOCOL_ENDS_AT),
  );
  if (!discountId || !/^dsc_[a-z0-9]{26}$/.test(discountId) || !(startsAt < endsAt)) return null;
  return { mode: "live", discountId, startsAt, endsAt };
}

export function getChristmasOfferSnapshot() {
  return { offer: getChristmasOffer(), returningWindow: getLiveReturningCheckoutConfig()?.window ?? null, renderedAt: Date.now() };
}
