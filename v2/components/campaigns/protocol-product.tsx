import Image from "next/image";
import { ProductAudioPreview } from "../product-detail/product-audio-preview";
import { ProductPurchaseButton } from "../product-detail/product-purchase-button";
import { ProtocolBundleBonus } from "./protocol-bundle-bonus";
import { ProtocolEditionPrice } from "./protocol-edition-price";
import { ProtocolDownloadPreview } from "./protocol-download-preview";
import { protocolEditionAnchors, protocolEditionCovers as editionCovers } from "./protocol-merchandising";
import { protocolTrackDemos } from "./protocol-track-demos";
import { formatCampaignMoney } from "@/lib/campaigns/halloween-2026";
import {
  PROTOCOL_BONUS_PROJECT, PROTOCOL_PRESET_DISPLAY_COUNT, protocolEditions, type ProtocolEdition,
} from "@/lib/campaigns/protocol-editions";
import styles from "./protocol-product.module.css";

const assets = "/assets/christmas-2026";
const editions = ["bundle", "preset", "project"] as const;
const purchaseLabels = {
  bundle: "BUY COMPLETE BUNDLE",
  preset: "BUY PRESET PACK",
  project: "BUY FL STUDIO PROJECT",
} as const;
const tracks = [
  {
    id: 1, name: "Acid Lead", type: "LEAD / 160 BPM", duration: "0:06", url: assets + "/previews/acid-lead.mp3",
    waveform: [84, 84, 83, 87, 88, 87, 92, 83, 81, 79, 85, 85, 81, 87, 83, 86, 88, 87, 86, 85, 83, 77, 92, 79, 100, 81, 80, 89, 89, 87, 90, 85, 82, 84, 82, 87, 82, 84, 86, 89, 84, 84, 86, 83, 85, 88, 83, 87],
  },
  {
    id: 2, name: "Reese Bass", type: "BASS / 160 BPM", duration: "0:06", url: assets + "/previews/reese-bass.mp3",
    waveform: [88, 100, 93, 93, 90, 87, 93, 99, 85, 87, 91, 86, 88, 96, 96, 89, 90, 94, 98, 91, 89, 84, 76, 84, 85, 88, 91, 83, 81, 77, 82, 91, 91, 94, 91, 85, 82, 76, 89, 94, 90, 89, 96, 99, 95, 89, 88, 88],
  },
  {
    id: 3, name: "Rawstyle Kick", type: "KICK / 160 BPM", duration: "0:03", url: assets + "/previews/rawstyle-kick.mp3",
    waveform: [72, 91, 74, 75, 71, 68, 70, 91, 75, 78, 71, 67, 68, 91, 77, 80, 72, 67, 69, 93, 88, 71, 71, 68, 71, 96, 89, 73, 71, 65, 68, 99, 81, 71, 72, 66, 67, 93, 80, 73, 71, 66, 68, 100, 78, 69, 96, 70],
  },
  {
    id: 5, name: "Hardtechno Kick", type: "KICK LOOP / 160 BPM", duration: "0:03", url: assets + "/previews/hardtechno-kick.mp3",
    waveform: [88, 85, 89, 97, 99, 98, 93, 85, 90, 97, 98, 98, 97, 85, 89, 97, 99, 99, 100, 84, 89, 97, 99, 98, 100, 85, 89, 97, 98, 97, 98, 85, 89, 97, 98, 98, 94, 84, 89, 97, 99, 97, 96, 85, 89, 97, 98, 98],
  },
  {
    id: 4, name: "FX Riser", type: "FX / 160 BPM", duration: "0:06", url: assets + "/previews/fx-riser.mp3",
    waveform: [27, 27, 53, 47, 53, 74, 74, 87, 88, 93, 94, 100, 83, 93, 97, 89, 95, 96, 94, 92, 89, 85, 86, 79, 77, 81, 73, 72, 79, 73, 72, 69, 70, 69, 69, 66, 67, 65, 63, 66, 61, 60, 61, 63, 60, 62, 60, 99],
  },
] as const;

