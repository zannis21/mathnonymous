import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/privacy"], disallow: ["/me", "/admin", "/k/", "/consent/", "/board", "/api/", "/logout"] }],
    sitemap: "https://mathnonymous.com/sitemap.xml",
    host: "https://mathnonymous.com",
  };
}
