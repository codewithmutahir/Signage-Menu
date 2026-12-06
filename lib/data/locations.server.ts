import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { DataError, throwDatabaseError } from "@/lib/data/errors";
import { recordActivity } from "@/lib/data/activity.server";
import type { LocationRecord } from "@/lib/menu/types";

export async function listLocations(supabase: SupabaseClient, organizationId: string): Promise<LocationRecord[]> {
  const { data, error } = await supabase
    .from("locations")
    .select("id, name")
    .eq("org_id", organizationId)
    .order("name", { ascending: true });
  if (error) return [];
  return (Array.isArray(data) ? data : []).flatMap((row) => {
    if (!row || typeof row.id !== "string" || typeof row.name !== "string") return [];
    return [{ id: row.id, name: row.name }];
  });
}

export async function createLocation(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  name: string,
): Promise<LocationRecord[]> {
  const trimmed = name.trim().slice(0, 120);
  if (!trimmed) throw new DataError(400, "Location name is required.");
  const { error } = await supabase.from("locations").insert({ org_id: organizationId, name: trimmed });
  throwDatabaseError(error, "Could not create the location.");
  await recordActivity(supabase, organizationId, userId, `Added location ${trimmed}`);
  return listLocations(supabase, organizationId);
}

export async function renameLocation(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  locationId: string,
  name: string,
): Promise<LocationRecord[]> {
  const trimmed = name.trim().slice(0, 120);
  if (!trimmed) throw new DataError(400, "Location name is required.");

  const current = await supabase
    .from("locations")
    .select("id, name")
    .eq("id", locationId)
    .eq("org_id", organizationId)
    .maybeSingle();
  throwDatabaseError(current.error, "Could not rename the location.");
  if (!current.data || typeof current.data.name !== "string") throw new DataError(404, "Location not found.");

  const previousName = current.data.name;
  const { error } = await supabase.from("locations").update({ name: trimmed }).eq("id", locationId).eq("org_id", organizationId);
  throwDatabaseError(error, "Could not rename the location.");

  if (previousName !== trimmed) {
    await supabase.from("screens").update({ place: trimmed }).eq("org_id", organizationId).eq("place", previousName);
  }

  await recordActivity(supabase, organizationId, userId, `Renamed location to ${trimmed}`);
  return listLocations(supabase, organizationId);
}

export async function deleteLocation(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  locationId: string,
): Promise<LocationRecord[]> {
  const current = await supabase
    .from("locations")
    .select("id, name")
    .eq("id", locationId)
    .eq("org_id", organizationId)
    .maybeSingle();
  throwDatabaseError(current.error, "Could not delete the location.");
  if (!current.data || typeof current.data.name !== "string") throw new DataError(404, "Location not found.");

  const placeName = current.data.name;
  const { error } = await supabase.from("locations").delete().eq("id", locationId).eq("org_id", organizationId);
  throwDatabaseError(error, "Could not delete the location.");
  await supabase.from("screens").update({ place: "" }).eq("org_id", organizationId).eq("place", placeName);
  await recordActivity(supabase, organizationId, userId, `Removed location ${placeName}`);
  return listLocations(supabase, organizationId);
}
