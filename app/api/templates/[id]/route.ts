import { apiOk, clientAddress, enforceRateLimit, withRoute } from "@/lib/api/http";
import { requireRouteId } from "@/lib/api/validation";
import { deleteTemplate, FIRST_TEMPLATE_PAGE, listTemplates } from "@/lib/data/catalog.server";
import { requireEditor } from "@/lib/data/members";

export const DELETE = withRoute(async (request, context) => {
  await enforceRateLimit(`templates:${clientAddress(request)}`, 60, 15 * 60 * 1000);
  const templateId = await requireRouteId(context.params);
  const { supabase, membership } = await requireEditor();
  await deleteTemplate(supabase, membership.organizationId, templateId);
  return apiOk(await listTemplates(supabase, FIRST_TEMPLATE_PAGE));
});
