import { describe, expect, it } from "vitest";

import { DataError } from "@/lib/data/errors";
import {
  decodeMediaCursor,
  encodeMediaCursor,
  escapeLikePattern,
  parseMediaPageQuery,
} from "@/lib/media/storage";

const ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

describe("media cursor", () => {
  it("round-trips the raw Postgres timestamp text, microseconds included", () => {
    const cursor = { createdAt: "2026-12-06T10:00:00.123456+00:00", id: ID };
    expect(decodeMediaCursor(encodeMediaCursor(cursor))).toEqual(cursor);
  });

  it("accepts the short Postgres offset form", () => {
    const cursor = { createdAt: "2026-12-06 10:00:00+00", id: ID };
    expect(decodeMediaCursor(encodeMediaCursor(cursor))).toEqual(cursor);
  });

  it("rejects a cursor whose id is not a UUID", () => {
    const raw = encodeMediaCursor({ createdAt: "2026-12-06T10:00:00Z", id: "not-a-uuid" });
    expect(() => decodeMediaCursor(raw)).toThrow(DataError);
  });

  it("rejects a timestamp that is not a real date", () => {
    const raw = encodeMediaCursor({ createdAt: "2026-13-45T10:00:00Z", id: ID });
    expect(() => decodeMediaCursor(raw)).toThrow();
  });

  it("rejects filter-injection text in the timestamp slot", () => {
    const raw = encodeMediaCursor({ createdAt: `2026-12-06T10:00:00Z,id.eq.${ID}`, id: ID });
    expect(() => decodeMediaCursor(raw)).toThrow();
  });

  it("rejects input that is not base64url or has no separator", () => {
    expect(() => decodeMediaCursor("abc$def")).toThrow();
    expect(() => decodeMediaCursor(Buffer.from("no-separator", "utf8").toString("base64url"))).toThrow();
  });
});

describe("parseMediaPageQuery", () => {
  it("uses default limit 30 and no query or cursor", () => {
    expect(parseMediaPageQuery(new URL("https://x.test/api/media"))).toEqual({
      limit: 30,
      query: "",
      cursor: null,
    });
  });

  it("caps the limit at 100", () => {
    expect(parseMediaPageQuery(new URL("https://x.test/api/media?limit=500")).limit).toBe(100);
  });

  it("rejects zero, negative, and non-numeric limits", () => {
    for (const value of ["0", "-5", "abc", "1.5"]) {
      expect(() => parseMediaPageQuery(new URL(`https://x.test/api/media?limit=${value}`))).toThrow();
    }
  });

  it("rejects search text longer than 100 characters", () => {
    const q = "a".repeat(101);
    expect(() => parseMediaPageQuery(new URL(`https://x.test/api/media?q=${q}`))).toThrow();
  });
});

describe("escapeLikePattern", () => {
  it("escapes %, _ and backslash so they match literally", () => {
    expect(escapeLikePattern("50%_off\\")).toBe("50\\%\\_off\\\\");
  });
});
