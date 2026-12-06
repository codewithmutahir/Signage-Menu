import { apiOk, assertAllowedKeys, awaitInOrder, clientAddress, enforceRateLimit, readJsonObject, withRoute } from "@/lib/api/http";
import { isUuid, requireOrientation, requireRouteId, requireScreenName } from "@/lib/api/validation";
import {
  deleteScreen,
  listScreens,
  requireZones,
  updateScreenDefaultPlaylist,
  updateScreenName,
  updateScreenOrientation,
  updateScreenPlace,
  updateScreenZones,
} from "@/lib/data/catalog.server";
import { DataError } from "@/lib/data/errors";
import { filterScreensForMember } from "@/lib/data/membership";
import { requireEditor } from "@/lib/data/members";

const FULL_PAGE = { limit: 1000, offset: 0 };

export const PATCH = withRoute(async (request, context) => {
  await enforceRateLimit(`screens:${clientAddress(request)}`, 300, 10 * 60 * 1000);
  const [screenId, editor, body] = await awaitInOrder([
    requireRouteId(context.params),
    requireEditor(),
    readJsonObject(request),
  ]);
  const { supabase, userId, membership } = editor;
  const keys = Object.keys(body);
  if (keys.length !== 1) throw new DataError(400, "Update one screen field at a time.");
  const organizationId = membership.organizationId;
  if (keys[0] === "name") {
    assertAllowedKeys(body, ["name"]);
    await updateScreenName(supabase, organizationId, userId, screenId, requireScreenName(body.name));
  } else if (keys[0] === "orientation") {
    assertAllowedKeys(body, ["orientation"]);
    await updateScreenOrientation(supabase, organizationId, userId, screenId, requireOrientation(body.orientation));
  } else if (keys[0] === "zones") {
    assertAllowedKeys(body, ["zones"]);
    await updateScreenZones(supabase, organizationId, userId, screenId, requireZones(body.zones));
  } else if (keys[0] === "place") {
    assertAllowedKeys(body, ["place"]);
    if (typeof body.place !== "string") throw new DataError(400, "Choose a location.");
    await updateScreenPlace(supabase, organizationId, userId, screenId, body.place.trim().slice(0, 120));
  } else if (keys[0] === "defaultPlaylistId") {
    assertAllowedKeys(body, ["defaultPlaylistId"]);
    const value = body.defaultPlaylistId;
    if (value !== null && !(typeof value === "string" && isUuid(value))) {
      throw new DataError(400, "Choose a valid default playlist.");
    }
    await updateScreenDefaultPlaylist(supabase, organizationId, userId, screenId, value);
  } else {
    throw new DataError(400, "The request has an unsupported field.");
  }
  const page = await listScreens(supabase, FULL_PAGE);
  return apiOk({ ...page, items: filterScreensForMember(page.items, membership) });
});

export const DELETE = withRoute(async (request, context) => {
  await enforceRateLimit(`screens:${clientAddress(request)}`, 300, 10 * 60 * 1000);
  const screenId = await requireRouteId(context.params);
  const { supabase, userId, membership } = await requireEditor();
  await deleteScreen(supabase, membership.organizationId, userId, screenId);
  const page = await listScreens(supabase, FULL_PAGE);
  return apiOk({ ...page, items: filterScreensForMember(page.items, membership) });
});