const money = (amount: number) => formatCampaignMoney(amount, "USD");
const individualTotal = protocolEditions.preset.amount + protocolEditions.project.amount;
const presetHighlights = [
  "Instant download after checkout",
  `${PROTOCOL_PRESET_DISPLAY_COUNT} Serum 2 presets`,
  "Inspired by Kruelty, Fantasm, Anderex, Rebelion, So\u00a0Juice & more",
  "Hybrid kicks for Hardtechno, Industrial, Rawstyle, Reverse Bass & Uptempo",
  "Drop-focused sound design for hard dance",
  "Custom macros for punch, tone, pitch & FX",
  "Royalty-free for original productions",
];
const presetCategories = [
  {
    icon: "∿",
    title: "Hybrid Kicks & Drums",
    description: "Hardtechno, Industrial, Rawstyle, Reverse Bass and Uptempo kicks, with drum patches to build around them.",
  },
  {
    icon: "◇",
    title: "Leads & Supersaws",
    description: "Acid leads, stabs and wide supersaws for hooks that cut through distorted kicks.",
  },
  {
    icon: "≋",
    title: "Aggressive Basses",
    description: "Reese basses, growls and guitar-style patches for movement and grit in the low end.",
  },
  {
    icon: "↯",
    title: "Screeches & FX",
    description: "Acid screeches, sirens, risers and impacts to build tension and land transitions.",
  },
  {
    icon: "⊙",
    title: "Custom Macros",
    description: "Shape punch, tone, pitch and effects with mapped controls right on the preset.",
  },
];

