import { apiOk, assertAllowedKeys, awaitInOrder, clientAddress, enforceRateLimit, readJsonObject, withRoute } from "@/lib/api/http";
import { requireRouteId } from "@/lib/api/validation";
import { deleteLocation, renameLocation } from "@/lib/data/locations.server";
import { requireEditor } from "@/lib/data/members";

export const PATCH = withRoute(async (request, context) => {
  await enforceRateLimit(`locations:${clientAddress(request)}`, 60, 10 * 60 * 1000);
  const [locationId, editor, body] = await awaitInOrder([
    requireRouteId(context.params),
    requireEditor(),
    readJsonObject(request),
  ]);
  assertAllowedKeys(body, ["name"]);
  return apiOk(
    await renameLocation(editor.supabase, editor.membership.organizationId, editor.userId, locationId, String(body.name ?? "")),
  );
});

export const DELETE = withRoute(async (request, context) => {
  await enforceRateLimit(`locations:${clientAddress(request)}`, 60, 10 * 60 * 1000);
  const locationId = await requireRouteId(context.params);
  const { supabase, userId, membership } = await requireEditor();
  return apiOk(await deleteLocation(supabase, membership.organizationId, userId, locationId));
});
