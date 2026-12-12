import Image from "next/image";
import Link from "next/link";
import { PROTOCOL_PRODUCT_HREF } from "@/lib/campaigns/christmas-2026";
import { PROTOCOL_PRESET_DISPLAY_COUNT, protocolEditions, type ProtocolEdition } from "@/lib/campaigns/protocol-editions";
import { StorePackPrice } from "../campaigns/christmas-offer";
import { ProtocolBundleBonus } from "../campaigns/protocol-bundle-bonus";
import { ProtocolEditionPrice } from "../campaigns/protocol-edition-price";
import { protocolEditionAnchors, protocolEditionCovers } from "../campaigns/protocol-merchandising";
import styles from "./protocol-home-catalog.module.css";

const ASSET_ROOT = "/assets";
const PREMIUM_PRODUCT_PATH = "/sounds/hardtechno-essentials-vol-1";
const NEW_PREMIUM_PRODUCT_PATH = "/sounds/modern-raw-kick-arsenal-vol-1";
type ProtocolListing = {
  previewPricing: boolean;
  priceIds: Partial<Record<ProtocolEdition, string>>;
  saleEnabled: boolean;
};

const protocolCardDetails = {
  bundle: { detail: "SERUM 2 PRESETS + MAIN FLP", action: "VIEW BUNDLE" },
  preset: { detail: `${PROTOCOL_PRESET_DISPLAY_COUNT} SERUM 2 PRESETS`, action: "VIEW PRESET PACK" },
  project: { detail: "MAIN HARD DANCE PROTOCOL PROJECT", action: "VIEW PROJECT" },
} as const;

function ProtocolCatalogCard({ editionKey, protocol }: { editionKey: keyof typeof protocolCardDetails; protocol: ProtocolListing }) {
  const edition = protocolEditions[editionKey];
  const { detail, action } = protocolCardDetails[editionKey];
  return (
    <article className="sample-catalog-card">
      <Image className="sample-catalog-art" src={protocolEditionCovers[editionKey]} alt="" width={500} height={500} sizes="(max-width: 760px) 112px, 164px" />
      <div className="sample-catalog-copy">
        <p className="sample-catalog-label">HARD DANCE PROTOCOL VOL. 1</p>
        <h3>{edition.name.toUpperCase()}</h3>
        <p className="sample-catalog-type">{detail}</p>
        {editionKey === "bundle" && <ProtocolBundleBonus />}
        <div className={styles.price}>
          <ProtocolEditionPrice amount={edition.amount} previewPricing={protocol.previewPricing} priceId={protocol.saleEnabled ? protocol.priceIds[editionKey] : undefined} compact />
        </div>
        <Link className="motion-cta" href={`${PROTOCOL_PRODUCT_HREF}#${protocolEditionAnchors[editionKey]}`}>
          {action} <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}

const sampleShapeColumns = [-216, -60, 96, 252, 408, 564, 720, 876, 1032, 1188, 1344, 1500, 1656, 1812] as const;
const sampleShapeRows = Array.from({ length: 12 }, (_, row) => ({
  y: 30 + row * 52,
  rotations: sampleShapeColumns.map((_, index) =>
    (row + index) % 2 === 0 ? 0 : 180,
  ),
}));

function SamplePacksShapeGrid() {
  return (
    <svg
      className="sample-exact-shape-grid"
      viewBox="0 0 1440 550"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <g className="sample-exact-shape-grid-track">
        {sampleShapeRows.flatMap(({ y, rotations }) =>
          sampleShapeColumns.map((x, index) => (
            <polygon
              key={`${x}-${y}`}
              points="15,0 30,30 0,30"
              transform={`translate(${x} ${y}) rotate(${rotations[index]} 15 15)`}
              fill="none"
              stroke="#202020"
              strokeOpacity={0x12 / 255}
              strokeWidth="1"
            />
          )),
        )}
      </g>
    </svg>
  );
}

export function SamplePacksSection({ protocol }: { protocol?: ProtocolListing }) {
  return (
    <section className={`sample-exact-section section-light${protocol ? ` ${styles.expanded}` : ""}`} id="sample-packs">
      <SamplePacksShapeGrid />
      <div className="sample-exact-inner">
        <p className="sample-exact-index" data-motion-reveal data-motion-delay="0">02 / PRODUCTS</p>
        <h2 className="sample-exact-heading" data-motion-reveal data-motion-delay="70">SAMPLE PACKS</h2>
        <p className="sample-exact-description" data-motion-reveal data-motion-delay="120">{protocol ? "Sample packs, Serum presets and bundles for hard dance production." : "Two premium packs."}</p>

        <div className="sample-catalog-grid" aria-label="Sample pack catalog">
          {protocol && <>
            <ProtocolCatalogCard editionKey="bundle" protocol={protocol} />
            <ProtocolCatalogCard editionKey="preset" protocol={protocol} />
          </>}
          <article className="sample-catalog-card sample-catalog-card-new" data-motion-reveal data-motion-delay="170">
            <img
              className="sample-catalog-art"
              src={`${ASSET_ROOT}/modern-raw-kick-arsenal-vol-1-cover.png`}
              alt="Modern Raw Kick Arsenal Vol. 1 Full Edition artwork"
            />
            <div className="sample-catalog-copy">
              <p className="sample-catalog-label">{protocol ? "PREMIUM SAMPLE PACK" : "NEW / PREMIUM SAMPLE PACK"}</p>
              <h3>MODERN RAW KICK<br />ARSENAL VOL. 1</h3>
              <p className="sample-catalog-type">FULL EDITION / <StorePackPrice priceId="pri_01m0zn4mcma11bnywpvcp2qfk0" normalPrice="$19.99" /></p>
              <a className="motion-cta" href={NEW_PREMIUM_PRODUCT_PATH}>EXPLORE PACK <span className="motion-cta-arrow">→</span></a>
            </div>
          </article>

          <article className="sample-catalog-card" data-motion-reveal data-motion-delay="230">
            <img
              className="sample-catalog-art"
              src={`${ASSET_ROOT}/HARDTECHNO-ESSENTIALS-VOL.-1.jpg`}
              alt="Hardtechno Essentials Vol. 01 artwork"
            />
            <div className="sample-catalog-copy">
              <p className="sample-catalog-label">PREMIUM SAMPLE PACK</p>
              <h3>HARDTECHNO ESSENTIALS<br />VOL. 01</h3>
              <p className="sample-catalog-type">FULL EDITION / <StorePackPrice priceId="pri_01kk855x7wk29gv2d4hgz60k63" normalPrice="$14.99" /></p>
              <a className="motion-cta" href={PREMIUM_PRODUCT_PATH}>EXPLORE PACK <span className="motion-cta-arrow">→</span></a>
            </div>
          </article>

        </div>

        <div className="sample-catalog-end-rule" aria-hidden="true" />
        {!protocol && <p className="sample-catalog-footer">2 PREMIUM PACKS</p>}
      </div>
    </section>
  );
}

export function DawProjectsSection({ protocol }: { protocol: ProtocolListing }) {
  return (
    <section className={`sample-exact-section section-light ${styles.expanded} ${styles.projects}`} id="daw-projects" aria-labelledby="daw-projects-title">
      <div className="sample-exact-inner">
        <h2 className="sample-exact-heading" id="daw-projects-title">DAW PROJECTS</h2>
        <p className="sample-exact-description">Editable projects for FL Studio.</p>
        <div className="sample-catalog-grid">
          <ProtocolCatalogCard editionKey="project" protocol={protocol} />
        </div>
      </div>
    </section>
  );
}
