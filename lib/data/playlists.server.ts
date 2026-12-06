import "server-only";

import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import { DataError, throwDatabaseError } from "@/lib/data/errors";
import { recordActivity } from "@/lib/data/activity.server";
import { buildPlaylistItemInsertRows, parsePlaylistItemRow } from "@/lib/menu/playlist-items";
import type { PlaylistItemRecord, PlaylistRecord, PlaylistTransition } from "@/lib/menu/types";

export async function listPlaylists(supabase: SupabaseClient, organizationId: string): Promise<PlaylistRecord[]> {
  // Avoid nested embeds — a missing PostgREST relationship used to fail the whole
  // query, and the old code swallowed that into [] so creates looked successful but empty.
  const { data, error } = await supabase
    .from("playlists")
    .select("id, name")
    .eq("org_id", organizationId)
    .order("name", { ascending: true });
  throwDatabaseError(error, "Could not load playlists.");

  const playlists = (Array.isArray(data) ? data : []).flatMap((row) => {
    if (!row || typeof row !== "object" || typeof row.id !== "string" || typeof row.name !== "string") return [];
    return [{ id: row.id, name: row.name, items: [] as PlaylistItemRecord[] }];
  });
  if (playlists.length === 0) return [];

  const { data: itemRows, error: itemsError } = await supabase
    .from("playlist_items")
    .select("id, playlist_id, design_screen_id, screen_id, position, duration_sec, transition")
    .in(
      "playlist_id",
      playlists.map((playlist) => playlist.id),
    )
    .order("position", { ascending: true });
  throwDatabaseError(itemsError, "Could not load playlist items.");

  const itemsByPlaylist = new Map<string, PlaylistItemRecord[]>();
  for (const entry of Array.isArray(itemRows) ? itemRows : []) {
    const parsed = parsePlaylistItemRow(entry);
    if (!parsed) continue;
    const list = itemsByPlaylist.get(parsed.playlistId) ?? [];
    list.push({
      id: parsed.id,
      screenId: parsed.screenId,
      durationSec: parsed.durationSec,
      transition: parsed.transition,
    });
    itemsByPlaylist.set(parsed.playlistId, list);
  }

  return playlists.map((playlist) => ({
    ...playlist,
    items: itemsByPlaylist.get(playlist.id) ?? [],
  }));
}

export async function createPlaylist(supabase: SupabaseClient, organizationId: string, userId: string): Promise<PlaylistRecord[]> {
  const { error } = await supabase.from("playlists").insert({ org_id: organizationId, name: "New playlist" });
  throwDatabaseError(error, "Could not create a playlist.");
  await recordActivity(supabase, organizationId, userId, "Created a playlist");
  return listPlaylists(supabase, organizationId);
}

export async function deletePlaylist(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  playlistId: string,
): Promise<PlaylistRecord[]> {
  const { data, error } = await supabase.from("playlists").delete().eq("id", playlistId).eq("org_id", organizationId).select("id");
  throwDatabaseError(error, "Could not delete the playlist.");
  if (!Array.isArray(data) || data.length === 0) throw new DataError(404, "Playlist not found.");
  await recordActivity(supabase, organizationId, userId, "Deleted a playlist");
  return listPlaylists(supabase, organizationId);
}

export async function updatePlaylist(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  playlistId: string,
  patch: { name?: string; items?: Array<{ screenId: string; durationSec: number; transition: PlaylistTransition }> },
): Promise<PlaylistRecord[]> {
  const owned = await supabase.from("playlists").select("id").eq("id", playlistId).eq("org_id", organizationId).maybeSingle();
  throwDatabaseError(owned.error, "Could not update the playlist.");
  if (!owned.data) throw new DataError(404, "Playlist not found.");

  if (typeof patch.name === "string") {
    const { error } = await supabase.from("playlists").update({ name: patch.name.slice(0, 120) }).eq("id", playlistId);
    throwDatabaseError(error, "Could not rename the playlist.");
  }

  if (patch.items) {
    if (patch.items.length > 0) {
      const screenIds = [...new Set(patch.items.map((item) => item.screenId))];
      const { data: ownedScreens, error: ownedError } = await supabase
        .from("screens")
        .select("id")
        .eq("org_id", organizationId)
        .in("id", screenIds);
      throwDatabaseError(ownedError, "Could not validate playlist screens.");
      const ownedScreenIds = new Set((Array.isArray(ownedScreens) ? ownedScreens : []).map((row) => row.id));
      if (screenIds.some((id) => !ownedScreenIds.has(id))) {
        throw new DataError(400, "Every playlist slide must use a screen from this business.");
      }
    }
    const { error: clearError } = await supabase.from("playlist_items").delete().eq("playlist_id", playlistId);
    throwDatabaseError(clearError, "Could not update playlist items.");
    if (patch.items.length > 0) {
      const rows = buildPlaylistItemInsertRows(organizationId, playlistId, patch.items, () => randomUUID());
      const { error } = await supabase.from("playlist_items").insert(rows);
      throwDatabaseError(error, "Could not save playlist items.");
    }
  }

  await recordActivity(supabase, organizationId, userId, "Updated a playlist");
  return listPlaylists(supabase, organizationId);
}
