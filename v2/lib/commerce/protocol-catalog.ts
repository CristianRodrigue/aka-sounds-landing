import { protocolEditions, type ProtocolEdition } from "../campaigns/protocol-editions";
import type { CatalogProduct, FulfillmentPolicy, Offer, PaddleCatalogMapping } from "./types";

const objects = {
  preset: "AKA_SOUNDS_HARD_DANCE_PROTOCOL_SERUM_2_PRESET_PACK.zip",
  project: "AKA_SOUNDS_HARD_DANCE_PROTOCOL_FL_STUDIO_PROJECT.zip",
  bundle: "AKA_SOUNDS_HARD_DANCE_PROTOCOL_COMPLETE_BUNDLE.zip",
  free: "AKA_SOUNDS_HARD_DANCE_PROTOCOL_FREE_EDITION.zip",
} as const satisfies Record<ProtocolEdition, string>;

// Each one-time USD price and its product were verified in Paddle LIVE.
const liveMappings = {
  preset: { productId: "pro_01m9jxqea9ns2838srzaw61bhp", priceId: "pri_01m9jxv13c2gre370accghvsrk" },
  project: { productId: "pro_01m9jxwzakjnacbae81rvx6g42", priceId: "pri_01m9jxz05pr50b5e8n6mw0e073" },
  bundle: { productId: "pro_01m9jy0kmsa6ndcma50m1rxr1p", priceId: "pri_01m9jy248mkkxqxwt35fen161y" },
  free: { productId: "pro_01m9jy29xtpmt55cypymykqp2g", priceId: "pri_01m9jy2qk5t75q5mmeq4ty3awd" },
} as const satisfies Record<ProtocolEdition, PaddleCatalogMapping>;

const sandboxMappings = {
  preset: { productId: "pro_01m9jznyc0jxfe2j4g934ftz3r", priceId: "pri_01m9jzp4xmt1mmc7bsw5r5xmj0" },
  project: { productId: "pro_01m9jzpaya5ecpmfk81q5bc5rz", priceId: "pri_01m9jzpfg0ekkc30ygp0zdv0d7" },
  bundle: { productId: "pro_01m9jzq0f8j1ssb5dcaxzzbw7c", priceId: "pri_01m9jzq5n5ntxd4vpfebb04407" },
  free: { productId: "pro_01m9jzqadyvvz53e06gzs28sek", priceId: "pri_01m9jzqfhg91czcx4naxa3k0e2" },
} as const satisfies Record<ProtocolEdition, PaddleCatalogMapping>;

export function protocolCatalog() {
  const products: CatalogProduct[] = [];
  const offers: Offer[] = [];
  const policies: FulfillmentPolicy[] = [];

  for (const key of Object.keys(objects) as ProtocolEdition[]) {
    const { priceId, productId } = liveMappings[key];
    const edition = protocolEditions[key];
    const title = `Hard Dance Protocol Vol. 1 — ${edition.name}`;
    const offerId = `offer-${edition.slug}`;
    products.push({ slug: edition.slug, title, kind: key === "free" ? "free" : "paid", source: "new-products" });
    offers.push({
      id: offerId,
      catalogProductSlug: edition.slug,
      paddle: { live: liveMappings[key], sandbox: sandboxMappings[key] },
      paddlePriceId: priceId,
      paddleProductId: productId,
      historicalPriceIds: [],
      verification: "verified",
      availability: "active",
    });
    policies.push({
      offerId,
      productName: title,
      emailSubject: key === "free" ? "Your AKA SOUNDS Free Access!" : "Your AKA SOUNDS Download Request!",
      storageObject: { kind: "static", objectName: objects[key] },
    });
  }
  return { products, offers, policies };
}
