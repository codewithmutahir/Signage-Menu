import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { throwDatabaseError } from "@/lib/data/errors";
import {
  MEDIA_STORAGE_LIMIT_BYTES,
  buildMediaStorageUsage,
  mediaQuotaError,
  wouldExceedMediaQuota,
} from "@/lib/media/storage";
import type { MediaStorageUsage } from "@/lib/menu/types";

export type StorageObjectKind = "media" | "item" | "signage";

function parseByteSize(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, Math.floor(value));
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  return 0;
}

export async function measureOrgStorageUsage(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<number> {
  const { data, error } = await supabase
    .from("org_storage_objects")
    .select("byte_size")
    .eq("org_id", organizationId);
  if (error) throwDatabaseError(error, "Could not read storage usage.");
  let total = 0;
  for (const row of Array.isArray(data) ? data : []) {
    if (!row || typeof row !== "object") continue;
    total += parseByteSize((row as { byte_size?: unknown }).byte_size);
  }
  return total;
}

export async function getOrgStorageUsage(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<MediaStorageUsage> {
  return buildMediaStorageUsage(await measureOrgStorageUsage(supabase, organizationId));
}

export async function assertOrgStorageQuota(
  supabase: SupabaseClient,
  organizationId: string,
  additionalBytes: number,
): Promise<void> {
  const usedBytes = await measureOrgStorageUsage(supabase, organizationId);
  if (!wouldExceedMediaQuota(usedBytes, additionalBytes)) return;
  throw mediaQuotaError(usedBytes);
}

export async function trackOrgStorageObject(
  supabase: SupabaseClient,
  organizationId: string,
  kind: StorageObjectKind,
  objectPath: string,
  byteSize: number,
): Promise<void> {
  const { error } = await supabase.from("org_storage_objects").upsert(
    {
      org_id: organizationId,
      kind,
      object_path: objectPath,
      byte_size: Math.max(0, Math.floor(byteSize)),
    },
    { onConflict: "org_id,object_path" },
  );
  throwDatabaseError(error, "Could not track storage usage.");
}

export async function untrackOrgStorageObjects(
  supabase: SupabaseClient,
  organizationId: string,
  objectPaths: string[],
): Promise<void> {
  const unique = [...new Set(objectPaths.filter(Boolean))];
  if (unique.length === 0) return;
  const { error } = await supabase
    .from("org_storage_objects")
    .delete()
    .eq("org_id", organizationId)
    .in("object_path", unique);
  throwDatabaseError(error, "Could not update storage usage.");
}

export { MEDIA_STORAGE_LIMIT_BYTES };
