import { apiOk, clientAddress, enforceRateLimit, withRoute } from "@/lib/api/http";
import { parsePage } from "@/lib/api/validation";
import { createScreen, listScreens } from "@/lib/data/catalog.server";
import { filterScreensForMember } from "@/lib/data/membership";
import { requireEditor, requireMember } from "@/lib/data/members";

const FULL_PAGE = { limit: 1000, offset: 0 };

export const GET = withRoute(async (request) => {
  const { supabase, membership } = await requireMember();
  const page = await listScreens(supabase, parsePage(request));
  return apiOk({ ...page, items: filterScreensForMember(page.items, membership) });
});

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`screens:${clientAddress(request)}`, 300, 10 * 60 * 1000);
  const { supabase, userId, membership } = await requireEditor();
  await createScreen(supabase, membership.organizationId, userId);
  const page = await listScreens(supabase, FULL_PAGE);
  return apiOk({ ...page, items: filterScreensForMember(page.items, membership) }, 201);
});
