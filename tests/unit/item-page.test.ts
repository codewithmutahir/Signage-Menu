import { describe, expect, it } from "vitest";

import { DataError } from "@/lib/data/errors";
import { decodeItemCursor, encodeItemCursor, parseItemPageQuery } from "@/lib/menu/item-page";

const ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

describe("item cursor", () => {
  it("round-trips category, name and id", () => {
    const cursor = { category: "Mains", name: "Chicken, spicy", id: ID };
    expect(decodeItemCursor(encodeItemCursor(cursor))).toEqual(cursor);
  });

  it("keeps an empty category (sorts before named categories)", () => {
    const cursor = { category: "", name: "Water", id: ID };
    expect(decodeItemCursor(encodeItemCursor(cursor))).toEqual(cursor);
  });

  it("rejects a cursor whose id is not a UUID", () => {
    const raw = encodeItemCursor({ category: "Mains", name: "Tea", id: "not-a-uuid" });
    expect(() => decodeItemCursor(raw)).toThrow(DataError);
  });

  it("rejects non-array payloads and wrong field counts", () => {
    const asObject = Buffer.from(JSON.stringify({ category: "a", name: "b", id: ID }), "utf8").toString("base64url");
    const twoFields = Buffer.from(JSON.stringify(["a", ID]), "utf8").toString("base64url");
    expect(() => decodeItemCursor(asObject)).toThrow(DataError);
    expect(() => decodeItemCursor(twoFields)).toThrow(DataError);
  });

  it("rejects non-string category and non-string name", () => {
    const badCategory = Buffer.from(JSON.stringify([5, "Tea", ID]), "utf8").toString("base64url");
    const badName = Buffer.from(JSON.stringify(["Mains", null, ID]), "utf8").toString("base64url");
    expect(() => decodeItemCursor(badCategory)).toThrow(DataError);
    expect(() => decodeItemCursor(badName)).toThrow(DataError);
  });

  it("rejects over-long fields", () => {
    const longName = Buffer.from(JSON.stringify(["Mains", "x".repeat(121), ID]), "utf8").toString("base64url");
    expect(() => decodeItemCursor(longName)).toThrow(DataError);
  });

  it("rejects filter-injection text and non-base64url input", () => {
    // Name text is a bound RPC parameter, so only the id slot needs to be a strict UUID.
    const injected = Buffer.from(JSON.stringify(["a", "b", `x),id.eq.${ID}`]), "utf8").toString("base64url");
    expect(() => decodeItemCursor(injected)).toThrow(DataError);
    expect(() => decodeItemCursor("abc$def")).toThrow(DataError);
    expect(() => decodeItemCursor("x".repeat(601))).toThrow(DataError);
  });
});

describe("parseItemPageQuery", () => {
  it("uses default limit 50 and no query or cursor", () => {
    expect(parseItemPageQuery(new URL("https://x.test/api/items"))).toEqual({
      limit: 50,
      query: "",
      cursor: null,
    });
  });

  it("caps the limit at 100", () => {
    expect(parseItemPageQuery(new URL("https://x.test/api/items?limit=500")).limit).toBe(100);
  });

  it("rejects zero, negative, and non-numeric limits", () => {
    for (const value of ["0", "-5", "abc", "1.5"]) {
      expect(() => parseItemPageQuery(new URL(`https://x.test/api/items?limit=${value}`))).toThrow(DataError);
    }
  });

  it("trims search text and rejects text longer than 80 characters", () => {
    expect(parseItemPageQuery(new URL("https://x.test/api/items?q=%20tea%20")).query).toBe("tea");
    const q = "a".repeat(81);
    expect(() => parseItemPageQuery(new URL(`https://x.test/api/items?q=${q}`))).toThrow(DataError);
  });
});
