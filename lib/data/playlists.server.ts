import "server-only";

import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import { DataError, throwDatabaseError } from "@/lib/data/errors";
import { recordActivity } from "@/lib/data/activity.server";
import { buildPlaylistItemInsertRows, parsePlaylistItemRow } from "@/lib/menu/playlist-items";
import { encodePlaylistCursor, type PlaylistPagePayload, type PlaylistPageQuery, type PlaylistSummary } from "@/lib/menu/playlist-page";
import type { PlaylistItemRecord, PlaylistRecord, PlaylistTransition } from "@/lib/menu/types";
import { escapeLikePattern } from "@/lib/media/storage";

// Screen picker and activity only need id + name; this caps the rows they can pull.
const PLAYLIST_SUMMARY_MAX_ROWS = 500;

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

/** Light list for the screen picker and activity: id and name only, capped. */
export async function listPlaylistSummaries(supabase: SupabaseClient, organizationId: string): Promise<Array<{ id: string; name: string }>> {
  const { data, error } = await supabase
    .from("playlists")
    .select("id, name")
    .eq("org_id", organizationId)
    .order("name", { ascending: true })
    .order("id", { ascending: true })
    .limit(PLAYLIST_SUMMARY_MAX_ROWS);
  throwDatabaseError(error, "Could not load playlists.");
  return (Array.isArray(data) ? data : []).flatMap((row) => {
    if (!row || typeof row !== "object" || typeof row.id !== "string" || typeof row.name !== "string") return [];
    return [{ id: row.id, name: row.name }];
  });
}

/** Count of playlists with no slides, computed in SQL (no rows fetched). */
export async function countPlaylistsWithoutItems(supabase: SupabaseClient, organizationId: string): Promise<number> {
  const { data, error } = await supabase.rpc("playlists_without_items_count", { p_org_id: organizationId });
  throwDatabaseError(error, "Could not check playlists.");
  return typeof data === "number" ? data : 0;
}

/** One keyset page of playlists with item counts. Items are not loaded here. */
export async function getPlaylistPage(
  supabase: SupabaseClient,
  organizationId: string,
  page: PlaylistPageQuery,
): Promise<PlaylistPagePayload> {
  const { data, error } = await supabase.rpc("playlists_page", {
    p_org_id: organizationId,
    p_limit: page.limit + 1,
    p_query: escapeLikePattern(page.query),
    p_after_name: page.cursor?.name ?? null,
    p_after_id: page.cursor?.id ?? null,
  });
  throwDatabaseError(error, "Could not load playlists.");

  const rows = Array.isArray(data) ? data : [];
  const hasMore = rows.length > page.limit;
  const pageRows = hasMore ? rows.slice(0, page.limit) : rows;
  const playlists: PlaylistSummary[] = pageRows.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const record = row as Record<string, unknown>;
    if (typeof record.id !== "string" || typeof record.name !== "string") return [];
    const itemCount = Number(record.item_count);
    return [{ id: record.id, name: record.name, itemCount: Number.isFinite(itemCount) ? itemCount : 0 }];
  });

  // The cursor uses the raw name and id from the last SQL row, so the next page keys match the sort.
  const last = pageRows[pageRows.length - 1] as { id?: unknown; name?: unknown } | undefined;
  const nextCursor =
    hasMore && last && typeof last.id === "string" && typeof last.name === "string"
      ? encodePlaylistCursor({ name: last.name, id: last.id })
      : null;
  return { playlists, nextCursor };
}

/** Items for one playlist. The playlist must belong to this org, otherwise 404. */
export async function listPlaylistItems(
  supabase: SupabaseClient,
  organizationId: string,
  playlistId: string,
): Promise<PlaylistItemRecord[]> {
  const owned = await supabase.from("playlists").select("id").eq("id", playlistId).eq("org_id", organizationId).maybeSingle();
  throwDatabaseError(owned.error, "Could not load playlist items.");
  if (!owned.data) throw new DataError(404, "Playlist not found.");

  const { data, error } = await supabase
    .from("playlist_items")
    .select("id, playlist_id, design_screen_id, screen_id, position, duration_sec, transition")
    .eq("playlist_id", playlistId)
    .order("position", { ascending: true });
  throwDatabaseError(error, "Could not load playlist items.");

  return (Array.isArray(data) ? data : []).flatMap((entry) => {
    const parsed = parsePlaylistItemRow(entry, playlistId);
    if (!parsed) return [];
    return [{ id: parsed.id, screenId: parsed.screenId, durationSec: parsed.durationSec, transition: parsed.transition }];
  });
}
