import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { requireTurnstile } from "@/lib/auth/turnstile.server";
import { DataError } from "@/lib/data/errors";

const originalEnv = { ...process.env };

function mockSiteverify(body: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })));
}

describe("requireTurnstile", () => {
  beforeEach(() => {
    process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY = "test-secret";
    process.env.NODE_ENV = "test";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  it("rejects a missing token without calling Cloudflare", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(requireTurnstile(undefined, "203.0.113.5")).rejects.toBeInstanceOf(DataError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a token Cloudflare says is invalid", async () => {
    mockSiteverify({ success: false });
    await expect(requireTurnstile("bad-token", "203.0.113.5")).rejects.toMatchObject({ status: 400 });
  });

  it("accepts a token Cloudflare verifies", async () => {
    mockSiteverify({ success: true });
    await expect(requireTurnstile("good-token", "203.0.113.5")).resolves.toBeUndefined();
  });

  it("fails closed when the verify request errors", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("network down");
    }));
    await expect(requireTurnstile("token", "203.0.113.5")).rejects.toMatchObject({ status: 503 });
  });

  it("returns a server error in production when the secret is missing", async () => {
    delete process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY;
    process.env.NODE_ENV = "production";
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(requireTurnstile("token", "203.0.113.5")).rejects.toMatchObject({ status: 500 });
  });

  it("skips the check outside production when the secret is not set", async () => {
    delete process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY;
    await expect(requireTurnstile(undefined, "local")).resolves.toBeUndefined();
  });
});
