import type { PlaylistItemRecord, PlaylistTransition } from "@/lib/menu/types";

export function parsePlaylistTransition(value: unknown): PlaylistTransition {
  return value === "slide" || value === "none" ? value : "fade";
}

/** Live DB uses design_screen_id (NOT NULL); screen_id may also exist after align migrations. */
export function readPlaylistItemScreenId(row: Record<string, unknown>): string | null {
  if (typeof row.design_screen_id === "string" && row.design_screen_id) return row.design_screen_id;
  if (typeof row.screen_id === "string" && row.screen_id) return row.screen_id;
  return null;
}

export function parsePlaylistItemRow(
  value: unknown,
  playlistId?: string,
): (PlaylistItemRecord & { playlistId: string }) | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const itemPlaylistId = typeof row.playlist_id === "string" ? row.playlist_id : playlistId;
  const screenId = readPlaylistItemScreenId(row);
  if (!itemPlaylistId || typeof row.id !== "string" || !screenId) return null;
  const duration = typeof row.duration_sec === "number" ? row.duration_sec : Number(row.duration_sec);
  return {
    id: row.id,
    playlistId: itemPlaylistId,
    screenId,
    durationSec: Number.isFinite(duration) ? Math.min(600, Math.max(2, Math.trunc(duration))) : 10,
    transition: parsePlaylistTransition(row.transition),
  };
}

export function clampPlaylistDurationSec(value: number): number {
  return Math.min(600, Math.max(2, Math.trunc(value) || 10));
}

/**
 * Rows for playlist_items insert. Sets both design_screen_id (live NOT NULL column)
 * and screen_id (align-migration column / playback RPC) so either schema works.
 */
export function buildPlaylistItemInsertRows(
  organizationId: string,
  playlistId: string,
  items: Array<{ screenId: string; durationSec: number; transition: PlaylistTransition }>,
  newId: () => string,
): Array<{
  id: string;
  org_id: string;
  playlist_id: string;
  design_screen_id: string;
  screen_id: string;
  position: number;
  duration_sec: number;
  transition: PlaylistTransition;
}> {
  return items.map((item, index) => ({
    id: newId(),
    org_id: organizationId,
    playlist_id: playlistId,
    design_screen_id: item.screenId,
    screen_id: item.screenId,
    position: index,
    duration_sec: clampPlaylistDurationSec(item.durationSec),
    transition: parsePlaylistTransition(item.transition),
  }));
}
