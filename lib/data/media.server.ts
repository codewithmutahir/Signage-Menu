import "server-only";

import { randomUUID } from "node:crypto";

import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";

import { DataError, throwDatabaseError } from "@/lib/data/errors";
import { recordActivity } from "@/lib/data/activity.server";
import {
  encodeMediaCursor,
  escapeLikePattern,
  MEDIA_MAX_FILE_BYTES,
  MEDIA_STORAGE_LIMIT_BYTES,
  normalizeMediaDeleteIds,
  parseMediaAsset,
  type MediaPageQuery,
} from "@/lib/media/storage";
import { publicUrlForObject, removeOrgObjects, uploadOrgObject } from "@/lib/storage/objects.server";
import { mediaObjectPath } from "@/lib/storage/paths";
import {
  assertOrgStorageQuota,
  getOrgStorageUsage,
  trackOrgStorageObject,
  untrackOrgStorageObjects,
} from "@/lib/storage/quota.server";
import type { MediaAssetRecord, MediaDeletePayload, MediaPagePayload, MediaUploadPayload } from "@/lib/menu/types";

export { MEDIA_MAX_FILE_BYTES, MEDIA_STORAGE_LIMIT_BYTES };

function toAsset(supabase: SupabaseClient, row: unknown): MediaAssetRecord | null {
  const parsed = parseMediaAsset(row);
  if (!parsed) return null;
  const record = row as { path?: unknown };
  if (typeof record.path !== "string") return null;
  // Legacy local paths stay as-is; new rows store the storage object path.
  const src = record.path.startsWith("/") ? record.path : publicUrlForObject(supabase, record.path);
  return { ...parsed, src };
}

/** One keyset page, newest first. Fetches limit + 1 rows to know whether another page exists. */
export async function getMediaPage(
  supabase: SupabaseClient,
  organizationId: string,
  page: MediaPageQuery,
): Promise<MediaPagePayload> {
  let request = supabase
    .from("media_assets")
    .select("id, name, path, byte_size, created_at")
    .eq("org_id", organizationId);
  // Count uses the same search filter as the list, but no cursor and no page limit.
  let countRequest = supabase
    .from("media_assets")
    .select("id", { count: "exact", head: true })
    .eq("org_id", organizationId);
  if (page.query) {
    const pattern = `%${escapeLikePattern(page.query)}%`;
    request = request.ilike("name", pattern);
    countRequest = countRequest.ilike("name", pattern);
  }
  if (page.cursor) {
    // Raw timestamp text from the cursor (validated in decodeMediaCursor) keeps microseconds.
    const { createdAt, id } = page.cursor;
    request = request.or(`created_at.lt.${createdAt},and(created_at.eq.${createdAt},id.lt.${id})`);
  }
  const [pageResponse, countResponse] = await Promise.all([
    request.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(page.limit + 1),
    countRequest,
  ]);
  const { data, error } = pageResponse;
  throwDatabaseError(error, "Could not load the media library.");
  throwDatabaseError(countResponse.error, "Could not load the media library.");
  const total = countResponse.count ?? 0;

  const rows = Array.isArray(data) ? data : [];
  const hasMore = rows.length > page.limit;
  const pageRows = hasMore ? rows.slice(0, page.limit) : rows;
  const last = pageRows[pageRows.length - 1] as { id?: unknown; created_at?: unknown } | undefined;
  const nextCursor =
    hasMore && last && typeof last.id === "string" && typeof last.created_at === "string"
      ? encodeMediaCursor({ createdAt: last.created_at, id: last.id })
      : null;

  return {
    items: pageRows.flatMap((row) => {
      const parsed = toAsset(supabase, row);
      return parsed ? [parsed] : [];
    }),
    nextCursor,
    total,
    storage: await getOrgStorageUsage(supabase, organizationId),
  };
}

export async function uploadMedia(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  file: File,
): Promise<MediaUploadPayload> {
  if (!file || file.size <= 0) throw new DataError(400, "Choose an image to upload.");
  if (file.size > MEDIA_MAX_FILE_BYTES) throw new DataError(400, "Images must be 8 MB or smaller.");

  const buffer = Buffer.from(await file.arrayBuffer());
  let optimized: Buffer;
  try {
    optimized = await sharp(buffer)
      .rotate()
      .resize({ width: 1920, height: 1920, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
  } catch {
    throw new DataError(400, "That file could not be processed as an image.");
  }

  await assertOrgStorageQuota(supabase, organizationId, optimized.byteLength);

  const fileName = `${randomUUID()}.jpg`;
  const objectPath = mediaObjectPath(organizationId, fileName);
  await uploadOrgObject(supabase, objectPath, optimized, "image/jpeg");

  const displayName = (file.name || "Image").replace(/\.[^.]+$/, "").slice(0, 120) || "Image";
  const { data: inserted, error } = await supabase
    .from("media_assets")
    .insert({
      org_id: organizationId,
      name: displayName,
      path: objectPath,
      byte_size: optimized.byteLength,
    })
    .select("id, name, path, byte_size, created_at")
    .single();
  const asset = inserted ? toAsset(supabase, inserted) : null;
  if (error || !asset) {
    await removeOrgObjects(supabase, [objectPath]).catch(() => undefined);
    throwDatabaseError(error, "Could not save the media asset.");
    throw new DataError(400, "Could not save the media asset.");
  }

  try {
    await trackOrgStorageObject(supabase, organizationId, "media", objectPath, optimized.byteLength);
  } catch (trackError) {
    await supabase.from("media_assets").delete().eq("org_id", organizationId).eq("path", objectPath);
    await removeOrgObjects(supabase, [objectPath]).catch(() => undefined);
    throw trackError;
  }

  await recordActivity(supabase, organizationId, userId, `Uploaded media ${displayName}`);
  return {
    assets: [asset],
    storage: await getOrgStorageUsage(supabase, organizationId),
  };
}

export async function deleteMedia(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  mediaId: string,
): Promise<MediaDeletePayload> {
  return deleteMediaMany(supabase, organizationId, userId, [mediaId]);
}

export async function deleteMediaMany(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  mediaIds: string[],
): Promise<MediaDeletePayload> {
  const uniqueIds = normalizeMediaDeleteIds(mediaIds);

  const current = await supabase
    .from("media_assets")
    .select("id, path, name")
    .eq("org_id", organizationId)
    .in("id", uniqueIds);
  throwDatabaseError(current.error, "Could not delete media.");

  const rows = (Array.isArray(current.data) ? current.data : []).filter(
    (row): row is { id: string; path: string; name: string } =>
      Boolean(row) &&
      typeof row === "object" &&
      typeof (row as { id?: unknown }).id === "string" &&
      typeof (row as { path?: unknown }).path === "string",
  );
  if (rows.length === 0) throw new DataError(404, "Media not found.");

  const ids = rows.map((row) => row.id);
  const objectPaths = rows
    .map((row) => row.path)
    .filter((path) => path.startsWith(`${organizationId}/`));

  const { error } = await supabase.from("media_assets").delete().eq("org_id", organizationId).in("id", ids);
  throwDatabaseError(error, "Could not delete media.");

  await untrackOrgStorageObjects(supabase, organizationId, objectPaths);
  if (objectPaths.length > 0) {
    await removeOrgObjects(supabase, objectPaths).catch(() => undefined);
  }

  const label =
    rows.length === 1
      ? typeof rows[0]?.name === "string"
        ? rows[0].name
        : "media"
      : `${rows.length} images`;
  await recordActivity(supabase, organizationId, userId, `Removed media ${label}`);
  return {
    ids,
    storage: await getOrgStorageUsage(supabase, organizationId),
  };
}
