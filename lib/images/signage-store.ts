import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { isUuid } from "@/lib/api/validation";
import { DataError } from "@/lib/data/errors";
import { publicUrlForObject, removeOrgObjects, uploadOrgObject } from "@/lib/storage/objects.server";
import { signageObjectPath } from "@/lib/storage/paths";
import {
  assertOrgStorageQuota,
  trackOrgStorageObject,
  untrackOrgStorageObjects,
} from "@/lib/storage/quota.server";

function assertIds(screenId: string, slideId: string): void {
  if (!isUuid(screenId) || !isUuid(slideId)) throw new DataError(400, "That slide is not valid.");
}

export async function saveSignageSlide(
  supabase: SupabaseClient,
  organizationId: string,
  screenId: string,
  slideId: string,
  jpeg: Buffer,
): Promise<string> {
  assertIds(screenId, slideId);
  await assertOrgStorageQuota(supabase, organizationId, jpeg.byteLength);
  const objectPath = signageObjectPath(organizationId, screenId, slideId);
  await uploadOrgObject(supabase, objectPath, jpeg, "image/jpeg", { replace: true });
  try {
    await trackOrgStorageObject(supabase, organizationId, "signage", objectPath, jpeg.byteLength);
  } catch (error) {
    await removeOrgObjects(supabase, [objectPath]).catch(() => undefined);
    throw error;
  }
  return publicUrlForObject(supabase, objectPath);
}

export async function removeSignageSlide(
  supabase: SupabaseClient,
  organizationId: string,
  screenId: string,
  slideId: string,
): Promise<void> {
  assertIds(screenId, slideId);
  const objectPath = signageObjectPath(organizationId, screenId, slideId);
  await untrackOrgStorageObjects(supabase, organizationId, [objectPath]);
  await removeOrgObjects(supabase, [objectPath]).catch(() => undefined);
}
