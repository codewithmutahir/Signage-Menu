import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { isUuid } from "@/lib/api/validation";
import { DataError, throwDatabaseError } from "@/lib/data/errors";
import { DEFAULT_ITEM_IMAGE_STYLE, isItemImageStyle, normalizeItemImageStyle } from "@/lib/menu/item-image";
import type { ItemImage, ItemImageStyle } from "@/lib/menu/types";
import { publicUrlForObject, removeOrgObjects, uploadOrgObject } from "@/lib/storage/objects.server";
import { itemObjectPath } from "@/lib/storage/paths";
import {
  assertOrgStorageQuota,
  trackOrgStorageObject,
  untrackOrgStorageObjects,
} from "@/lib/storage/quota.server";

type ItemImageRow = {
  item_id: string;
  org_id: string;
  object_path: string;
  byte_size: number | string;
  revision: number | string;
  updated_at: string;
  radius: number;
  fit: string;
  border_width: number;
  border_color: string;
};

function toUpdatedAt(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : Date.now();
}

function rowToImage(supabase: SupabaseClient, row: ItemImageRow): ItemImage | null {
  const style = {
    radius: row.radius,
    fit: row.fit,
    borderWidth: row.border_width,
    borderColor: row.border_color,
  };
  if (!isItemImageStyle(style)) return null;
  return {
    ...normalizeItemImageStyle(style),
    src: publicUrlForObject(supabase, row.object_path),
    updatedAt: toUpdatedAt(row.updated_at),
  };
}

export async function readItemImage(
  supabase: SupabaseClient,
  itemId: string,
): Promise<ItemImage | null> {
  if (!isUuid(itemId)) return null;
  const { data, error } = await supabase.from("item_images").select("*").eq("item_id", itemId).maybeSingle();
  if (error || !data || typeof data !== "object") return null;
  return rowToImage(supabase, data as ItemImageRow);
}

export async function readItemImages(
  supabase: SupabaseClient,
  itemIds: string[],
): Promise<Map<string, ItemImage>> {
  const ids = [...new Set(itemIds.filter(isUuid))];
  const images = new Map<string, ItemImage>();
  if (ids.length === 0) return images;
  const { data, error } = await supabase.from("item_images").select("*").in("item_id", ids);
  if (error || !Array.isArray(data)) return images;
  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const record = row as ItemImageRow;
    const image = rowToImage(supabase, record);
    if (image) images.set(record.item_id, image);
  }
  return images;
}

export async function saveItemImageFile(
  supabase: SupabaseClient,
  organizationId: string,
  itemId: string,
  webp: Buffer,
  style?: ItemImageStyle,
): Promise<ItemImage> {
  if (!isUuid(itemId)) throw new DataError(400, "That record id is not valid.");
  await assertOrgStorageQuota(supabase, organizationId, webp.byteLength);

  const current = await supabase.from("item_images").select("*").eq("item_id", itemId).eq("org_id", organizationId).maybeSingle();
  throwDatabaseError(current.error, "Could not save the item photo.");
  const existing = current.data && typeof current.data === "object" ? (current.data as ItemImageRow) : null;
  const nextStyle = normalizeItemImageStyle(style ?? (existing ? {
    radius: existing.radius,
    fit: existing.fit as ItemImageStyle["fit"],
    borderWidth: existing.border_width,
    borderColor: existing.border_color,
  } : DEFAULT_ITEM_IMAGE_STYLE));

  let revision = Date.now();
  const currentRevision = existing ? Number(existing.revision) : 0;
  if (Number.isFinite(currentRevision) && revision <= currentRevision) revision = currentRevision + 1;

  const objectPath = itemObjectPath(organizationId, itemId, revision);
  await uploadOrgObject(supabase, objectPath, webp, "image/webp", { replace: true });

  const payload = {
    item_id: itemId,
    org_id: organizationId,
    object_path: objectPath,
    byte_size: webp.byteLength,
    revision,
    updated_at: new Date().toISOString(),
    radius: nextStyle.radius,
    fit: nextStyle.fit,
    border_width: nextStyle.borderWidth,
    border_color: nextStyle.borderColor,
  };
  const { data, error } = await supabase.from("item_images").upsert(payload, { onConflict: "item_id" }).select("*").maybeSingle();
  if (error) {
    await removeOrgObjects(supabase, [objectPath]).catch(() => undefined);
    throwDatabaseError(error, "Could not save the item photo.");
  }

  const previousPath = existing?.object_path;
  if (previousPath && previousPath !== objectPath) {
    await untrackOrgStorageObjects(supabase, organizationId, [previousPath]);
    await removeOrgObjects(supabase, [previousPath]).catch(() => undefined);
  }
  await trackOrgStorageObject(supabase, organizationId, "item", objectPath, webp.byteLength);

  const image = data && typeof data === "object" ? rowToImage(supabase, data as ItemImageRow) : null;
  if (!image) throw new DataError(502, "Could not save the item photo.");
  return image;
}

