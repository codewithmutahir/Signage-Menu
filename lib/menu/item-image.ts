import type { ItemImage, ItemImageFit, ItemImageStyle } from "@/lib/menu/types";

export const MAX_ITEM_IMAGE_BYTES = 8_000_000;
export const ITEM_IMAGE_EDGE = 480;

export const DEFAULT_ITEM_IMAGE_STYLE: ItemImageStyle = {
  radius: 18,
  fit: "cover",
  borderWidth: 0,
  borderColor: "#e3a008",
};

const FITS = new Set<ItemImageFit>(["cover", "contain"]);

export function isItemImageStyle(value: unknown): value is ItemImageStyle {
  if (!value || typeof value !== "object") return false;
  const style = value as Partial<ItemImageStyle>;
  return (
    typeof style.radius === "number" &&
    Number.isInteger(style.radius) &&
    style.radius >= 0 &&
    style.radius <= 50 &&
    typeof style.fit === "string" &&
    FITS.has(style.fit) &&
    typeof style.borderWidth === "number" &&
    Number.isInteger(style.borderWidth) &&
    style.borderWidth >= 0 &&
    style.borderWidth <= 8 &&
    typeof style.borderColor === "string" &&
    /^#[0-9a-f]{6}$/i.test(style.borderColor)
  );
}

export function normalizeItemImageStyle(style: ItemImageStyle): ItemImageStyle {
  return {
    radius: style.radius,
    fit: style.fit,
    borderWidth: style.borderWidth,
    borderColor: style.borderColor.toLowerCase(),
  };
}

export function parseItemImage(value: unknown): ItemImage | null {
  if (!value || typeof value !== "object") return null;
  const image = value as Partial<ItemImage>;
  const src = image.src;
  const updatedAt = image.updatedAt;
  if (typeof src !== "string") return null;
  const isLocal = src.startsWith("/item-images/");
  const isRemote = /^https?:\/\//i.test(src) && src.includes("/items/");
  if (!isLocal && !isRemote) return null;
  if (typeof updatedAt !== "number" || !Number.isFinite(updatedAt)) return null;
  if (!isItemImageStyle(image)) return null;
  return { ...normalizeItemImageStyle(image), src, updatedAt };
}

export function versionWithImages(
  version: string | number | null,
  items: ReadonlyArray<{ image?: ItemImage | null }>,
): string | number | null {
  const revision = items.reduce((latest, item) => Math.max(latest, item.image?.updatedAt ?? 0), 0);
  if (!revision) return version;
  return `${version ?? 0}:${revision}`;
}
