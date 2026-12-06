import sharp from "sharp";

import { DataError } from "@/lib/data/errors";
import { ITEM_IMAGE_EDGE, MAX_ITEM_IMAGE_BYTES } from "@/lib/menu/item-image";

const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp", "gif"]);

/** Resize a product photo to a small WebP that still stays sharp on a 1920px board. */
export async function optimizeItemImage(input: Buffer): Promise<Buffer> {
  if (input.length === 0 || input.length > MAX_ITEM_IMAGE_BYTES) {
    throw new DataError(400, "Use an image up to 8 MB.");
  }
  try {
    const metadata = await sharp(input, {
      failOn: "error",
      limitInputPixels: 16_000_000,
      pages: 1,
      animated: false,
    }).metadata();
    if (!metadata.format || !ACCEPTED_FORMATS.has(metadata.format)) {
      throw new DataError(400, "Use a JPEG, PNG, WebP, or GIF image.");
    }
    return await sharp(input, {
      failOn: "error",
      limitInputPixels: 16_000_000,
      pages: 1,
      animated: false,
    })
      .rotate()
      .resize(ITEM_IMAGE_EDGE, ITEM_IMAGE_EDGE, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 70, effort: 4 })
      .toBuffer();
  } catch (error) {
    if (error instanceof DataError) throw error;
    throw new DataError(400, "That image could not be read.");
  }
}
