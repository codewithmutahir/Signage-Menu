import { apiOk, clientAddress, enforceRateLimit, withRoute } from "@/lib/api/http";
import { createItem, getItemPage } from "@/lib/data/catalog.server";
import { requireEditor, requireMember } from "@/lib/data/members";
import { parseItemPageQuery } from "@/lib/menu/item-page";

export const GET = withRoute(async (request) => {
  const { supabase, membership } = await requireMember();
  const page = parseItemPageQuery(new URL(request.url));
  return apiOk(await getItemPage(supabase, membership.organizationId, page));
});

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`items:${clientAddress(request)}`, 300, 10 * 60 * 1000);
  const { supabase, membership } = await requireEditor();
  return apiOk(await createItem(supabase, membership.organizationId), 201);
});
