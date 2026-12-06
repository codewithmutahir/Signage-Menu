import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
];

function supabaseHost(): string | null {
  const raw = process.env.SUPABASE_URL;
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

// next/image throws in dev for remote hosts that are not listed here, which crashes the items page.
function supabaseImagePatterns(): NonNullable<NonNullable<NextConfig["images"]>["remotePatterns"]> {
  const origin = supabaseHost();
  if (!origin) return [];
  return [{ protocol: "https", hostname: new URL(origin).hostname, pathname: "/storage/v1/object/public/**" }];
}

function contentSecurityPolicy(): string {
  const scriptSrc = process.env.NODE_ENV === "production" ? "'self' 'unsafe-inline'" : "'self' 'unsafe-inline' 'unsafe-eval'";
  const supabase = supabaseHost();
  const imgSrc = ["'self'", "data:", "blob:", supabase].filter(Boolean).join(" ");
  const connectSrc = ["'self'", supabase].filter(Boolean).join(" ");
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imgSrc}`,
    "font-src 'self'",
    `connect-src ${connectSrc}`,
    process.env.NODE_ENV === "production" ? "upgrade-insecure-requests" : "",``
  ]
    .filter(Boolean)
    .join("; ");
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  images: {
    qualities: [70, 75],
    remotePatterns: supabaseImagePatterns(),
  },
  serverExternalPackages: ["sharp"],
  async headers() {
    const headers = [
      ...securityHeaders,
      { key: "Content-Security-Policy", value: contentSecurityPolicy() },
    ];
    if (process.env.NODE_ENV === "production") {
      headers.push({
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains; preload",
      });
    }
    return [
      { source: "/item-images/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/signage-slides/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/:path*", headers },
    ];
  },
};

export default nextConfig;
