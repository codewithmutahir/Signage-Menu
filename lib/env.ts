import "server-only";

export type SupabaseEnv = {
  url: string;
  publishableKey: string;
};

export type UpstashEnv = {
  url: string;
  token: string;
};

// Optional. When unset, rate limits fall back to in-memory (single instance only).
export function getUpstashEnv(): UpstashEnv | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return { url, token };
}

// Optional. Comma-separated IPs that skip rate limits (e.g. office or monitoring servers).
export function getRateLimitAllowlist(): Set<string> {
  const raw = process.env.RATE_LIMIT_IP_ALLOWLIST ?? "";
  return new Set(
    raw
      .split(",")
      .map((ip) => ip.trim())
      .filter(Boolean),
  );
}

export function hasSupabaseEnv(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY);
}

export function getSupabaseEnv(): SupabaseEnv {
  const url = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY.");
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("invalid protocol");
    }
  } catch {
    throw new Error("SUPABASE_URL is not a valid URL.");
  }
  return { url, publishableKey };
}
