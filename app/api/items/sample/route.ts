import { apiOk, clientAddress, enforceRateLimit, withRoute } from "@/lib/api/http";
import { createSampleMenu } from "@/lib/data/catalog.server";
import { requireEditor } from "@/lib/data/members";
import { SAMPLE_MENU } from "@/lib/menu/design";

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`items:${clientAddress(request)}`, 30, 15 * 60 * 1000);
  const { supabase, userId, membership } = await requireEditor();
  return apiOk(await createSampleMenu(supabase, membership.organizationId, userId, SAMPLE_MENU), 201);
});
