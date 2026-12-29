"use client";

import { readPrivacyPreference } from "./privacy-preference";
import { canonicalOffers, catalogProducts } from "./commerce/catalog";
import { protocolEditions } from "./campaigns/protocol-editions";
import { commerceApiUrl } from "../components/product-detail/commerce-api";

export const storeId = "G-LV0HHXVPZT";
export const protocol = "hard-dance-protocol";
const starter = protocolEditions.free.slug;
const items = new Map<string,string>(catalogProducts.map(p => [p.slug, p.kind]));
for (const p of Object.values(protocolEditions)) items.set(p.slug, p.slug === starter ? "free" : "paid");
items.set(protocol, "paid");
export function saleItem(price: string, edition?: string) {
  return edition ?? canonicalOffers.find(o => o.paddlePriceId === price)?.catalogProductSlug;
}

type Tag = (...args: unknown[]) => void;
type StoreEvent = "view_item"|"demo_play"|"demo_complete"|"free_pack_click"|"free_pack_ready"|"free_download_click"|"checkout_click"|"begin_checkout";
type Session = { sessionId: string; browserSecret: string };
const internalKey = "aka:internal";
// Owner opt-out shared between the apex and www.
export function markInternalBrowser() {
  if (new URLSearchParams(location.search).get("aka_internal") !== "1") return;
  if (!["https://akasounds.com","https://www.akasounds.com"].includes(location.origin)) return;
  document.cookie = "aka_internal=1; Domain=akasounds.com; Path=/; Secure; SameSite=Lax; Max-Age=31536000";
}
export function publicStorePage() {
  try {
    return process.env.NODE_ENV === "production" && ["https://akasounds.com","https://www.akasounds.com"].includes(location.origin)
      && !localStorage.getItem(internalKey) && !document.cookie.split(/;\s*/).includes("aka_internal=1")
      && window.__akaPaddleEnvironment !== "sandbox"
      && !document.querySelector('[data-store-sandbox="true"]')
      && new URLSearchParams(location.search).get("aka_internal") !== "1"
      && /^\/(?:sounds(?:\/[a-z0-9-]+)?|free(?:\/[a-z0-9-]+)?|tutorials(?:\/[a-z0-9-]+)?|about|deat_aka|contact|privacy|terms|refunds|legal\/(?:terms|privacy|refunds))?\/?$/.test(location.pathname)
      && !/[?&](?:sandbox|preview|_ptxn|grant|token|internal)(?:=|&|$)/i.test(location.search);
  } catch { return false; }
}

export function pageFields() {
  const url = new URL(location.origin + location.pathname);
  const query = new URLSearchParams(location.search);
  for (const key of ["utm_source","utm_medium","utm_campaign","utm_content","utm_term","utm_id"]) {
    const value = query.get(key);
    if (value && /^[a-z0-9_-]{1,80}$/i.test(value) && !/\d{8}|^(?:txn|cus|ctm|ntf|evt)_/i.test(value)) url.searchParams.set(key,value);
  }
  let referrer = "";
  try { if (document.referrer) referrer = new URL(document.referrer).origin; } catch { /* Ignore invalid referrers. */ }
  return {page_location: url.href, page_referrer: referrer, store_scope: "store"};
}

function tag(): Tag | undefined {
  if (!publicStorePage() || readPrivacyPreference() !== "accepted") return;
  return (window as Window & {gtag?: Tag}).gtag;
}
export function trackStore(name: StoreEvent, slug?: string, placement?: string, demo?: string) {
  try {
    if (!slug || !items.has(slug)) return false;
    if ((name === "checkout_click" || name === "begin_checkout" || name === "view_item") && items.get(slug) !== "paid") return false;
    const ga = tag();
    if (!ga) return false;
    ga("event", name, {
      send_to: storeId, ...pageFields(), pack_type: items.get(slug), product_slug: slug,
      ...(placement && {placement}), ...(demo && {demo_name: demo}),
      items: [{item_id:slug, item_name:slug, quantity:1}],
    });
    return true;
  } catch { return false; }
}

