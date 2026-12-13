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
// Protocol and port come from SUPABASE_URL: local Supabase is http://127.0.0.1:54321, not https.
function supabaseImagePatterns(): NonNullable<NonNullable<NextConfig["images"]>["remotePatterns"]> {
  const origin = supabaseHost();
  if (!origin) return [];
  const url = new URL(origin);
  return [
    {
      protocol: url.protocol === "http:" ? "http" : "https",
      hostname: url.hostname,
      port: url.port,
      pathname: "/storage/v1/object/public/**",
    },
  ];
}

// Swagger UI is loaded from this CDN on /api-docs only. The rest of the app keeps 'self' only.
const API_DOCS_CDN = "https://unpkg.com";

// Login/sign-up bot check (Turnstile). Its script loads from here and its widget runs in an iframe.
const TURNSTILE_HOST = "https://challenges.cloudflare.com";

function contentSecurityPolicy(options: { apiDocs?: boolean } = {}): string {
  const scriptSrc = process.env.NODE_ENV === "production" ? "'self' 'unsafe-inline'" : "'self' 'unsafe-inline' 'unsafe-eval'";
  const supabase = supabaseHost();
  const imgSrc = ["'self'", "data:", "blob:", supabase].filter(Boolean).join(" ");
  const connectSrc = ["'self'", supabase].filter(Boolean).join(" ");
  const cdn = options.apiDocs ? ` ${API_DOCS_CDN}` : "";
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    `script-src ${scriptSrc}${cdn} ${TURNSTILE_HOST}`,
    `frame-src ${TURNSTILE_HOST}`,
    `style-src 'self' 'unsafe-inline'${cdn}`,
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
    const apiDocsHeaders = [
      ...securityHeaders,
      { key: "Content-Security-Policy", value: contentSecurityPolicy({ apiDocs: true }) },
    ];
    return [
      { source: "/item-images/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/signage-slides/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/api-docs", headers: apiDocsHeaders },
      // Two CSP headers would be enforced together, so the docs page must not match the app-wide entry.
      { source: "/((?!api-docs$).*)", headers },
    ];
  },
  // Public API lives at /api/v1/*. Handlers stay under app/api/*, so old /api/* URLs (TV players in the field) keep working.
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: "/api/:path*" }];
  },
};

export default nextConfig;
