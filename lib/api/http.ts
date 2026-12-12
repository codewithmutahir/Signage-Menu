import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

import { DataError } from "@/lib/data/errors";
import { getRateLimitAllowlist, getUpstashEnv } from "@/lib/env";

















export type PageQuery = {
  limit: number;
  offset: number;
};

export type PageInfo = PageQuery & {
  total: number;
};

export type PageResult<T> = {
  items: T[];
  page: PageInfo;
};

const JSON_BODY_LIMIT = 200_000;

export function apiOk<T>(data: T, status = 200, extraHeaders?: HeadersInit): Response {
  return Response.json(
    { data },
    { status, headers: { "cache-control": "no-store", ...headersToObject(extraHeaders) } },
  );
}

export function apiError(status: number, message: string, extraHeaders?: HeadersInit): Response {
  return Response.json(
    { error: { message } },
    { status, headers: { "cache-control": "no-store", ...headersToObject(extraHeaders) } },
  );
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > JSON_BODY_LIMIT) {
    throw new DataError(413, "Request body is too large.");
  }
  if (!text.trim()) return {};
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new DataError(415, "Content-Type must be application/json.");
  }
  try {
    const parsed: unknown = JSON.parse(text);
    if (!isRecord(parsed)) throw new DataError(400, "Request body must be a JSON object.");
    return parsed;
  } catch (error) {
    if (error instanceof DataError) throw error;
    throw new DataError(400, "Request body must be JSON.");
  }
}

export function assertAllowedKeys(body: Record<string, unknown>, allowed: readonly string[]): void {
  const allowedKeys = new Set(allowed);
  for (const key of Object.keys(body)) {
    if (!allowedKeys.has(key)) throw new DataError(400, "The request has an unsupported field.");
  }
}

export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  // Host is the request target. x-forwarded-host is client-settable and must not be used here.
  const host = request.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function clientAddress(request: Request): string {
  return clientAddressFrom((name) => request.headers.get(name));
}

export function clientAddressFrom(getHeader: (name: string) => string | null): string {
  // Vercel sets this at the edge and overwrites any client value, so it is trusted there.
  const vercelForwarded = getHeader("x-vercel-forwarded-for");
  if (vercelForwarded) {
    const first = vercelForwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 80);
  }
  const forwarded = getHeader("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 80);
  }
  return (getHeader("x-real-ip") ?? "local").slice(0, 80);
}

/**
 * Starts independent tasks together, then throws the first failure in the original order.
 * Promise.all would let a later, faster failure hide an earlier one.
 */
export async function awaitInOrder<const T extends readonly unknown[]>(
  tasks: { [K in keyof T]: Promise<T[K]> },
): Promise<{ -readonly [K in keyof T]: Awaited<T[K]> }> {
  const settled = await Promise.allSettled(tasks as readonly Promise<unknown>[]);
  const values: unknown[] = [];
  for (const result of settled) {
    if (result.status === "rejected") throw result.reason;
    values.push(result.value);
  }
  return values as { -readonly [K in keyof T]: Awaited<T[K]> };
}

export type RateBucket = { count: number; resetAt: number };

const buckets = new Map<string, RateBucket>();
const RATE_LIMIT_MAP_CEILING = 5000;

export function consumeRateLimit(
  store: Map<string, RateBucket>,
  key: string,
  limit: number,
  windowMs: number,
  now: number,
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  if (store.size > RATE_LIMIT_MAP_CEILING) {
    for (const [bucketKey, bucket] of store) {
      if (bucket.resetAt <= now) store.delete(bucketKey);
    }
    if (store.size > RATE_LIMIT_MAP_CEILING) {
      const oldest = [...store.entries()].sort((left, right) => left[1].resetAt - right[1].resetAt);
      for (const [bucketKey] of oldest.slice(0, store.size - 4000)) store.delete(bucketKey);
    }
  }
  const current = store.get(key);
  if (!current || current.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }
  if (current.count >= limit) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
  }
  current.count += 1;
  return { allowed: true };
}

// Shared across instances when Upstash is configured. Falls back to in-memory buckets otherwise.
let redisClient: Redis | null | undefined;
const upstashLimiters = new Map<string, Ratelimit>();

function getRedis(): Redis | null {
  if (redisClient !== undefined) return redisClient;
  const env = getUpstashEnv();
  if (!env) {
    if (process.env.NODE_ENV === "production") {
      console.error("Upstash is not configured; rate limits are per instance only.");
    }
    redisClient = null;
    return null;
  }
  redisClient = new Redis({ url: env.url, token: env.token });
  return redisClient;
}

function getUpstashLimiter(redis: Redis, limit: number, windowMs: number): Ratelimit {
  const id = `${limit}:${windowMs}`;
  const existing = upstashLimiters.get(id);
  if (existing) return existing;
  const seconds = Math.max(1, Math.ceil(windowMs / 1000));
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.fixedWindow(limit, `${seconds} s`),
    prefix: "menuloop:rl",
  });
  upstashLimiters.set(id, limiter);
  return limiter;
}

/**
 * Key format is "route:identifier" (e.g. "sign-in:1.2.3.4"). Only the route part is logged.
 * If Upstash errors, the request is allowed (fail-open) so players and staff are never blocked by Redis.
 */
export async function enforceRateLimit(key: string, limit: number, windowMs: number, now = Date.now()): Promise<void> {
  if (isAllowlistedKey(key)) return;
  const redis = getRedis();
  if (!redis) {
    const result = consumeRateLimit(buckets, key, limit, windowMs, now);
    if (!result.allowed) throw new RateLimitError(result.retryAfterSeconds);
    return;
  }
  try {
    const result = await getUpstashLimiter(redis, limit, windowMs).limit(key);
    if (!result.success) {
      throw new RateLimitError(Math.max(1, Math.ceil((result.reset - Date.now()) / 1000)));
    }
  } catch (error) {
    if (error instanceof RateLimitError) throw error;
    const route = key.split(":")[0] ?? "unknown";
    console.error(`Rate limit check failed open (${route}):`, error instanceof Error ? error.name : "unknown");
  }
}

/**
 * The IP is everything after the first colon, because IPv6 addresses contain colons too.
 * Allowlisted IPs skip the limit, so keep this list short and trusted.
 */
export function isAllowlistedKey(key: string, allowlist: Set<string> = getRateLimitAllowlist()): boolean {
  if (allowlist.size === 0) return false;
  const separator = key.indexOf(":");
  if (separator < 0) return false;
  return allowlist.has(key.slice(separator + 1));
}

export class RateLimitError extends Error {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super("Too many requests. Try again shortly.");
    this.name = "RateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export type RouteContext = {
  params: Promise<Record<string, string | string[] | undefined>>;
};

export function withRoute(
  handler: (request: Request, context: RouteContext) => Promise<Response>,
): (request: Request, context: RouteContext) => Promise<Response> {
  return async (request, context) => {
    try {
      if (!isSameOrigin(request)) {
        return apiError(403, "Cross-origin requests are not allowed.");
      }
      return await handler(request, context);
    } catch (error) {
      if (error instanceof DataError) return apiError(error.status, error.message);
      if (error instanceof RateLimitError) {
        return apiError(429, error.message, { "retry-after": String(error.retryAfterSeconds) });
      }
      console.error(error);
      return apiError(500, "Something went wrong.");
    }
  };
}

function headersToObject(headers: HeadersInit | undefined): Record<string, string> {
  if (!headers) return {};
  if (headers instanceof Headers) return Object.fromEntries(headers.entries());
  if (Array.isArray(headers)) return Object.fromEntries(headers);
  return headers;
}
