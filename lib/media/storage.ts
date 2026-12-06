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

export const MEDIA_PAGE_DEFAULT_LIMIT = 30;
export const MEDIA_PAGE_MAX_LIMIT = 100;
export const MEDIA_SEARCH_MAX_LENGTH = 100;

export type MediaPageQuery = {
  limit: number;
  query: string;
  cursor: MediaCursor | null;
};

export type MediaCursor = {
  /** Raw Postgres timestamp text, kept as-is so microseconds are not lost. */
  createdAt: string;
  id: string;
};

// Postgres timestamptz text, e.g. 2026-12-06T10:00:00.123456+00:00 or ...Z.
// Strict on purpose: the value is placed into a PostgREST .or() filter.
const ISO_TIMESTAMP_PATTERN =
  /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}(?::?\d{2})?)$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeMediaCursor(cursor: MediaCursor): string {
  return Buffer.from(`${cursor.createdAt}|${cursor.id}`, "utf8").toString("base64url");
}

export function decodeMediaCursor(raw: string): MediaCursor {
  const invalid = () => new DataError(400, "That page link is no longer valid. Reload the library.");
  if (!/^[A-Za-z0-9_-]{1,400}$/.test(raw)) throw invalid();
  const text = Buffer.from(raw, "base64url").toString("utf8");
  const separator = text.lastIndexOf("|");
  if (separator <= 0) throw invalid();
  const createdAt = text.slice(0, separator);
  const id = text.slice(separator + 1);
  if (!isValidTimestampText(createdAt)) throw invalid();
  if (!UUID_PATTERN.test(id)) throw invalid();
  return { createdAt, id };
}

/** Pattern check plus a real date parse. Date.parse cannot read micros or "+00" directly, so normalize a copy. */
function isValidTimestampText(value: string): boolean {
  const match = ISO_TIMESTAMP_PATTERN.exec(value);
  if (!match) return false;
  const [, date = "", time = "", fraction = "", zoneRaw = ""] = match;
  const zone =
    zoneRaw === "Z" ? "Z" : zoneRaw.includes(":") ? zoneRaw : zoneRaw.length === 3 ? `${zoneRaw}:00` : `${zoneRaw.slice(0, 3)}:${zoneRaw.slice(3)}`;
  const millis = fraction.slice(0, 3).padEnd(3, "0");
  return !Number.isNaN(Date.parse(`${date}T${time}.${millis}${zone}`));
}

export function parseMediaPageQuery(url: URL): MediaPageQuery {
  const rawLimit = url.searchParams.get("limit");
  let limit = MEDIA_PAGE_DEFAULT_LIMIT;
  if (rawLimit !== null && rawLimit !== "") {
    if (!/^\d{1,4}$/.test(rawLimit) || Number(rawLimit) < 1) {
      throw new DataError(400, "Choose a valid number of images to show.");
    }
    limit = Math.min(Number(rawLimit), MEDIA_PAGE_MAX_LIMIT);
  }

  const query = (url.searchParams.get("q") ?? "").trim();
  if (query.length > MEDIA_SEARCH_MAX_LENGTH) {
    throw new DataError(400, "Search text is too long.");
  }

  const rawCursor = url.searchParams.get("cursor");
  return {
    limit,
    query,
    cursor: rawCursor ? decodeMediaCursor(rawCursor) : null,
  };
}

/** Escape LIKE wildcards so user text is matched literally. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}
