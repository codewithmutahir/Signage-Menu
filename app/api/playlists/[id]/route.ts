import { apiOk, assertAllowedKeys, awaitInOrder, clientAddress, enforceRateLimit, readJsonObject, withRoute } from "@/lib/api/http";
import { isUuid, requireRouteId } from "@/lib/api/validation";
import { DataError } from "@/lib/data/errors";
import { requireEditor } from "@/lib/data/members";
import { deletePlaylist, updatePlaylist } from "@/lib/data/playlists.server";
import type { PlaylistTransition } from "@/lib/menu/types";

function parseTransition(value: unknown): PlaylistTransition {
  if (value === "slide" || value === "none" || value === "fade") return value;
  throw new DataError(400, "Choose fade, slide, or none.");
}

export const PATCH = withRoute(async (request, context) => {
  await enforceRateLimit(`playlists:${clientAddress(request)}`, 120, 10 * 60 * 1000);
  const [playlistId, editor, body] = await awaitInOrder([
    requireRouteId(context.params),
    requireEditor(),
    readJsonObject(request),
  ]);
  assertAllowedKeys(body, ["name", "items"]);
  const patch: {
    name?: string;
    items?: Array<{ screenId: string; durationSec: number; transition: PlaylistTransition }>;
  } = {};
  if ("name" in body) {
    if (typeof body.name !== "string" || !body.name.trim()) throw new DataError(400, "A playlist needs a name.");
    patch.name = body.name.trim().slice(0, 120);
  }
  if ("items" in body) {
    if (!Array.isArray(body.items)) throw new DataError(400, "Playlist items must be a list.");
    patch.items = body.items.map((entry) => {
      if (!entry || typeof entry !== "object") throw new DataError(400, "Each playlist item is invalid.");
      const row = entry as Record<string, unknown>;
      if (!isUuid(typeof row.screenId === "string" ? row.screenId : "")) {
        throw new DataError(400, "Each playlist item needs a valid screen.");
      }
      const duration = typeof row.durationSec === "number" ? row.durationSec : Number(row.durationSec);
      return {
        screenId: row.screenId as string,
        durationSec: Number.isFinite(duration) ? duration : 10,
        transition: parseTransition(row.transition),
      };
    });
  }
  if (!patch.name && !patch.items) throw new DataError(400, "Nothing to update.");
  return apiOk(await updatePlaylist(editor.supabase, editor.membership.organizationId, editor.userId, playlistId, patch));
});

export const DELETE = withRoute(async (request, context) => {
  await enforceRateLimit(`playlists:${clientAddress(request)}`, 60, 10 * 60 * 1000);
  const playlistId = await requireRouteId(context.params);
  const { supabase, userId, membership } = await requireEditor();
  return apiOk(await deletePlaylist(supabase, membership.organizationId, userId, playlistId));
});
