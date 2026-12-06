import type { SignageSlide, SlideFit, SlidesZone, Zone, ZoneRect } from "@/lib/menu/types";

export const MAX_SIGNAGE_SLIDES = 12;
export const MIN_SLIDE_SECONDS = 3;
export const MAX_SLIDE_SECONDS = 60;
export const DEFAULT_SLIDE_SECONDS = 8;
export const SIGNAGE_IMAGE_EDGE = 1920;

const LOCAL_SLIDE_SRC = /^\/signage-slides\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.jpg$/i;
const STORAGE_SLIDE_SRC = /(?:^|\/)(?:signage\/)([0-9a-f-]{36})\/([0-9a-f-]{36})\.jpg(?:\?.*)?$/i;

export function parseSlideSrc(src: string): { screenId: string; slideId: string } | null {
  const local = LOCAL_SLIDE_SRC.exec(src);
  if (local) return { screenId: local[1]!.toLowerCase(), slideId: local[2]!.toLowerCase() };
  const stored = STORAGE_SLIDE_SRC.exec(src);
  if (stored) return { screenId: stored[1]!.toLowerCase(), slideId: stored[2]!.toLowerCase() };
  return null;
}

export function signageSlideSrc(screenId: string, slideId: string): string {
  return `/signage-slides/${screenId}/${slideId}.jpg`;
}

function slideSeconds(value: unknown): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number.parseInt(value, 10) : Number.NaN;
  if (!Number.isInteger(parsed)) return DEFAULT_SLIDE_SECONDS;
  return Math.min(MAX_SLIDE_SECONDS, Math.max(MIN_SLIDE_SECONDS, parsed));
}

function slideFit(value: unknown): SlideFit {
  return value === "contain" ? "contain" : "cover";
}

function parseSlide(value: unknown): SignageSlide | null {
  if (!value || typeof value !== "object") return null;
  const slide = value as Partial<SignageSlide>;
  if (typeof slide.src !== "string") return null;
  const parsed = parseSlideSrc(slide.src);
  if (!parsed) return null;
  if (slide.id !== parsed.slideId) return null;
  return { id: parsed.slideId, src: slide.src };
}

export function parseSlides(value: unknown): SignageSlide[] {
  if (!Array.isArray(value)) return [];
  const slides: SignageSlide[] = [];
  for (const entry of value) {
    if (slides.length >= MAX_SIGNAGE_SLIDES) break;
    const slide = parseSlide(entry);
    if (slide) slides.push(slide);
  }
  return slides;
}

export function parseSlidesZone(
  zone: Record<string, unknown>,
  id: string,
  rect: ZoneRect,
  theme: number,
  font = "default",
): SlidesZone {
  return {
    id,
    t: "slides",
    r: rect,
    theme,
    font,
    duration: slideSeconds(zone.duration),
    fit: slideFit(zone.fit),
    slides: parseSlides(zone.slides),
  };
}

export function slideSources(zones: readonly Zone[]): Set<string> {
  const sources = new Set<string>();
  for (const zone of zones) {
    if (zone.t !== "slides") continue;
    for (const slide of zone.slides) sources.add(slide.src);
  }
  return sources;
}
