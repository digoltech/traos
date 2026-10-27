import type { MetadataRoute } from "next";
import { absoluteUrl, indexingEnabled } from "../src/lib/seo";
import { featurePages, guidePages } from "../src/features/marketing/content";
import { approvedPrivacyNotice } from "../src/lib/legal";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!indexingEnabled) return [];
  const paths = [
    "/",
    "/pricing",
    "/features",
    "/faq",
    "/guides",
    "/contact",
    "/terms-and-conditions",
    ...(approvedPrivacyNotice() ? ["/privacy-policy"] : []),
    ...featurePages.map((page) => `/features/${page.slug}`),
    ...guidePages.map((page) => `/guides/${page.slug}`),
  ];
  // Do not fabricate lastModified dates on every crawl/build.
  return paths.map((path) => ({ url: absoluteUrl(path) }));
}
