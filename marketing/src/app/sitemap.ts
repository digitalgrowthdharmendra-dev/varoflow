import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";

const PATHS = ["/", "/pricing/", "/contact/", "/terms/", "/privacy/", "/refund-policy/", "/shipping-policy/", "/data-deletion/"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.map((p) => ({
    url: `${SITE.url}${p}`,
    changeFrequency: p === "/" || p === "/pricing/" ? "weekly" : "yearly",
    priority: p === "/" ? 1 : p === "/pricing/" ? 0.8 : 0.3,
  }));
}
