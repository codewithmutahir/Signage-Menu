import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { isAllowlistedKey } from "@/lib/api/http";

describe("rate limit IP allowlist", () => {
  const allowlist = new Set(["203.0.113.10", "2001:db8::1"]);

  it("skips the limit for an allowlisted IPv4 address", () => {
    expect(isAllowlistedKey("sign-in:203.0.113.10", allowlist)).toBe(true);
  });

  it("skips the limit for an allowlisted IPv6 address, which contains colons", () => {
    expect(isAllowlistedKey("pair:2001:db8::1", allowlist)).toBe(true);
  });

  it("does not skip addresses that are not on the list", () => {
    expect(isAllowlistedKey("sign-in:203.0.113.11", allowlist)).toBe(false);
  });

  it("does not match a partial IP", () => {
    expect(isAllowlistedKey("sign-in:203.0.113.1", allowlist)).toBe(false);
  });

  it("returns false when the allowlist is empty or the key has no route separator", () => {
    expect(isAllowlistedKey("sign-in:203.0.113.10", new Set())).toBe(false);
    expect(isAllowlistedKey("203.0.113.10", allowlist)).toBe(false);
  });
});
