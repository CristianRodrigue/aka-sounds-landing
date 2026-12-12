"use client";

import { CHRISTMAS_PUBLIC_PERCENT, CHRISTMAS_RETURNING_PERCENT } from "@/lib/campaigns/protocol-editions";
import { discountedMinorUnits, formatCampaignMoney } from "@/lib/campaigns/halloween-2026";
import { useChristmasPackOffer } from "./christmas-offer";
import styles from "./protocol-product.module.css";

export function ProtocolEditionPrice({
  amount, previewPricing, priceId, compact = false,
}: { amount: number; previewPricing: boolean; priceId?: string; compact?: boolean }) {
  const offer = useChristmasPackOffer(priceId ?? "", Boolean(priceId));
  const publicSale = previewPricing || offer?.mode === "live";
  const publicAmount = discountedMinorUnits(amount, CHRISTMAS_PUBLIC_PERCENT);
  const money = (value: number) => formatCampaignMoney(value, "USD");

  return (
    <>
      {publicSale ? (
        <>
          <p><span className={styles.srOnly}>Regular price </span><del>{money(amount)}</del> <strong>{money(publicAmount)}</strong> <span className={styles.offerTag}>{CHRISTMAS_PUBLIC_PERCENT}% OFF</span></p>
          {!compact && <p className={styles.spec}>Save {money(amount - publicAmount)} on the regular price.</p>}
        </>
      ) : <p><strong>{money(amount)}</strong></p>}
      {previewPricing && !compact && (
        <p className={styles.returningPrice}>
          Returning customer preview · {CHRISTMAS_RETURNING_PERCENT}% OFF <b>{money(discountedMinorUnits(amount, CHRISTMAS_RETURNING_PERCENT))}</b>
        </p>
      )}
    </>
  );
}
