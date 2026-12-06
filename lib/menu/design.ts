import { resolveFontId } from "@/lib/menu/fonts";
import { parseSlidesZone } from "@/lib/menu/signage";
import type { ClockZone, MenuZone, PromoZone, Zone, ZoneRect } from "@/lib/menu/types";

export type Theme = {
  name: string;
  background: string;
  foreground: string;
  accent: string;
};

export const THEMES: readonly Theme[] = [
  { name: "Chalkboard", background: "#16201D", foreground: "#F2EFE6", accent: "#E3A008" },
  { name: "Cream", background: "#F6F0E1", foreground: "#2A2418", accent: "#B93A25" },
  { name: "Saffron", background: "#E3A008", foreground: "#1A1405", accent: "#1A1405" },
  { name: "Tomato", background: "#B93A25", foreground: "#FFF4EE", accent: "#FFD27A" },
  { name: "Pine", background: "#1F4D3F", foreground: "#F2F7F4", accent: "#E3A008" },
];

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function parseColor(value: unknown): string | undefined {
  return typeof value === "string" && HEX_COLOR.test(value) ? value.toUpperCase() : undefined;
}

function relativeLuminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** Custom colours get text and accent picked for contrast, so staff only choose the background. */
export function zoneColors(zone: Zone): Theme {
  if (!zone.color) return themeAt(zone.theme);
  const isDark = relativeLuminance(zone.color) < 0.179;
  return {
    name: "Custom",
    background: zone.color,
    foreground: isDark ? "#F2EFE6" : "#2A2418",
    accent: isDark ? "#E3A008" : "#B93A25",
  };
}

export const BOARD_SIZE = {
  landscape: { width: 1920, height: 1080 },
  portrait: { width: 1080, height: 1920 },
} as const;

let nextPresetNumber = 0;

function presetId(): string {
  nextPresetNumber += 1;
  return `preset-${nextPresetNumber}`;
}

function menuZone(rect: ZoneRect, overrides?: Partial<Omit<MenuZone, "t" | "r">>): MenuZone {
  return { id: presetId(), t: "menu", r: rect, theme: 0, title: "", cat: "all", cols: 1, prices: true, hide: false, ...overrides };
}

function promoZone(rect: ZoneRect, overrides?: Partial<Omit<PromoZone, "t" | "r">>): PromoZone {
  return { id: presetId(), t: "promo", r: rect, theme: 2, h: "Today\u2019s special", s: "Ask at the counter", ...overrides };
}

function clockZone(rect: ZoneRect, overrides?: Partial<Omit<ClockZone, "t" | "r">>): ClockZone {
  return { id: presetId(), t: "clock", r: rect, theme: 0, ...overrides };
}

export const PRESETS: readonly { id: string; name: string; zones: Zone[] }[] = [
  { id: "classic", name: "Classic menu", zones: [menuZone([0, 0, 100, 100], { title: "Our menu", cols: 2 })] },
  {
    id: "special",
    name: "Menu with a daily special",
    zones: [menuZone([0, 0, 68, 100], { title: "Our menu" }), promoZone([68, 0, 32, 100])],
  },
  {
    id: "banner",
    name: "Banner and menu",
    zones: [
      promoZone([0, 0, 100, 22], { theme: 3, h: "Welcome", s: "Fresh and made to order" }),
      menuZone([0, 22, 100, 78], { cols: 2 }),
    ],
  },
  {
    id: "columns",
    name: "Three columns by category",
    zones: [
      menuZone([0, 0, 34, 100], { cat: "#1" }),
      menuZone([34, 0, 33, 100], { cat: "#2" }),
      menuZone([67, 0, 33, 100], { cat: "#3" }),
    ],
  },
  {
    id: "sidebar",
    name: "Menu, promo and clock",
    zones: [
      menuZone([0, 0, 68, 100], { title: "Our menu" }),
      promoZone([68, 0, 32, 62], { theme: 4 }),
      clockZone([68, 62, 32, 38]),
    ],
  },
];

