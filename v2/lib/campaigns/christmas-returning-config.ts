import { PROTOCOL_ENDS_AT } from "./protocol-editions";

export const PADDLE_DISCOUNT_ID_PATTERN = /^dsc_[a-z0-9]{26}$/;

export type ChristmasReturningWindow = { readonly startsAt: number; readonly endsAt: number };

export function christmasReturningWindow(starts: string | undefined, ends = PROTOCOL_ENDS_AT): ChristmasReturningWindow | null {
  const startsAt = starts?.endsWith("-05:00") ? Date.parse(starts) : NaN;
  const endsAt = ends.endsWith("-05:00") ? Math.min(Date.parse(ends), Date.parse(PROTOCOL_ENDS_AT)) : NaN;
  return startsAt < endsAt ? { startsAt, endsAt } : null;
}

export function getLiveReturningCheckoutConfig(env: Readonly<Record<string, string | undefined>> = process.env) {
  if (env.PADDLE_ENVIRONMENT !== "production" || env.AKA_CHRISTMAS_2026_ENABLED !== "true"
    || env.AKA_RETURNING_CHECKOUT_LIVE_ENABLED !== "true") return null;
  const discountId = env.PADDLE_LIVE_RETURNING_DISCOUNT_ID ?? "";
  if (!PADDLE_DISCOUNT_ID_PATTERN.test(discountId) || discountId === env.AKA_CHRISTMAS_2026_EXISTING_PACKS_DISCOUNT_ID) return null;
  const window = christmasReturningWindow(env.AKA_CHRISTMAS_2026_STARTS_AT, env.AKA_CHRISTMAS_2026_ENDS_AT);
  return window ? { discountId, window } : null;
}
