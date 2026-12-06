import { describe, expect, it } from "vitest";

import { resolveMenuZone } from "@/lib/menu/categories";
import { parseZone } from "@/lib/menu/design";
import type { MenuItem, MenuZone } from "@/lib/menu/types";

const items = [
  { id: "1", name: "Biryani", category: "Mains", available: true },
  { id: "2", name: "Naan", category: "Sides", available: true },
  { id: "3", name: "Lassi", category: "Drinks", available: false },
] as unknown as MenuItem[];

function menuZone(overrides: Partial<MenuZone>): MenuZone {
  return { id: "z", t: "menu", r: [0, 0, 100, 100], theme: 0, title: "", cat: "all", cols: 1, prices: true, hide: false, ...overrides };
}

describe("resolveMenuZone with multiple categories", () => {
  it("shows only the picked categories, one heading each", () => {
    const result = resolveMenuZone(menuZone({ cat: ["Drinks", "Mains"] }), items);
    expect(result.sections.map((section) => section.heading)).toEqual(["Drinks", "Mains"]);
    expect(result.sections.flatMap((section) => section.items.map((item) => item.name))).toEqual(["Lassi", "Biryani"]);
  });

  it("keeps the single-category behaviour for a plain string", () => {
    const result = resolveMenuZone(menuZone({ cat: "Sides" }), items);
    expect(result.sections).toEqual([{ heading: null, items: [items[1]] }]);
  });

  it("hides sold-out items when hide is on", () => {
    const result = resolveMenuZone(menuZone({ cat: ["Drinks", "Sides"], hide: true }), items);
    expect(result.sections.flatMap((section) => section.items.map((item) => item.name))).toEqual(["Naan"]);
  });
});

describe("parseZone category", () => {
  const base = { t: "menu", r: [0, 0, 50, 50], cols: 1 };

  it("accepts an array of names and removes duplicates", () => {
    expect(parseZone({ ...base, cat: ["Mains", "Mains", "Drinks"] })).toMatchObject({ cat: ["Mains", "Drinks"] });
  });

  it("falls back to all for an empty or invalid array", () => {
    expect(parseZone({ ...base, cat: [] })).toMatchObject({ cat: "all" });
    expect(parseZone({ ...base, cat: [1, null] })).toMatchObject({ cat: "all" });
  });

  it("keeps old saved string values unchanged", () => {
    expect(parseZone({ ...base, cat: "Drinks" })).toMatchObject({ cat: "Drinks" });
    expect(parseZone({ ...base, cat: "#1" })).toMatchObject({ cat: "#1" });
  });
});