export const SAMPLE_MENU: readonly { name: string; price: number; category: string }[] = [
  { name: "Chicken Biryani", price: 13.99, category: "Mains" },
  { name: "Butter Chicken", price: 14.49, category: "Mains" },
  { name: "Seekh Kebab Plate", price: 12.99, category: "Mains" },
  { name: "Lamb Karahi", price: 16.99, category: "Mains" },
  { name: "Palak Paneer", price: 12.49, category: "Mains" },
  { name: "Garlic Naan", price: 2.99, category: "Sides" },
  { name: "Samosa Chaat", price: 6.49, category: "Sides" },
  { name: "Raita", price: 2.49, category: "Sides" },
  { name: "Basmati Rice", price: 3.99, category: "Sides" },
  { name: "Mango Lassi", price: 4.49, category: "Drinks" },
  { name: "Masala Chai", price: 3.49, category: "Drinks" },
  { name: "Fresh Lime Soda", price: 3.99, category: "Drinks" },
];

export function cloneZones(zones: readonly Zone[]): Zone[] {
  return structuredClone(zones) as Zone[];
}

export function zonesForScreen(zones: readonly Zone[]): Zone[] {
  return zones.length > 0 ? cloneZones(zones) : cloneZones(PRESETS[0]?.zones ?? []);
}

export function changeZoneType(zone: Zone, type: Zone["t"]): Zone {
  const font = resolveFontId(zone.font);
  if (type === "menu") {
    return { id: zone.id, t: "menu", r: zone.r, theme: zone.theme, color: zone.color, font, title: "", cat: "all", cols: 1, prices: true, hide: false };
  }
  if (type === "promo") {
    return { id: zone.id, t: "promo", r: zone.r, theme: zone.theme, color: zone.color, font, h: "Headline", s: "Details go here" };
  }
  if (type === "slides") {
    return { id: zone.id, t: "slides", r: zone.r, theme: zone.theme, color: zone.color, font, duration: 8, fit: "cover", slides: [] };
  }
  return { id: zone.id, t: "clock", r: zone.r, theme: zone.theme, color: zone.color, font };
}

export function themeAt(index: number): Theme {
  return THEMES[index] ?? THEMES[0];
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function parseRect(value: unknown): ZoneRect | null {
  if (!Array.isArray(value) || value.length !== 4) return null;
  const numbers = value.map(finiteNumber);
  if (numbers.some((number) => number === null)) return null;
  return numbers as ZoneRect;
}

function asText(value: unknown, max = 500): string {
  if (typeof value !== "string") return "";
  return value.slice(0, max);
}

function parseCategory(value: unknown): string | string[] {
  if (Array.isArray(value)) {
    const names = [...new Set(value.map((name) => asText(name, 80).trim()).filter(Boolean))].slice(0, 50);
    return names.length > 0 ? names : "all";
  }
  return asText(value, 80) || "all";
}

function zoneId(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const id = value.trim();
  return id.length > 0 && id.length <= 80 ? id : fallback;
}

export function parseZone(value: unknown, fallbackId = "zone"): Zone | null {
  if (!value || typeof value !== "object") return null;
  const zone = value as Record<string, unknown>;
  const rect = parseRect(zone.r);
  if (!rect) return null;
  const theme = finiteNumber(zone.theme) ?? 0;
  const color = parseColor(zone.color);
  const font = resolveFontId(zone.font);
  const id = zoneId(zone.id, fallbackId);
  if (zone.t === "promo") {
    return { id, t: "promo", r: rect, theme, color, font, h: asText(zone.h), s: asText(zone.s) };
  }
  if (zone.t === "menu") {
    const cols = finiteNumber(zone.cols);
    return {
      id,
      t: "menu",
      r: rect,
      theme,
      color,
      font,
      title: asText(zone.title),
      cat: parseCategory(zone.cat),
      cols: cols !== null && Number.isInteger(cols) && cols >= 1 && cols <= 6 ? cols : 1,
      prices: Boolean(zone.prices),
      hide: Boolean(zone.hide),
    };
  }
  if (zone.t === "clock") return { id, t: "clock", r: rect, theme, color, font };
  if (zone.t === "slides") return { ...parseSlidesZone(zone, id, rect, theme, font), color };
  return null;
}

export function parseZoneList(value: unknown): Zone[] | null {
  if (!Array.isArray(value) || value.length > 24) return null;
  const zones: Zone[] = [];
  for (const entry of value) {
    const zone = parseZone(entry, `zone-${zones.length + 1}`);
    if (!zone) return null;
    zones.push(zone);
  }
  return zones;
}

export function readZoneList(value: unknown): Zone[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 24).flatMap((entry, entryIndex) => {
    const zone = parseZone(entry, `zone-${entryIndex + 1}`);
    return zone ? [zone] : [];
  });
}
