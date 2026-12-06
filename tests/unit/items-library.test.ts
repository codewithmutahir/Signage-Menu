import { describe, expect, it } from "vitest";

import { matchesItemQuery, placeItem } from "@/components/items/use-items-library";
import type { MenuItem } from "@/lib/menu/types";

function item(id: string, name: string, category: string): MenuItem {
  return { id, name, category, price: 10, available: true };
}

const IDS = {
  a: "00000000-0000-4000-8000-00000000000a",
  b: "00000000-0000-4000-8000-00000000000b",
  c: "00000000-0000-4000-8000-00000000000c",
  d: "00000000-0000-4000-8000-00000000000d",
};

const names = (list: MenuItem[]) => list.map((row) => row.name);

describe("placeItem", () => {
  const base = [item(IDS.a, "Apple", "Desserts"), item(IDS.b, "Burger", "Mains"), item(IDS.c, "Tea", "Mains")];

  it("inserts a new row at its sorted position (category, then name)", () => {
    const result = placeItem(base, item(IDS.d, "Chicken", "Mains"), false);
    expect(names(result)).toEqual(["Apple", "Burger", "Chicken", "Tea"]);
  });

  it("puts a row in the last place when it sorts after everything", () => {
    const result = placeItem(base, item(IDS.d, "Zucchini", "Starters"), false);
    expect(names(result)).toEqual(["Apple", "Burger", "Tea", "Zucchini"]);
  });

  it("moves an existing row to its new sorted place instead of duplicating it", () => {
    const renamed = item(IDS.a, "Zebra Cake", "Desserts");
    const result = placeItem(base, renamed, false);
    expect(result).toHaveLength(base.length);
    expect(names(result)).toEqual(["Zebra Cake", "Burger", "Tea"]);
  });

  it("keeps the list sorted after an edit that changes the category", () => {
    const moved = item(IDS.b, "Burger", "Desserts");
    const result = placeItem(base, moved, false);
    expect(result.map((row) => row.id)).toEqual([IDS.a, IDS.b, IDS.c]);
    expect(names(result)).toEqual(["Apple", "Burger", "Tea"]);
  });

  it("does not mutate the input list", () => {
    const snapshot = [...base];
    placeItem(base, item(IDS.d, "Chicken", "Mains"), false);
    expect(base).toEqual(snapshot);
  });

  it("drops a row that sorts after the last loaded row when more pages exist", () => {
    const result = placeItem(base, item(IDS.d, "Zucchini", "Starters"), true);
    expect(result.find((row) => row.id === IDS.d)).toBeUndefined();
    expect(names(result)).toEqual(["Apple", "Burger", "Tea"]);
  });

  it("still places a row inside the loaded range when more pages exist", () => {
    const result = placeItem(base, item(IDS.d, "Chicken", "Mains"), true);
    expect(names(result)).toEqual(["Apple", "Burger", "Chicken", "Tea"]);
  });

  it("removes an existing row that now sorts after the loaded range when more pages exist", () => {
    const result = placeItem(base, item(IDS.a, "Zebra Cake", "Starters"), true);
    expect(result.find((row) => row.id === IDS.a)).toBeUndefined();
  });
});

describe("matchesItemQuery", () => {
  const dal = item(IDS.a, "Dal Tadka", "Mains");

  it("matches everything when the query is empty", () => {
    expect(matchesItemQuery(dal, "")).toBe(true);
  });

  it("matches on name, ignoring case", () => {
    expect(matchesItemQuery(dal, "tadka")).toBe(true);
    expect(matchesItemQuery(dal, "dal")).toBe(true);
  });

  it("matches on category, ignoring case", () => {
    expect(matchesItemQuery(dal, "mai")).toBe(true);
  });

  it("does not match text found in neither name nor category", () => {
    expect(matchesItemQuery(dal, "paneer")).toBe(false);
    expect(matchesItemQuery(dal, "dessert")).toBe(false);
  });

  it("stops matching after an edit renames the item away from the query", () => {
    const edited = item(IDS.a, "Paneer Tikka", "Mains");
    expect(matchesItemQuery(dal, "dal")).toBe(true);
    expect(matchesItemQuery(edited, "dal")).toBe(false);
  });
});
