import { apiOk, withRoute } from "@/lib/api/http";
import { requireRouteId } from "@/lib/api/validation";
import { requireMember } from "@/lib/data/members";
import { listPlaylistItems } from "@/lib/data/playlists.server";

export const GET = withRoute(async (_request, context) => {
  const playlistId = await requireRouteId(context.params);
  const { supabase, membership } = await requireMember();
  return apiOk({ items: await listPlaylistItems(supabase, membership.organizationId, playlistId) });
});
