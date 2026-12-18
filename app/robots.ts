import type { MetadataRoute } from "next";
import { getPublicSiteUrl } from "@/lib/public-url";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getPublicSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/dashboard/", "/api/", "/invite/"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
