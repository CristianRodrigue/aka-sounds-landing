import { SITE_URL, createNoindexMetadata, createPageMetadata } from "../seo";
import { CHRISTMAS_PUBLIC_PERCENT, protocolEditions } from "./protocol-editions";
import { discountedMinorUnits } from "./halloween-2026";
import { isChristmasOfferActive, type ChristmasOffer } from "./christmas-offer";
import { getChristmasOffer, PROTOCOL_PRODUCT_HREF } from "./christmas-2026";
import { getProtocolStorefront } from "./protocol-storefront";
import { protocolEditionAnchors, protocolEditionCovers } from "@/components/campaigns/protocol-merchandising";

const title = "Hard Dance Protocol Vol. 1 – Serum 2 Presets & FL Studio Project | AKA Sounds";
const description = "Hear 5 hard dance demos, try 8 free Serum 2 presets and 20 WAVs, and explore the full preset pack and FL Studio project for hard techno, rawstyle and uptempo.";
const url = SITE_URL + PROTOCOL_PRODUCT_HREF;

export function isProtocolPublished(store = getProtocolStorefront()) {
  return store.checkoutEnabled && !store.previewPricing && !store.sandboxCheckout;
}

export function protocolMetadata() {
  if (!isProtocolPublished()) return createNoindexMetadata(title);
  return createPageMetadata({
    title, description, path: PROTOCOL_PRODUCT_HREF,
    image: protocolEditionCovers.bundle, imageAlt: "Hard Dance Protocol Vol. 1 – Complete Bundle",
  });
}

export function protocolProductData(store: ReturnType<typeof getProtocolStorefront>, offer: ChristmasOffer | null = getChristmasOffer()) {
  if (!isProtocolPublished(store)) return null;
  const onSale = store.saleEnabled && offer?.mode === "live" && isChristmasOfferActive(offer);
  // Only advertise the public prices of the three paid editions.
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: "Hard Dance Protocol Vol. 1",
    description,
    url,
    image: [SITE_URL + protocolEditionCovers.bundle],
    brand: { "@type": "Brand", name: "AKA Sounds" },
    offers: (["bundle", "preset", "project"] as const).map((key) => {
      const { name, amount } = protocolEditions[key];
      const price = onSale ? discountedMinorUnits(amount, CHRISTMAS_PUBLIC_PERCENT) : amount;
      return {
        "@type": "Offer", name, url: url + "#" + protocolEditionAnchors[key],
        price: (price / 100).toFixed(2), priceCurrency: "USD",
        availability: "https://schema.org/InStock",
      };
    }),
  };
}
