import type { MenuItem, MenuZone } from "@/lib/menu/types";

export function itemCategory(item: Pick<MenuItem, "category">): string {
  return item.category || "Other";
}

export function listCategories(items: Array<Pick<MenuItem, "category">>): string[] {
  const categories = new Set<string>();
  for (const item of items) categories.add(itemCategory(item));
  return [...categories].sort();
}

/** `#1` means the first category currently in the menu. A missing slot renders nothing. */
export function resolveCategory(category: string | undefined, items: Array<Pick<MenuItem, "category">>): string | null {
  if (/^#\d+$/.test(category || "")) {
    const index = Number((category ?? "").slice(1)) - 1;
    return listCategories(items)[index] ?? null;
  }
  return category || "all";
}

function groupByCategory(items: MenuItem[]): Array<{ heading: string | null; items: MenuItem[] }> {
  return listCategories(items).map((category) => ({
    heading: category,
    items: items.filter((item) => itemCategory(item) === category),
  }));
}

export function resolveMenuZone(zone: MenuZone, items: MenuItem[]): {
  title: string;
  sections: Array<{ heading: string | null; items: MenuItem[] }>;
} {
  if (Array.isArray(zone.cat)) {
    // Several picked categories: keep one heading per category, like "All categories".
    const wanted = new Set(zone.cat);
    const visible = items.filter((item) => wanted.has(itemCategory(item)) && !(zone.hide && !item.available));
    return { title: zone.title, sections: groupByCategory(visible) };
  }
  const resolved = resolveCategory(zone.cat, items);
  const visible =
    resolved === null
      ? []
      : items.filter((item) => (resolved === "all" || itemCategory(item) === resolved) && !(zone.hide && !item.available));
  const title = zone.title || (resolved && resolved !== "all" ? resolved : "");
  if (resolved !== "all") {
    return { title, sections: [{ heading: null, items: visible }] };
  }
  return { title, sections: groupByCategory(visible) };
}