export async function saveItemImageStyle(
  supabase: SupabaseClient,
  organizationId: string,
  itemId: string,
  style: ItemImageStyle,
): Promise<ItemImage> {
  if (!isUuid(itemId)) throw new DataError(400, "That record id is not valid.");
  const normalized = normalizeItemImageStyle(style);
  const { data, error } = await supabase
    .from("item_images")
    .update({
      radius: normalized.radius,
      fit: normalized.fit,
      border_width: normalized.borderWidth,
      border_color: normalized.borderColor,
      updated_at: new Date().toISOString(),
    })
    .eq("item_id", itemId)
    .eq("org_id", organizationId)
    .select("*");
  throwDatabaseError(error, "Could not update the item photo.");
  if (!Array.isArray(data) || data.length === 0) throw new DataError(404, "Add a photo before changing its style.");
  const image = rowToImage(supabase, data[0] as ItemImageRow);
  if (!image) throw new DataError(404, "Add a photo before changing its style.");
  return image;
}

export async function removeItemImageFile(
  supabase: SupabaseClient,
  organizationId: string,
  itemId: string,
): Promise<boolean> {
  if (!isUuid(itemId)) return false;
  const current = await supabase
    .from("item_images")
    .select("object_path")
    .eq("item_id", itemId)
    .eq("org_id", organizationId)
    .maybeSingle();
  throwDatabaseError(current.error, "Could not remove the item photo.");
  if (!current.data || typeof current.data !== "object") return false;
  const objectPath = (current.data as { object_path?: unknown }).object_path;
  const { error } = await supabase.from("item_images").delete().eq("item_id", itemId).eq("org_id", organizationId);
  throwDatabaseError(error, "Could not remove the item photo.");
  if (typeof objectPath === "string" && objectPath.startsWith(`${organizationId}/`)) {
    await cleanupItemImageObject(supabase, organizationId, objectPath);
  }
  return true;
}

export async function cleanupItemImageObject(
  supabase: SupabaseClient,
  organizationId: string,
  objectPath: string,
): Promise<void> {
  if (!objectPath.startsWith(`${organizationId}/`)) return;
  await untrackOrgStorageObjects(supabase, organizationId, [objectPath]);
  await removeOrgObjects(supabase, [objectPath]).catch(() => undefined);
}

export async function readItemImageObjectPath(
  supabase: SupabaseClient,
  organizationId: string,
  itemId: string,
): Promise<string | null> {
  if (!isUuid(itemId)) return null;
  const { data, error } = await supabase
    .from("item_images")
    .select("object_path")
    .eq("item_id", itemId)
    .eq("org_id", organizationId)
    .maybeSingle();
  throwDatabaseError(error, "Could not read the item photo.");
  if (!data || typeof data !== "object") return null;
  const objectPath = (data as { object_path?: unknown }).object_path;
  return typeof objectPath === "string" ? objectPath : null;
}
