"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { setAnalyticsConsent, syncStorePage } from "@/lib/analytics";
import { usePathname } from "next/navigation";
import { markInternalBrowser, starterClick } from "@/lib/store-analytics";
import { openPrivacyPreferences, privacyPreferenceChanged, readPrivacyPreference, savePrivacyPreference } from "@/lib/privacy-preference";
import type { PrivacyPreference } from "@/lib/privacy-preference";

export function PrivacyPreferencesLink() {
  return <button type="button" className="aka-privacy-preferences" onClick={() => window.dispatchEvent(new Event(openPrivacyPreferences))}>PRIVACY CHOICES</button>;
}

export function CookieConsent() {
  const pathname = usePathname();
  useEffect(() => {
    try { markInternalBrowser(); syncStorePage(); } catch { /* Optional analytics. */ }
    document.addEventListener("click",starterClick,true);
    return () => document.removeEventListener("click",starterClick,true);
  }, [pathname]);
  const [visible, setVisible] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let applied = readPrivacyPreference();
    setAnalyticsConsent(applied === "accepted");
    const sync = () => {
      const current = readPrivacyPreference();
      if (current === applied) return;
      applied = current;
      setAnalyticsConsent(current === "accepted");
    };
    const open = () => {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setVisible(true);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === privacyPreferenceChanged) {
        sync();
        window.dispatchEvent(new Event(privacyPreferenceChanged));
      }
    };
    const timer = window.setTimeout(() => {
      if (!readPrivacyPreference()) setVisible(true);
    }, 1500);
    window.addEventListener(privacyPreferenceChanged, sync);
    window.addEventListener(openPrivacyPreferences, open);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(privacyPreferenceChanged, sync);
      window.removeEventListener(openPrivacyPreferences, open);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", sync);
    };
  }, []);

  useEffect(() => {
    if (visible && opener.current) heading.current?.focus();
  }, [visible]);

  const close = () => {
    setVisible(false);
    opener.current?.focus();
    opener.current = null;
  };

  const choose = (preference: PrivacyPreference) => {
    savePrivacyPreference(preference);
    close();
  };

  if (!visible) return null;

  return (
    <aside className="aka-cookie-banner" role="dialog" aria-labelledby="aka-privacy-title" aria-describedby="aka-privacy-copy" onKeyDown={event => { if (event.key === "Escape") close(); }}>
      <div className="aka-cookie-inner">
        <div>
          <h2 id="aka-privacy-title" ref={heading} tabIndex={-1} className="aka-cookie-kicker">YOUR PRIVACY CHOICES.</h2>
          <p id="aka-privacy-copy" className="aka-cookie-copy">
            Optional cookies let Google measure site activity and Meta measure visits and completed purchases. You can shop and download either way. <Link href="/privacy">Privacy policy</Link>
          </p>
        </div>
        <div className="aka-cookie-actions">
          <button type="button" onClick={() => choose("rejected")}>REJECT OPTIONAL</button>
          <button type="button" onClick={() => choose("accepted")}>ACCEPT OPTIONAL</button>
        </div>
      </div>
    </aside>
  );
}
