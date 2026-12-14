"use client";

const isProduction = process.env.NODE_ENV === "production";
const GOOGLE_ANALYTICS_ID = isProduction ? "G-LV0HHXVPZT" : null;
const STORE_DATASET = "868470356186101";
const testDataset = process.env.NEXT_PUBLIC_META_STORE_DEV_DATASET_ID;
const META_PIXEL_ID = isProduction ? STORE_DATASET
  : testDataset && /^\d{8,24}$/.test(testDataset) && testDataset !== STORE_DATASET ? testDataset : null;
let analyticsInitialized = false;
let analyticsAllowed = false;

type MetaPixel = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  push: (...args: unknown[]) => void;
  queue: unknown[][];
  loaded: boolean;
  version: string;
};

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  fbq?: MetaPixel;
  _fbq?: MetaPixel;
};

export function setAnalyticsConsent(allowed: boolean) {
  if (typeof window === "undefined" || allowed === analyticsAllowed) return;
  analyticsAllowed = allowed;
  const analyticsWindow = window as AnalyticsWindow;
  if (GOOGLE_ANALYTICS_ID) Object.assign(analyticsWindow, { ["ga-disable-" + GOOGLE_ANALYTICS_ID]: !allowed });
  if (!allowed) {
    const pixel = analyticsWindow.fbq;
    if (pixel && !pixel.callMethod) pixel.queue = pixel.queue.filter(([command]) => command !== "track" && command !== "trackCustom");
    pixel?.("consent", "revoke");
    return;
  }
  if (analyticsInitialized) {
    analyticsWindow.fbq?.("consent", "grant");
    return;
  }
  if (document.documentElement.dataset.akaAnalyticsInitialized === "true") {
    analyticsInitialized = true;
    return;
  }
  analyticsInitialized = true;
  document.documentElement.dataset.akaAnalyticsInitialized = "true";

  if (GOOGLE_ANALYTICS_ID) {
    analyticsWindow.dataLayer = analyticsWindow.dataLayer || [];
    analyticsWindow.gtag = analyticsWindow.gtag || function gtag() {
      analyticsWindow.dataLayer?.push(arguments);
    };
    analyticsWindow.gtag("js", new Date());
    analyticsWindow.gtag("config", GOOGLE_ANALYTICS_ID);
    if (!document.querySelector(`script[data-aka-analytics="google"]`)) {
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${GOOGLE_ANALYTICS_ID}`;
      script.dataset.akaAnalytics = "google";
      document.head.appendChild(script);
    }
  }

  if (!META_PIXEL_ID) {
    window.dispatchEvent(new Event("aka:analytics-ready"));
    return;
  }
  if (!analyticsWindow.fbq) {
    const fbq: MetaPixel = Object.assign((...args: unknown[]) => {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue.push(args);
    }, { queue: [] as unknown[][], loaded: true, version: "2.0", push: (...args: unknown[]) => fbq(...args) });
    analyticsWindow.fbq = fbq;
    analyticsWindow._fbq = fbq;
  }
  analyticsWindow.fbq("consent", "grant");
  analyticsWindow.fbq("init", META_PIXEL_ID);
  analyticsWindow.fbq("track", "PageView");
  if (!document.querySelector(`script[data-aka-analytics="meta"]`)) {
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    script.dataset.akaAnalytics = "meta";
    document.head.appendChild(script);
  }
  window.dispatchEvent(new Event("aka:analytics-ready"));
}
