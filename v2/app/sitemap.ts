import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";
import { PROTOCOL_PRODUCT_HREF } from "@/lib/campaigns/christmas-2026";
import { isProtocolPublished } from "@/lib/campaigns/protocol-seo";

export const dynamic = "force-dynamic";

const publicPaths = [
  "/",
  "/sounds/hardtechno-essentials-vol-1",
  "/sounds/modern-raw-kick-arsenal-vol-1",
  "/contact",
  "/privacy",
  "/terms",
  "/refunds",
  "/deat_aka",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = isProtocolPublished() ? [...publicPaths, PROTOCOL_PRODUCT_HREF] : publicPaths;
  return paths.map((path) => ({ url: `${SITE_URL}${path}` }));
}
