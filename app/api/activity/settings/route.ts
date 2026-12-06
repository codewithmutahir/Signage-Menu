import { apiOk, assertAllowedKeys, clientAddress, enforceRateLimit, readJsonObject, withRoute } from "@/lib/api/http";
import { DataError } from "@/lib/data/errors";
import { saveOrgSettings } from "@/lib/data/activity-dashboard.server";
import { requireEditor } from "@/lib/data/members";

export const PATCH = withRoute(async (request) => {
  await enforceRateLimit(`activity-settings:${clientAddress(request)}`, 60, 10 * 60 * 1000);
  const { supabase, membership } = await requireEditor();
  const body = await readJsonObject(request);
  assertAllowedKeys(body, ["offline", "empty", "sold"]);
  if (typeof body.offline !== "boolean" || typeof body.empty !== "boolean" || typeof body.sold !== "boolean") {
    throw new DataError(400, "Alert settings must be true or false.");
  }
  return apiOk(await saveOrgSettings(supabase, membership.organizationId, {
    offline: body.offline,
    empty: body.empty,
    sold: body.sold,
  }));
});
