import "server-only";

import { DataError } from "@/lib/data/errors";

// Cloudflare Turnstile check for sign-in and sign-up. Tokens are single-use, so every attempt needs a fresh one.
const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TOKEN_MAX_LENGTH = 2048;
const VERIFY_TIMEOUT_MS = 8000;

export const TURNSTILE_FIELD = "cf-turnstile-response";

const CHALLENGE_MESSAGE = "Security check failed. Please try again.";

type SiteverifyResponse = { success?: boolean };

/**
 * Throws a DataError when the Turnstile token is missing or rejected.
 * With no secret set (local dev only) the check is skipped. In production a missing secret is a server error.
 */
export async function requireTurnstile(token: unknown, remoteIp: string): Promise<void> {
  const secret = process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      console.error("CLOUDFLARE_TURNSTILE_SECRET_KEY is not set.");
      throw new DataError(500, "Sign-in is not available right now.");
    }
    return;
  }
  if (typeof token !== "string" || !token || token.length > TOKEN_MAX_LENGTH) {
    throw new DataError(400, CHALLENGE_MESSAGE);
  }

  let result: SiteverifyResponse;
  try {
    const response = await fetch(SITEVERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        secret,
        response: token,
        ...(remoteIp && remoteIp !== "local" ? { remoteip: remoteIp } : {}),
      }),
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });
    result = (await response.json()) as SiteverifyResponse;
  } catch (error) {
    console.error("Turnstile verification request failed.", error);
    throw new DataError(503, "Security check is not available. Please try again.");
  }

  if (result.success !== true) throw new DataError(400, CHALLENGE_MESSAGE);
}
