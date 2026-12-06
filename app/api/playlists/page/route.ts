import { apiOk, withRoute } from "@/lib/api/http";
import { requireMember } from "@/lib/data/members";
import { getPlaylistPage } from "@/lib/data/playlists.server";
import { parsePlaylistPageQuery } from "@/lib/menu/playlist-page";

export const GET = withRoute(async (request) => {
  const { supabase, membership } = await requireMember();
  const page = parsePlaylistPageQuery(new URL(request.url));
  return apiOk(await getPlaylistPage(supabase, membership.organizationId, page));
});
