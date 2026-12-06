import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { DataError, storageFailure } from "@/lib/data/errors";
import { STORAGE_BUCKET } from "@/lib/storage/paths";

export function publicUrlForObject(supabase: SupabaseClient, objectPath: string): string {
  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(objectPath);
  return data.publicUrl;
}

export async function uploadOrgObject(
  supabase: SupabaseClient,
  objectPath: string,
  body: Buffer,
  contentType: string,
  options?: { replace?: boolean },
): Promise<void> {
  const replace = options?.replace === true;
  const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(objectPath, body, {
    contentType,
    upsert: replace,
    cacheControl: "31536000",
  });
  if (!error) return;

  // New media/item keys should not need upsert. If the object exists, replace explicitly.
  if (!replace && /already exists|duplicate|resource already/i.test(error.message ?? "")) {
    const retry = await supabase.storage.from(STORAGE_BUCKET).upload(objectPath, body, {
      contentType,
      upsert: true,
      cacheControl: "31536000",
    });
    if (!retry.error) return;
    throw storageFailure(retry.error, "Could not upload the image.");
  }

  throw storageFailure(error, "Could not upload the image.");
}

export async function removeOrgObjects(supabase: SupabaseClient, objectPaths: string[]): Promise<void> {
  const unique = [...new Set(objectPaths.filter(Boolean))];
  if (unique.length === 0) return;
  const { error } = await supabase.storage.from(STORAGE_BUCKET).remove(unique);
  if (error) throw storageFailure(error, "Could not remove the image.");
}
