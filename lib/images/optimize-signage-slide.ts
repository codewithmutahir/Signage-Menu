import sharp from "sharp";

import { DataError } from "@/lib/data/errors";
import { MAX_ITEM_IMAGE_BYTES } from "@/lib/menu/item-image";
import { SIGNAGE_IMAGE_EDGE } from "@/lib/menu/signage";

const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp", "gif"]);

/**
 * Fire TV Silk decodes baseline JPEG on every Stick generation.
 * One 1920px frame stays small enough for the Stick's memory.
 */
export async function optimizeSignageSlide(input: Buffer): Promise<Buffer> {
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
      .resize(SIGNAGE_IMAGE_EDGE, SIGNAGE_IMAGE_EDGE, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true, progressive: false, chromaSubsampling: "4:2:0" })
      .toBuffer();
  } catch (error) {
    if (error instanceof DataError) throw error;
    throw new DataError(400, "That image could not be read.");
  }
}
