import { readPrivacyPreference } from "@/lib/privacy-preference";

export const storeAdvertisingChoiceEnabled = process.env.NEXT_PUBLIC_AKA_META_PURCHASE_CONSENT === "true";

export function captureCheckoutAdvertising() {
  if (!storeAdvertisingChoiceEnabled) return undefined;
  if (readPrivacyPreference() !== "accepted") return { consent: false };
  const cookies = document.cookie.split("; ").map(cookie => cookie.split(/=(.*)/s));
  return { consent: true, path: window.location.pathname,
    fbp: cookies.find(([name]) => name === "_fbp")?.[1], fbc: cookies.find(([name]) => name === "_fbc")?.[1] };
}
