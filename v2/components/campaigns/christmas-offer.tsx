"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { CHRISTMAS_PUBLIC_PERCENT } from "@/lib/campaigns/protocol-editions";
import {
  CHRISTMAS_EXISTING_PACK_PERCENT,
  christmasPackPrice,
  isChristmasOfferActive,
  type ChristmasOffer,
} from "@/lib/campaigns/christmas-offer";
import { formatCampaignMoney, HALLOWEEN_2026 } from "@/lib/campaigns/halloween-2026";
import type { ChristmasReturningWindow } from "@/lib/campaigns/christmas-returning-config";
import { HalloweenPrice } from "./halloween-campaign";
import styles from "./christmas-campaign.module.css";

const OfferContext = createContext<ChristmasOffer | null>(null);
const ReturningOfferContext = createContext<ChristmasReturningWindow | null>(null);

export function ChristmasOfferProvider({
  offer, returningWindow, renderedAt, children,
}: { offer: ChristmasOffer | null; returningWindow: ChristmasReturningWindow | null; renderedAt: number; children: ReactNode }) {
  const [observedAt, setObservedAt] = useState(renderedAt);
  const now = Math.max(renderedAt, observedAt);
  const active = isChristmasOfferActive(offer, now);
  const returningActive = returningWindow && returningWindow.startsAt <= now && now < returningWindow.endsAt;
  useEffect(() => {
    const windows = [offer?.mode === "live" ? offer : null, returningWindow];
    const boundaries = windows.flatMap((window) => window ? [window.startsAt, window.endsAt] : []).filter((value) => value > now);
    if (!boundaries.length) return;
    const refresh = () => setObservedAt(Date.now());
    const boundary = Math.min(...boundaries);
    const delay = Math.min(Math.max(boundary - Date.now(), 0) + 1, 2_147_483_647);
    const timeout = boundary > now ? window.setTimeout(refresh, delay) : undefined;
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [offer, now, returningWindow]);

  return <OfferContext.Provider value={active ? offer : null}>
    <ReturningOfferContext.Provider value={returningActive ? returningWindow : null}>{children}</ReturningOfferContext.Provider>
  </OfferContext.Provider>;
}

export function useChristmasPackOffer(priceId: string, additionalEligiblePrice = false) {
  const offer = useContext(OfferContext);
  return additionalEligiblePrice || christmasPackPrice(priceId) ? offer : null;
}

export function useChristmasPreview() {
  return useContext(OfferContext)?.mode === "preview";
}

export function ChristmasAnnouncement({ protocolSaleEnabled, href }: { protocolSaleEnabled: boolean; href: string }) {
  const offer = useContext(OfferContext);
  if (!offer || (offer.mode === "live" && !protocolSaleEnabled)) return null;
  return (
    <aside className={styles.announcement} aria-label="Hard Dance Protocol Christmas sale" data-christmas-announcement>
      <Link className={styles.announcementInner} href={href}>
        <strong className={styles.announcementDiscount}>{CHRISTMAS_PUBLIC_PERCENT}% OFF</strong>
        <span className={styles.announcementCopy}>
          <span>{offer.mode === "preview" ? "CHRISTMAS SALE PREVIEW" : "CHRISTMAS SALE 2026"}</span>
          <strong>HARD DANCE PROTOCOL</strong>
        </span>
        <span className={styles.announcementCta}>SHOP EDITIONS <span aria-hidden="true">↗</span></span>
      </Link>
    </aside>
  );
}

export function useChristmasReturningOffer(priceId: string, additionalEligiblePrice = false) {
  const offer = useContext(ReturningOfferContext);
  return additionalEligiblePrice || christmasPackPrice(priceId) ? offer : null;
}

export function StorePackPrice({
  priceId, normalPrice, referencePrice,
}: { priceId: string; normalPrice: string; referencePrice?: string }) {
  const offer = useChristmasPackOffer(priceId);
  const pack = offer && christmasPackPrice(priceId);
  if (!pack) {
    return <HalloweenPrice priceId={priceId} normalPrice={normalPrice} referencePrice={referencePrice} />;
  }
  const regular = formatCampaignMoney(pack.amount, pack.currency);
  const promotional = formatCampaignMoney(pack.saleAmount, pack.currency);
  return (
    <span className={styles.salePrice} aria-label={`Regular price ${regular}, Christmas price ${promotional}, ${CHRISTMAS_EXISTING_PACK_PERCENT} percent off`}>
      <del>{regular}</del>
      <strong>{promotional}</strong>
      <span className={styles.saleBadge}>{CHRISTMAS_EXISTING_PACK_PERCENT}% OFF</span>
    </span>
  );
}

export function ChristmasFeaturedPrice() {
  const priceId = HALLOWEEN_2026.products[1].priceId;
  const offer = useChristmasPackOffer(priceId);
  if (!offer) return null;
  return <div className={styles.featuredSalePrice}><StorePackPrice priceId={priceId} normalPrice="$19.99" /></div>;
}
