import Link from "next/link";
import { PROTOCOL_PRODUCT_HREF } from "@/lib/campaigns/christmas-2026";
import { PROTOCOL_BONUS_PROJECT, PROTOCOL_PRESET_DISPLAY_COUNT } from "@/lib/campaigns/protocol-editions";
import { ProtocolHeroVideoPreview } from "./protocol-hero-video-preview";
import { protocolEditionAnchors } from "./protocol-merchandising";
import styles from "./protocol-hero.module.css";
import productStyles from "./protocol-product.module.css";

const artwork = "/assets/christmas-2026/protocol-cinematic";
const signal = [3, 9, 15, 6, 21, 28, 19, 33, 15, 7, 19, 13, 25, 34, 23, 14, 6, 14, 22, 12, 5, 15, 8, 4];

export function ProtocolHero({
  productPage = false,
  launchPreview = true,
  videoPreview = false,
}: { productPage?: boolean; launchPreview?: boolean; videoPreview?: boolean }) {
  const Heading = productPage ? "h1" : "h2";

  return (
    <div className={`${styles.hero} ${styles.metalHero}`} data-protocol-hero>
      <div className={styles.scene} aria-hidden="true">
        <picture>
          <source media="(max-width: 700px)" srcSet={`${artwork}-mobile-480.webp 480w, ${artwork}-mobile-768.webp 768w`} sizes="100vw" />
          {/* eslint-disable-next-line @next/next/no-img-element -- Local WebP files are already sized and encoded for this composition. */}
          <img
            src={`${artwork}-1280.webp`}
            srcSet={`${artwork}-960.webp 960w, ${artwork}-1280.webp 1280w, ${artwork}-1536.webp 1536w`}
            sizes="(min-width: 1750px) 1750px, 100vw"
            width={1536}
            height={1024}
            loading={productPage ? "eager" : "lazy"}
            fetchPriority={productPage ? "high" : undefined}
            decoding="async"
            alt=""
          />
        </picture>
        {videoPreview && <ProtocolHeroVideoPreview />}
      </div>

      <div className={styles.grid} aria-hidden="true" />
      <div className={styles.trace} aria-hidden="true" />

      <div className={styles.stage}>
        <div className={styles.masthead}>
          <span><i aria-hidden="true" /> AKA SOUNDS</span>
          <span>{launchPreview ? <>CHRISTMAS 2026 <b aria-hidden="true">{"//"}</b> LAUNCH PREVIEW</> : "HARD DANCE PROTOCOL / VOL. 1"}</span>
        </div>

        <div className={styles.copy}>
          <p className={styles.kicker}>SERUM 2 PRESET COLLECTION</p>
          <Heading className={styles.title} id="hard-dance-protocol-title">
            <span>HARD DANCE</span>{" "}
            <span>PROTOCOL</span>
          </Heading>

          <div className={styles.controlPanel}>
            <p>
              <strong>{PROTOCOL_PRESET_DISPLAY_COUNT} Serum 2 presets</strong> for hard dance, hard techno and rawstyle.{" "}
              Get the <strong>{PROTOCOL_BONUS_PROJECT} bonus FLP</strong> exclusively with the Complete Bundle.
            </p>
            <div className={styles.actions}>
              {productPage ? (
                <>
                  <a className={productStyles.metalButton} href="#protocol-editions">COMPARE EDITIONS <span aria-hidden="true">↘</span></a>
                  <a className={`${productStyles.metalButton} ${productStyles.gunmetal}`} href="#protocol-demos">SOUND PREVIEWS <span aria-hidden="true">↓</span></a>
                </>
              ) : (
                <Link className={productStyles.metalButton} href={PROTOCOL_PRODUCT_HREF}>VIEW PRODUCT <span aria-hidden="true">↗</span></Link>
              )}
            </div>
          </div>
        </div>

        <div className={styles.signal} aria-hidden="true">
          {signal.map((height, index) => <span key={index} style={{ height }} />)}
        </div>
        <div className={styles.rail}>
          <span className={styles.spectrum} aria-hidden="true"><i /><i /><i /></span>
          <Link className={styles.railLabel} href={`${productPage ? "" : PROTOCOL_PRODUCT_HREF}#${protocolEditionAnchors.free}`}>
            FREE STARTER PACK <span>8 PRESETS + 20 WAVS</span> <b aria-hidden="true">{productPage ? "↓" : "↗"}</b>
          </Link>
        </div>
      </div>
    </div>
  );
}
