const cookieName = "akasounds_privacy_v2";

export const privacyPreferenceChanged = "aka:privacy-preference-changed";
export const openPrivacyPreferences = "aka:open-privacy-preferences";
export type PrivacyPreference = "accepted" | "rejected";

export function readPrivacyPreference(): PrivacyPreference | null {
  if (typeof document === "undefined") return null;
  const value = document.cookie.split(/;\s*/).find(cookie => cookie.startsWith(cookieName + "="))?.split("=")[1];
  return value === "accepted" || value === "rejected" ? value : null;
}

export function savePrivacyPreference(preference: PrivacyPreference) {
  const domain = ["akasounds.com", "www.akasounds.com"].includes(window.location.hostname) ? "; Domain=akasounds.com" : "";
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = cookieName + "=" + preference + "; Max-Age=2592000; Path=/; SameSite=Lax" + domain + secure;
  window.dispatchEvent(new Event(privacyPreferenceChanged));
  try { window.localStorage.setItem(privacyPreferenceChanged, String(Date.now())); } catch { /* The cookie is sufficient. */ }
}
