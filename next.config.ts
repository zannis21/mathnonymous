import type { NextConfig } from "next";

const PRIVATE = ["/me/:path*", "/admin/:path*", "/k/:path*", "/consent/:path*", "/board/:path*", "/api/:path*", "/logout"];

const nextConfig: NextConfig = {
  async headers() {
    return [
      // Private areas (student pages, admin, personal key links) must never appear in Google.
      ...PRIVATE.map((source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] })),
      // The old *.vercel.app addresses keep working, but only mathnonymous.com gets indexed.
      {
        source: "/:path*",
        has: [{ type: "host" as const, value: "(?<sub>.*)\\.vercel\\.app" }],
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
    ];
  },
};

export default nextConfig;
