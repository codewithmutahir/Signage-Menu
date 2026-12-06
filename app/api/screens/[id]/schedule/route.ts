import { apiOk, assertAllowedKeys, awaitInOrder, clientAddress, enforceRateLimit, readJsonObject, withRoute } from "@/lib/api/http";
import { isUuid, requireRouteId } from "@/lib/api/validation";
import { updateScreenDefaultPlaylist } from "@/lib/data/catalog.server";
import { DataError } from "@/lib/data/errors";
import { requireEditor, requireMember } from "@/lib/data/members";
import { listScheduleForScreen, replaceScheduleForScreen } from "@/lib/data/schedule.server";

export const GET = withRoute(async (_request, context) => {
  const screenId = await requireRouteId(context.params);
  const { supabase, membership } = await requireMember();
  const rules = await listScheduleForScreen(supabase, membership.organizationId, screenId);
  return apiOk({ rules });
});

export const PATCH = withRoute(async (request, context) => {
  await enforceRateLimit(`schedule:${clientAddress(request)}`, 120, 10 * 60 * 1000);
  const [screenId, editor, body] = await awaitInOrder([
    requireRouteId(context.params),
    requireEditor(),
    readJsonObject(request),
  ]);
  assertAllowedKeys(body, ["defaultPlaylistId", "rules"]);
  const organizationId = editor.membership.organizationId;

  if ("defaultPlaylistId" in body) {
    const value = body.defaultPlaylistId;
    if (value !== null && !(typeof value === "string" && isUuid(value))) {
      throw new DataError(400, "Choose a valid default playlist.");
    }
    await updateScreenDefaultPlaylist(editor.supabase, organizationId, editor.userId, screenId, value);
  }

  let rules = await listScheduleForScreen(editor.supabase, organizationId, screenId);
  if ("rules" in body) {
    if (!Array.isArray(body.rules)) throw new DataError(400, "Schedule rules must be a list.");
    const parsed = body.rules.map((entry) => {
      if (!entry || typeof entry !== "object") throw new DataError(400, "Each schedule rule is invalid.");
      const row = entry as Record<string, unknown>;
      if (!isUuid(typeof row.playlistId === "string" ? row.playlistId : "")) {
        throw new DataError(400, "Each rule needs a playlist.");
      }
      const days = Array.isArray(row.days)
        ? row.days.filter((day): day is number => typeof day === "number" && day >= 0 && day <= 6)
        : [];
      if (typeof row.from !== "string" || typeof row.to !== "string") {
        throw new DataError(400, "Each rule needs a time range.");
      }
      return {
        days,
        from: row.from,
        to: row.to,
        playlistId: row.playlistId as string,
      };
    });
    rules = await replaceScheduleForScreen(editor.supabase, organizationId, editor.userId, screenId, parsed);
  }

  return apiOk({ rules, defaultPlaylistId: "defaultPlaylistId" in body ? body.defaultPlaylistId : undefined });
});
