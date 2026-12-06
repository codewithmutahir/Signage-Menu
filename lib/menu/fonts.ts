export const DEFAULT_FONT_ID = "default";

export type BoardFont = {
  id: string;
  label: string;
  /** CSS custom property set by next/font; null keeps the global heading/body pair. */
  cssVar: string | null;
};

export const FONTS: readonly BoardFont[] = [
  { id: DEFAULT_FONT_ID, label: "MenuLoop (default)", cssVar: null },
  { id: "dm-sans", label: "DM Sans", cssVar: "--font-dm-sans" },
  { id: "space-grotesk", label: "Space Grotesk", cssVar: "--font-space-grotesk" },
  { id: "oswald", label: "Oswald", cssVar: "--font-oswald" },
  { id: "roboto-condensed", label: "Roboto Condensed", cssVar: "--font-roboto-condensed" },
  { id: "playfair", label: "Playfair Display", cssVar: "--font-playfair" },
  { id: "source-serif", label: "Source Serif", cssVar: "--font-source-serif" },
  { id: "bebas-neue", label: "Bebas Neue", cssVar: "--font-bebas-neue" },
  { id: "libre-franklin", label: "Libre Franklin", cssVar: "--font-libre-franklin" },
];

const FONT_IDS = new Set(FONTS.map((font) => font.id));

export function resolveFontId(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_FONT_ID;
  const id = value.trim();
  return FONT_IDS.has(id) ? id : DEFAULT_FONT_ID;
}

export function fontStacks(fontId: string | undefined): { heading: string; body: string } | null {
  const font = FONTS.find((entry) => entry.id === resolveFontId(fontId));
  if (!font?.cssVar) return null;
  const stack = `var(${font.cssVar}), system-ui, sans-serif`;
  return { heading: stack, body: stack };
}