let viewed = "";
export function productView() {
  const slug = /^\/(?:sounds|free)\/([a-z0-9-]+)\/?$/.exec(location.pathname)?.[1] ?? "";
  if (!slug) viewed = "";
  else if (slug !== viewed && trackStore("view_item", slug)) viewed = slug;
}

export function starterClick(e: MouseEvent) {
  const a = e.target instanceof Element ? e.target.closest("a") : null;
  if (!a || a.origin !== location.origin || a.pathname.replace(/\/$/,"") !== "/sounds/" + protocol
    || a.hash !== "#protocol-free-starter") return;
  trackStore("free_pack_click", starter, a.matches(".visual-intro-scroll") ? "hero"
    : a.matches(".free-h1-action") ? "catalog" : a.closest("header") ? "header"
    : location.pathname === "/" ? "home_link" : "product_link");
}

type Playback = Pick<HTMLAudioElement, "played" | "duration">;
let plays = new WeakMap<Playback, string>();
export function demoEvent(audio: Playback, name: string, placement: "home"|"product", ended = false) {
  if (ended) {
    if (plays.get(audio) === name && Number.isFinite(audio.duration) && audio.duration > 0) {
      // Seeking directly to the end is not a full listen.
      const ranges = audio.played;
      let seconds = 0;
      for (let i=0; i<ranges.length; i++) seconds += ranges.end(i) - ranges.start(i);
      if (seconds >= 0.95 * audio.duration) trackStore("demo_complete", protocol, placement, name);
    }
    plays.delete(audio);
  } else if (plays.get(audio) !== name && trackStore("demo_play", protocol, placement, name)) {
    plays.set(audio,name);
  }
}

const bound = new Map<string,Session>();
async function preference(session: Session, analytics: {consent: false}|{consent:true;clientId:string;sessionId:string}) {
  try {
    await fetch(commerceApiUrl("/api/purchase-access/session"), {
      method:"POST", headers:{"Content-Type":"application/json"}, cache:"no-store",
      body:JSON.stringify({action:"analytics", sessionId:session.sessionId, browserSecret:session.browserSecret, analytics}),
      redirect:"error", keepalive:true, signal:AbortSignal.timeout(3000),
    });
  } catch { /* Fail closed. Never interfere with checkout. */ }
}
export function withdrawAnalytics() {
  viewed = "";
  plays = new WeakMap();
  for (const session of bound.values()) void preference(session,{consent:false});
  bound.clear();
}

function bind(session: Session) {
  const ga = tag();
  if (!ga) return;
  bound.set(session.sessionId,session);
  // Do not retain session credentials beyond the Store checkout lifetime.
  setTimeout(() => {
    if (bound.get(session.sessionId) === session) bound.delete(session.sessionId);
  }, 30 * 60 * 1000).unref?.();
  const get = (field:string) => new Promise<string>(resolve => {
    const timer = setTimeout(() => resolve(""),2000);
    ga("get",storeId,field,(value: unknown) => {
      clearTimeout(timer);
      resolve(String(value ?? ""));
    });
  });
  void Promise.all([get("client_id"),get("session_id")]).then(([clientId,sessionId]) => {
    if (tag() && bound.get(session.sessionId) === session && /^\d{1,20}\.\d{1,15}$/.test(clientId)
      && /^[1-9]\d{8,10}$/.test(sessionId)) void preference(session,{consent:true,clientId,sessionId});
  }).catch(() => {});
}

export function observeCheckout(slug: string | undefined, session: Session, disabled: boolean) {
  let loaded = false;
  return () => {
    if (loaded || disabled || !slug) return;
    loaded = true;
    try {
      if (items.get(slug) !== "paid") return;
      if (trackStore("begin_checkout",slug)) bind(session);
      else if (readPrivacyPreference() === "rejected") {
        // A tab reload may reuse an earlier purchase session after a withdrawal.
        void preference(session,{consent:false});
      }
    } catch { /* The original Paddle callback remains independent. */ }
  };
}

export function freeAction(slug: string | undefined, action: "request"|"ready"|"download") {
  if (!slug || items.get(slug) !== "free") return;
  trackStore(action === "request" ? "free_pack_click" : action === "ready" ? "free_pack_ready" : "free_download_click",
    slug, action === "request" ? "request" : "modal");
}
