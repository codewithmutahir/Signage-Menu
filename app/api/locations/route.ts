import { apiOk, assertAllowedKeys, clientAddress, enforceRateLimit, readJsonObject, withRoute } from "@/lib/api/http";
import { createLocation, listLocations } from "@/lib/data/locations.server";
import { requireEditor, requireMember } from "@/lib/data/members";

export const GET = withRoute(async () => {
  const { supabase, membership } = await requireMember();
  return apiOk(await listLocations(supabase, membership.organizationId));
});

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`locations:${clientAddress(request)}`, 60, 10 * 60 * 1000);
  const { supabase, userId, membership } = await requireEditor();
  const body = await readJsonObject(request);
  assertAllowedKeys(body, ["name"]);
  return apiOk(await createLocation(supabase, membership.organizationId, userId, String(body.name ?? "")), 201);
});
