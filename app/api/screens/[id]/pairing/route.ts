import { apiOk, assertAllowedKeys, awaitInOrder, clientAddress, enforceRateLimit, readJsonObject, withRoute } from "@/lib/api/http";
import { requirePairingCode, requireRouteId } from "@/lib/api/validation";
import { listScreens, pairScreen, unpairScreen } from "@/lib/data/catalog.server";
import { filterScreensForMember } from "@/lib/data/membership";
import { requireEditor } from "@/lib/data/members";

const FULL_PAGE = { limit: 1000, offset: 0 };

export const POST = withRoute(async (request, context) => {
  await enforceRateLimit(`pair:${clientAddress(request)}`, 60, 15 * 60 * 1000);
  const [screenId, editor, body] = await awaitInOrder([
    requireRouteId(context.params),
    requireEditor(),
    readJsonObject(request),
  ]);
  const { supabase, userId, membership } = editor;
  assertAllowedKeys(body, ["code"]);
  await pairScreen(supabase, membership.organizationId, userId, screenId, requirePairingCode(body.code));
  const page = await listScreens(supabase, FULL_PAGE);
  return apiOk({ ...page, items: filterScreensForMember(page.items, membership) });
});

export const DELETE = withRoute(async (request, context) => {
  await enforceRateLimit(`pair:${clientAddress(request)}`, 60, 15 * 60 * 1000);
  const screenId = await requireRouteId(context.params);
  const { supabase, userId, membership } = await requireEditor();
  await unpairScreen(supabase, membership.organizationId, userId, screenId);
  const page = await listScreens(supabase, FULL_PAGE);
  return apiOk({ ...page, items: filterScreensForMember(page.items, membership) });
});
