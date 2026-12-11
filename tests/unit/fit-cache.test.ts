import { describe, expect, it } from "vitest";

import { createFitCache, isFontSetReady, type FitResult } from "@/lib/menu/fit-cache";

const entry = (fontSize: string): FitResult[] => [{ fontSize, over: false }];

describe("createFitCache", () => {
  it("returns what was stored under a key", () => {
    const cache = createFitCache(2);
    cache.set("a", entry("20px"));
    expect(cache.get("a")).toEqual(entry("20px"));
    expect(cache.get("missing")).toBeUndefined();
  });

  it("drops the oldest entry once the limit is reached", () => {
    const cache = createFitCache(2);
    cache.set("a", entry("1px"));
    cache.set("b", entry("2px"));
    cache.set("c", entry("3px"));
    expect(cache.get("a")).toBeUndefined();
    expect(cache.get("b")).toEqual(entry("2px"));
    expect(cache.get("c")).toEqual(entry("3px"));
  });

  it("overwriting an existing key does not evict another entry", () => {
    const cache = createFitCache(2);
    cache.set("a", entry("1px"));
    cache.set("b", entry("2px"));
    cache.set("a", entry("9px"));
    expect(cache.get("a")).toEqual(entry("9px"));
    expect(cache.get("b")).toEqual(entry("2px"));
  });
});

describe("isFontSetReady", () => {
  it("is false while a font is still downloading", () => {
    expect(isFontSetReady({ status: "loading" })).toBe(false);
  });

  it("is true once every font has loaded", () => {
    expect(isFontSetReady({ status: "loaded" })).toBe(true);
  });

  it("is true when the browser has no FontFaceSet", () => {
    expect(isFontSetReady(undefined)).toBe(true);
  });
});
