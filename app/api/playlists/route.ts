import { apiOk, clientAddress, enforceRateLimit, withRoute } from "@/lib/api/http";
import { requireEditor, requireMember } from "@/lib/data/members";
import { createPlaylist, listPlaylists } from "@/lib/data/playlists.server";

export const GET = withRoute(async () => {
  const { supabase, membership } = await requireMember();
  return apiOk(await listPlaylists(supabase, membership.organizationId));
});

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`playlists:${clientAddress(request)}`, 60, 10 * 60 * 1000);
  const { supabase, userId, membership } = await requireEditor();
  return apiOk(await createPlaylist(supabase, membership.organizationId, userId), 201);
});
