import { apiOk, assertAllowedKeys, clientAddress, enforceRateLimit, readJsonObject, withRoute } from "@/lib/api/http";
import { parsePage, requireTemplateName } from "@/lib/api/validation";
import {
  createTemplate,
  FIRST_TEMPLATE_PAGE,
  listTemplates,
  requireZones,
  TEMPLATE_PAGE_DEFAULT_LIMIT,
  TEMPLATE_PAGE_MAX_LIMIT,
} from "@/lib/data/catalog.server";
import { requireEditor, requireMember } from "@/lib/data/members";

export const GET = withRoute(async (request) => {
  const { supabase } = await requireMember();
  const query = parsePage(request, { maxLimit: TEMPLATE_PAGE_MAX_LIMIT, defaultLimit: TEMPLATE_PAGE_DEFAULT_LIMIT });
  return apiOk(await listTemplates(supabase, query));
});

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`templates:${clientAddress(request)}`, 60, 15 * 60 * 1000);
  const { supabase, userId, membership } = await requireEditor();
  const body = await readJsonObject(request);
  assertAllowedKeys(body, ["name", "zones"]);
  await createTemplate(supabase, membership.organizationId, userId, requireTemplateName(body.name), requireZones(body.zones));
  return apiOk(await listTemplates(supabase, FIRST_TEMPLATE_PAGE), 201);
});
