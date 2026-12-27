import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: "https://mathnonymous.com/", lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: "https://mathnonymous.com/privacy", lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];
}
