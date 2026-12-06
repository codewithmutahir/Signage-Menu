import { apiOk, clientAddress, enforceRateLimit, withRoute } from "@/lib/api/http";
import { requireRouteId } from "@/lib/api/validation";
import { deleteTemplate, listTemplates } from "@/lib/data/catalog.server";
import { requireEditor } from "@/lib/data/members";

const FULL_PAGE = { limit: 1000, offset: 0 };

export const DELETE = withRoute(async (request, context) => {
  await enforceRateLimit(`templates:${clientAddress(request)}`, 60, 15 * 60 * 1000);
  const templateId = await requireRouteId(context.params);
  const { supabase, membership } = await requireEditor();
  await deleteTemplate(supabase, membership.organizationId, templateId);
  return apiOk(await listTemplates(supabase, FULL_PAGE));
});
