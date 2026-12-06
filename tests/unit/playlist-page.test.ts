import { describe, expect, it } from "vitest";

import { DataError } from "@/lib/data/errors";
import { decodePlaylistCursor, encodePlaylistCursor, parsePlaylistPageQuery } from "@/lib/menu/playlist-page";

const ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

function rawCursor(value: unknown): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

describe("playlist cursor", () => {
  it("round-trips name and id", () => {
    const cursor = { name: "Lunch, weekdays", id: ID };
    expect(decodePlaylistCursor(encodePlaylistCursor(cursor))).toEqual(cursor);
  });

  it("rejects a cursor whose id is not a UUID", () => {
    expect(() => decodePlaylistCursor(rawCursor(["Lunch", "not-a-uuid"]))).toThrow(DataError);
  });

  it("rejects objects and wrong field counts", () => {
    expect(() => decodePlaylistCursor(rawCursor({ name: "a", id: ID }))).toThrow(DataError);
    expect(() => decodePlaylistCursor(rawCursor(["a"]))).toThrow(DataError);
    expect(() => decodePlaylistCursor(rawCursor(["a", ID, "extra"]))).toThrow(DataError);
  });

  it("rejects non-string name and empty name", () => {
    expect(() => decodePlaylistCursor(rawCursor([5, ID]))).toThrow(DataError);
    expect(() => decodePlaylistCursor(rawCursor(["", ID]))).toThrow(DataError);
  });

  it("rejects names longer than 120 characters", () => {
    expect(() => decodePlaylistCursor(rawCursor(["x".repeat(121), ID]))).toThrow(DataError);
  });

  it("rejects filter-injection text in the id slot and non-base64url input", () => {
    expect(() => decodePlaylistCursor(rawCursor(["a", `x),id.eq.${ID}`]))).toThrow(DataError);
    expect(() => decodePlaylistCursor("abc$def")).toThrow(DataError);
    expect(() => decodePlaylistCursor("x".repeat(401))).toThrow(DataError);
  });
});

describe("parsePlaylistPageQuery", () => {
  it("uses default limit 30 and no query or cursor", () => {
    expect(parsePlaylistPageQuery(new URL("https://x.test/api/playlists/page"))).toEqual({
      limit: 30,
      query: "",
      cursor: null,
    });
  });

  it("caps the limit at 100", () => {
    expect(parsePlaylistPageQuery(new URL("https://x.test/api/playlists/page?limit=500")).limit).toBe(100);
  });

  it("rejects zero, negative, and non-numeric limits", () => {
    for (const value of ["0", "-5", "abc", "1.5"]) {
      expect(() => parsePlaylistPageQuery(new URL(`https://x.test/api/playlists/page?limit=${value}`))).toThrow(DataError);
    }
  });

  it("trims search text and rejects text longer than 80 characters", () => {
    expect(parsePlaylistPageQuery(new URL("https://x.test/api/playlists/page?q=%20lunch%20")).query).toBe("lunch");
    const q = "a".repeat(81);
    expect(() => parsePlaylistPageQuery(new URL(`https://x.test/api/playlists/page?q=${q}`))).toThrow(DataError);
  });

  it("decodes a valid cursor from the query string", () => {
    const cursor = { name: "Dinner", id: ID };
    const url = new URL(`https://x.test/api/playlists/page?cursor=${encodePlaylistCursor(cursor)}`);
    expect(parsePlaylistPageQuery(url).cursor).toEqual(cursor);
  });
});
