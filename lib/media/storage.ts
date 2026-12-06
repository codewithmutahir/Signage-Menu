import { DataError } from "@/lib/data/errors";
import type { MediaAssetRecord, MediaStorageUsage } from "@/lib/menu/types";

/** Max size of a single upload before optimization. */
export const MEDIA_MAX_FILE_BYTES = 8 * 1024 * 1024;

/** Fixed media-library storage cap per organization. */
export const MEDIA_STORAGE_LIMIT_BYTES = 100 * 1024 * 1024;

/** Max images removable in one request. */
export const MEDIA_DELETE_MAX_BATCH = 100;

export function buildMediaStorageUsage(usedBytes: number): MediaStorageUsage {
  const used = Math.max(0, Math.floor(usedBytes));
  return {
    usedBytes: used,
    limitBytes: MEDIA_STORAGE_LIMIT_BYTES,
    remainingBytes: Math.max(0, MEDIA_STORAGE_LIMIT_BYTES - used),
  };
}

export function formatMediaMegabytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return Number.isInteger(mb) ? `${mb}` : mb.toFixed(1);
}

export function wouldExceedMediaQuota(usedBytes: number, additionalBytes: number): boolean {
  return usedBytes + additionalBytes > MEDIA_STORAGE_LIMIT_BYTES;
}

export function mediaQuotaError(usedBytes: number): DataError {
  const limitLabel = formatMediaMegabytes(MEDIA_STORAGE_LIMIT_BYTES);
  const usedLabel = formatMediaMegabytes(usedBytes);
  return new DataError(
    413,
    `Storage limit reached (${usedLabel} MB of ${limitLabel} MB used). Remove images before uploading more.`,
  );
}

export function parseMediaAsset(value: unknown): MediaAssetRecord | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.path !== "string") return null;
  const byteSize =
    typeof row.byte_size === "number" && Number.isFinite(row.byte_size)
      ? Math.max(0, Math.floor(row.byte_size))
      : typeof row.byte_size === "string" && /^\d+$/.test(row.byte_size)
        ? Number(row.byte_size)
        : 0;
  return {
    id: row.id,
    name: typeof row.name === "string" ? row.name : "Image",
    src: row.path,
    byteSize,
    createdAt: typeof row.created_at === "string" ? row.created_at : new Date().toISOString(),
  };
}

export function normalizeMediaDeleteIds(mediaIds: string[]): string[] {
  const uniqueIds = [...new Set(mediaIds.filter((id) => typeof id === "string" && id.length > 0))];
  if (uniqueIds.length === 0) throw new DataError(400, "Choose at least one image to remove.");
  if (uniqueIds.length > MEDIA_DELETE_MAX_BATCH) {
    throw new DataError(400, "You can remove up to 100 images at a time.");
  }
  return uniqueIds;
}

export function parseMediaDeleteQuery(url: URL): string[] {
  const single = url.searchParams.get("id");
  if (single) return [single];

  const raw = url.searchParams.get("ids") ?? "";
  return raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}
