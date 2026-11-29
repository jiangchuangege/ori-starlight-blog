import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  {
    key: "Content-Security-Policy",
    value: `default-src 'self'; script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; font-src 'self' data:; connect-src 'self' https:; frame-ancestors 'self'; base-uri 'self'; form-action 'self'`, 
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  output: "standalone",
  outputFileTracingRoot: process.cwd(),
  // Do NOT set assetPrefix: Next's own /_next/static files are served by the app
  // server. The versioned /_assets/<version>/ mount only carries media files
  // (see NEXT_PUBLIC_ASSET_BASE + the asset() helper).
  generateBuildId: async () => {
    const raw = process.env.ASSET_VERSION;
    const cleaned = (raw || "ori-starlight").replace(/[^a-zA-Z0-9_-]/g, "");
    return cleaned.slice(0, 64) || "ori-starlight";
  },
  images: {
    formats: ["image/avif", "image/webp"],
    maximumDiskCacheSize: 0,
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
  experimental: { isrFlushToDisk: false },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      { source: "/videos/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/music/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};

export default nextConfig;
