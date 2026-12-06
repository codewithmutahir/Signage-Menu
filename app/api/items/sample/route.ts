import { apiOk, clientAddress, enforceRateLimit, withRoute } from "@/lib/api/http";
import { createSampleMenu, listItems } from "@/lib/data/catalog.server";
import { requireEditor } from "@/lib/data/members";
import { SAMPLE_MENU } from "@/lib/menu/design";

const FULL_PAGE = { limit: 1000, offset: 0 };

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`items:${clientAddress(request)}`, 30, 15 * 60 * 1000);
  const { supabase, userId, membership } = await requireEditor();
  await createSampleMenu(supabase, membership.organizationId, userId, SAMPLE_MENU);
  return apiOk(await listItems(supabase, FULL_PAGE), 201);
});