export function ProtocolProductSections({
  previewPricing, priceIds, saleEnabled, sandboxCheckout,
}: {
  previewPricing: boolean;
  priceIds: Partial<Record<ProtocolEdition, string>>;
  saleEnabled: boolean;
  sandboxCheckout?: { readonly clientToken: string; readonly publicDiscountId?: string };
}) {
  return (
    <div className={styles.chassis}>
      <nav className={styles.directory} aria-label="Hard Dance Protocol sections">
        <div className={styles.shell}>
          <a href="#protocol-contents">Hybrid style <span aria-hidden="true">↘</span></a>
          <a href="#protocol-demos">Sound previews <span aria-hidden="true">↘</span></a>
          <a href="#protocol-editions">Editions <span aria-hidden="true">↘</span></a>
        </div>
      </nav>

      <div className={styles.shell}>
        <section className={`${styles.section} ${styles.contents}`} id="protocol-contents" aria-labelledby="protocol-contents-title">
          <div className={styles.contentsCopy}>
            <p className={styles.kicker}>SERUM 2 PRESET PACK</p>
            <h2 id="protocol-contents-title">HYBRID STYLE</h2>
            <ul className={styles.presetHighlights} role="list">
              {presetHighlights.map((highlight) => (
                <li key={highlight}>
                  <span className={styles.highlightCheck} aria-hidden="true">✓</span>
                  <span>{highlight}</span>
                </li>
              ))}
            </ul>
            <div className={styles.presetOffer}>
              <a className={styles.metalButton} href="#protocol-preset">VIEW PRESET PACK <span aria-hidden="true">↘</span></a>
              <div className={styles.editionPrice}>
                <ProtocolEditionPrice
                  amount={protocolEditions.preset.amount}
                  previewPricing={previewPricing}
                  priceId={saleEnabled ? priceIds.preset : undefined}
                />
              </div>
            </div>
          </div>
          <figure className={styles.cover}>
            {/* eslint-disable-next-line @next/next/no-img-element -- The supplied cover is encoded locally with responsive WebP sizes. */}
            <img
              src={editionCovers.preset}
              width={500}
              height={500}
              loading="lazy"
              decoding="async"
              alt="Hard Dance Protocol cover artwork"
            />
          </figure>
        </section>

        <section className={styles.section} id="protocol-demos" aria-labelledby="protocol-demos-title" data-exclusive-preview-group>
          <div className={styles.sectionHeading}>
            <h2 id="protocol-demos-title">Listen before you buy</h2>
            <p>HARD DANCE PROTOCOL <span aria-hidden="true">/</span> {protocolTrackDemos.length} TRACK DEMOS</p>
          </div>
          <ProductAudioPreview layout="tabs" tracks={protocolTrackDemos} title="Hard Dance Protocol track demos" />
          <h3 className={styles.starterPreviewTitle}>Free Starter Pack sound previews</h3>
          <div className={styles.previewPlayer}>
            <ProductAudioPreview tracks={tracks} artwork={editionCovers.free} />
          </div>
        </section>

        <section className={`${styles.section} ${styles.whatsInside}`} id="protocol-whats-inside" aria-labelledby="protocol-whats-inside-title">
          <h2 id="protocol-whats-inside-title">What’s Inside</h2>
          <ul className={styles.categoryGrid} role="list">
            {presetCategories.map(({ icon, title, description }) => (
              <li className={styles.categoryCard} key={title}>
                <span className={styles.categoryIcon} aria-hidden="true">{icon}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.section} id="protocol-editions" aria-labelledby="protocol-editions-title">
          <div className={styles.sectionHeading}>
            <h2 id="protocol-editions-title">Choose your edition</h2>
            <p>{previewPricing ? "CHRISTMAS PRICE PREVIEW / ENDS DEC 31 · 11:59 PM BOGOTÁ TIME" : "USD"}</p>
          </div>
          <ul className={styles.editions}>
            {editions.map((key) => {
              const edition = protocolEditions[key];
              const priceId = priceIds[key];
              return (
                <li id={protocolEditionAnchors[key]} className={key === "bundle" ? styles.bundle : undefined} key={key}>
                  <div>
                    <Image src={editionCovers[key]} width={500} height={500} sizes="84px" alt="" className={styles.editionCover} />
                    <p className={styles.format}>{edition.format}</p>
                    {key === "bundle" && <p className={styles.bestValue}>BEST VALUE</p>}
                  </div>
                  <div>
                    <h3>{edition.name}</h3>
                    <p className={styles.spec}>{edition.description}</p>
                    {key === "bundle" && (
                      <>
                        <ProtocolBundleBonus />
                        <p className={styles.saving}>Save {money(individualTotal - edition.amount)} at regular pricing vs. buying both separately.</p>
                      </>
                    )}
                  </div>
                  <div className={styles.editionPrice}>
                    <ProtocolEditionPrice amount={edition.amount} previewPricing={previewPricing} priceId={saleEnabled ? priceId : undefined} />
                    <div className={styles.editionPurchase}>
                    {priceId ? (
                      <ProductPurchaseButton
                        priceId={priceId}
                        productName={edition.name}
                        analyticsSlug={edition.slug}
                        label={purchaseLabels[key]}
                        christmasEligiblePrice={saleEnabled}
                        returningEligiblePrice
                        sandboxCheckout={sandboxCheckout ? { ...sandboxCheckout, returningVerification: true } : undefined}
                      />
                    ) : (
                      <>
                        <button type="button" className="product-v2-buy-button" disabled>{purchaseLabels[key]} <span aria-hidden="true">→</span></button>
                        <p className={styles.spec}>{previewPricing ? "Checkout unavailable in preview." : "Checkout is not available yet."}</p>
                      </>
                    )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {previewPricing && <p className={styles.body}>Returning customer pricing requires a verified previous paid purchase. Discounts cannot be combined.</p>}
          <p className={styles.body}>Third-party plug-ins may be required. The Complete Bundle’s bonus FLP uses Serum 2, bx_control V2 and Endless Smile.</p>
        </section>

        <section className={`${styles.section} ${styles.dropStory}`} id="protocol-built-for-the-drop" aria-labelledby="protocol-built-for-the-drop-title">
          <div className={styles.dropStoryCopy}>
            <h2 id="protocol-built-for-the-drop-title">Built for the drop</h2>
            <p>Start with a kick that sets the direction of the track. Shape its tone and punch with the mapped controls, then layer leads, screeches and FX as the drop takes shape.</p>
            <p>Open the main <strong>FL Studio Project</strong> to hear the sounds in a full arrangement. Exclusive to the <strong>Complete Bundle</strong>, the <strong>{PROTOCOL_BONUS_PROJECT}</strong> bonus FLP puts two kicks from the Serum 2 Preset Pack into an editable session.</p>
            <div className={styles.dropStoryAction}>
              <a className={styles.metalButton} href="#protocol-editions">COMPARE EDITIONS <span aria-hidden="true">↗</span></a>
            </div>
          </div>
          <figure className={`${styles.cover} ${styles.dropStoryArt}`}>
            <Image
              src={`${assets}/protocol-cinematic-mobile-768.webp`}
              width={768}
              height={1024}
              sizes="(max-width: 528px) calc(100vw - 36px), (max-width: 1050px) 46vw, 492px"
              alt="Hard Dance Protocol android in white cybernetic armor"
            />
          </figure>
        </section>

        <section className={`${styles.section} ${styles.freebie}`} id={protocolEditionAnchors.free} aria-labelledby="protocol-freebie-title">
          <Image src={editionCovers.free} width={500} height={500} sizes="120px" alt="" className={styles.freeCover} />
          <div>
            <h2 id="protocol-freebie-title">{protocolEditions.free.name}</h2>
            <p className={styles.body}>{protocolEditions.free.description} Includes 3 kicks, 2 screeches, 2 bass/lead presets and 1 FX preset.</p>
          </div>
          {priceIds.free ? (
            <ProductPurchaseButton priceId={priceIds.free} analyticsSlug={protocolEditions.free.slug} productName={protocolEditions.free.name} label="GET FREE STARTER PACK" sandboxCheckout={sandboxCheckout ? { clientToken: sandboxCheckout.clientToken } : undefined} />
          ) : previewPricing ? <ProtocolDownloadPreview /> : <p className={styles.format}>$0.00 / DOWNLOAD COMING SOON</p>}
        </section>

      </div>
    </div>
  );
}
