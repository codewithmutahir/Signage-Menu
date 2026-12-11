"use client";

import { useMemo } from "react";

import { ScreensView } from "@/components/screens/screens-view";
import type { MenuItem, MenuZone, ScreenRecord } from "@/lib/menu/types";

// Many screens and several fonts reproduce the Screens page load: previews mount lazily and
// each non-preloaded font downloads on first use.
const SCREEN_COUNT = 300;
const ITEM_COUNT = 18;
const FONT_IDS = ["oswald", "dm-sans", "playfair", "bebas-neue"];

const ITEMS: MenuItem[] = Array.from({ length: ITEM_COUNT }, (_, index) => ({
  id: `item-${index}`,
  name: `Dish number ${index + 1} with a longer name`,
  price: 5 + index,
  category: index % 2 === 0 ? "Mains" : "Drinks",
  available: index % 7 !== 0,
  image: null,
}));

function menuZone(index: number): MenuZone {
  return {
    id: `z-${index}`,
    t: "menu",
    r: [2, 4, 96, 92],
    theme: index % 3,
    font: FONT_IDS[index % FONT_IDS.length],
    title: "Menu",
    cat: "all",
    cols: 1,
    prices: true,
    hide: false,
  };
}

const SCREENS: ScreenRecord[] = Array.from({ length: SCREEN_COUNT }, (_, index) => ({
  id: `screen-${index}`,
  name: `Screen ${index + 1}`,
  orientation: index % 4 === 0 ? "portrait" : "landscape",
  lastSeen: null,
  place: "Main",
  defaultPlaylistId: null,
  zones: [menuZone(index)],
}));

/**
 * Playwright harness for the Screens page preview fit (fonts + resize) without production auth.
 */
export default function ScreensHarnessPage() {
  const screens = useMemo(() => SCREENS, []);
  const items = useMemo(() => ITEMS, []);

  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_E2E_HARNESS !== "1") {
    return <p>Not found</p>;
  }

  return (
    <main style={{ padding: 24, maxWidth: 960, margin: "0 auto" }}>
      <ScreensView
        screens={screens}
        items={items}
        canEdit
        onAdd={async () => undefined}
        onRename={() => undefined}
        onDesign={() => undefined}
        onPair={async () => undefined}
        onUnpair={async () => undefined}
        onDelete={async () => undefined}
        onInvalid={() => undefined}
      />
    </main>
  );
}
