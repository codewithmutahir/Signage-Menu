import "server-only";

import { randomUUID } from "node:crypto";

import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";

import { DataError, throwDatabaseError } from "@/lib/data/errors";
import { recordActivity } from "@/lib/data/activity.server";
import {
  MEDIA_MAX_FILE_BYTES,
  MEDIA_STORAGE_LIMIT_BYTES,
  normalizeMediaDeleteIds,
  parseMediaAsset,
} from "@/lib/media/storage";
import { publicUrlForObject, removeOrgObjects, uploadOrgObject } from "@/lib/storage/objects.server";
import { mediaObjectPath } from "@/lib/storage/paths";
import {
  assertOrgStorageQuota,
  getOrgStorageUsage,
  trackOrgStorageObject,
  untrackOrgStorageObjects,
} from "@/lib/storage/quota.server";
import type { MediaAssetRecord, MediaLibraryPayload } from "@/lib/menu/types";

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

async function mediaLibraryPayload(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<MediaLibraryPayload> {
  const assets = await listMedia(supabase, organizationId);
  return {
    assets,
    storage: await getOrgStorageUsage(supabase, organizationId),
  };
}

export async function listMedia(supabase: SupabaseClient, organizationId: string): Promise<MediaAssetRecord[]> {
  const { data, error } = await supabase
    .from("media_assets")
    .select("id, name, path, byte_size, created_at")     
    .eq("org_id", organizationId)
    .order("created_at", { ascending: false });
  if (error) return [];
  return (Array.isArray(data) ? data : []).flatMap((row) => {
    const parsed = toAsset(supabase, row);
    return parsed ? [parsed] : [];
  });
}

export async function getMediaLibrary(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<MediaLibraryPayload> {
  return mediaLibraryPayload(supabase, organizationId);
}

export async function uploadMedia(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  file: File,
): Promise<MediaLibraryPayload> {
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
  const { error } = await supabase.from("media_assets").insert({
    org_id: organizationId,
    name: displayName,
    path: objectPath,
    byte_size: optimized.byteLength,
  });
  if (error) {
    await removeOrgObjects(supabase, [objectPath]).catch(() => undefined);
    throwDatabaseError(error, "Could not save the media asset.");
  }

  try {
    await trackOrgStorageObject(supabase, organizationId, "media", objectPath, optimized.byteLength);
  } catch (trackError) {
    await supabase.from("media_assets").delete().eq("org_id", organizationId).eq("path", objectPath);
    await removeOrgObjects(supabase, [objectPath]).catch(() => undefined);
    throw trackError;
  }

  await recordActivity(supabase, organizationId, userId, `Uploaded media ${displayName}`);
  return mediaLibraryPayload(supabase, organizationId);
}

export async function deleteMedia(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  mediaId: string,
): Promise<MediaLibraryPayload> {
  return deleteMediaMany(supabase, organizationId, userId, [mediaId]);
}

export async function deleteMediaMany(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  mediaIds: string[],
): Promise<MediaLibraryPayload> {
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
  return mediaLibraryPayload(supabase, organizationId);
}
