import { apiOk, clientAddress, enforceRateLimit, withRoute } from "@/lib/api/http";
import { parsePage } from "@/lib/api/validation";
import { createItem, listItems } from "@/lib/data/catalog.server";
import { requireEditor, requireMember } from "@/lib/data/members";

const FULL_PAGE = { limit: 1000, offset: 0 };

export const GET = withRoute(async (request) => {
  const { supabase } = await requireMember();
  return apiOk(await listItems(supabase, parsePage(request)));
});

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`items:${clientAddress(request)}`, 300, 10 * 60 * 1000);
  const { supabase, membership } = await requireEditor();
  await createItem(supabase, membership.organizationId);
  return apiOk(await listItems(supabase, FULL_PAGE), 201);
});
