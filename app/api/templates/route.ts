import { apiOk, assertAllowedKeys, clientAddress, enforceRateLimit, readJsonObject, withRoute } from "@/lib/api/http";
import { parsePage, requireTemplateName } from "@/lib/api/validation";
import { createTemplate, listTemplates, requireZones } from "@/lib/data/catalog.server";
import { requireEditor, requireMember } from "@/lib/data/members";

const FULL_PAGE = { limit: 1000, offset: 0 };

export const GET = withRoute(async (request) => {
  const { supabase } = await requireMember();
  return apiOk(await listTemplates(supabase, parsePage(request)));
});

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`templates:${clientAddress(request)}`, 60, 15 * 60 * 1000);
  const { supabase, userId, membership } = await requireEditor();
  const body = await readJsonObject(request);
  assertAllowedKeys(body, ["name", "zones"]);
  await createTemplate(supabase, membership.organizationId, userId, requireTemplateName(body.name), requireZones(body.zones));
  return apiOk(await listTemplates(supabase, FULL_PAGE), 201);
});
