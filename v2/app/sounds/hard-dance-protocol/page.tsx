import { notFound } from "next/navigation";
import { connection } from "next/server";
import { SiteNavigation } from "@/components/site-navigation";
import { ProtocolHero } from "@/components/campaigns/protocol-hero";
import { ProtocolProductSections } from "@/components/campaigns/protocol-product";
import { ChristmasAtmosphere } from "@/components/campaigns/christmas-campaign";
import { ProductAmbientFigure, ProductFooter } from "@/components/product-detail/product-detail-page";
import styles from "@/components/campaigns/protocol-hero.module.css";
import { isChristmasCampaignVisible } from "@/lib/campaigns/christmas-2026";
import { StructuredData } from "@/components/structured-data";
import { protocolMetadata, protocolProductData } from "@/lib/campaigns/protocol-seo";
import { getProtocolStorefront } from "@/lib/campaigns/protocol-storefront";

export async function generateMetadata() {
  await connection();
  return protocolMetadata();
}

export default async function HardDanceProtocolPage({
  searchParams,
}: PageProps<"/sounds/hard-dance-protocol">) {
  await connection();
  const storefront = getProtocolStorefront();
  const { previewPricing, checkoutEnabled, priceIds, saleEnabled, sandboxCheckout } = storefront;
  const videoPreview = !previewPricing || (await searchParams).hero !== "static";
  const christmas = isChristmasCampaignVisible();
  if (!christmas && !checkoutEnabled) notFound();
  const product = protocolProductData(storefront);

  return (
    <>
      {product && <StructuredData data={product} />}
      <SiteNavigation />
      <main className={styles.productPage} id="protocol-top" data-store-sandbox={sandboxCheckout ? "true" : undefined}>
        {christmas && <ChristmasAtmosphere />}
        <ProtocolHero productPage launchPreview={!checkoutEnabled} videoPreview={videoPreview} />
        <ProtocolProductSections
          previewPricing={previewPricing}
          priceIds={priceIds}
          saleEnabled={saleEnabled}
          sandboxCheckout={sandboxCheckout}
        />
        <section className="product-v2-final-cta section-dark" id="protocol-purchase" aria-labelledby="protocol-purchase-title">
          <ProductAmbientFigure tone="dark" variant="cross" />
          <div className="product-v2-section-shell">
            <div className="product-v2-final-row">
              <h2 id="protocol-purchase-title">HARD DANCE PROTOCOL<br /><span>VOL. 1</span></h2>
              <div className="product-v2-final-buy">
                <a className="product-v2-buy-button" href="#protocol-editions">COMPARE EDITIONS <span aria-hidden="true">→</span></a>
              </div>
            </div>
          </div>
        </section>
      </main>
      <ProductFooter />
    </>
  );
}
