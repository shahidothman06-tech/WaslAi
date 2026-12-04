import type { MetadataRoute } from "next";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["ar", "en"].map((locale) => ({
    url: `${siteUrl}/${locale}`,
    changeFrequency: "weekly",
    priority: locale === "ar" ? 1 : 0.9,
    alternates: { languages: { ar: `${siteUrl}/ar`, en: `${siteUrl}/en` } },
  }));
}
