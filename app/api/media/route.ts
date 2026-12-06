import { apiOk, clientAddress, enforceRateLimit, withRoute } from "@/lib/api/http";
import { DataError } from "@/lib/data/errors";
import { deleteMedia, deleteMediaMany, getMediaPage, uploadMedia } from "@/lib/data/media.server";
import { requireEditor, requireMember } from "@/lib/data/members";
import { isUuid } from "@/lib/api/validation";
import { parseMediaDeleteQuery, parseMediaPageQuery } from "@/lib/media/storage";

function requireMediaIds(url: URL): string[] {
  const ids = parseMediaDeleteQuery(url);
  if (ids.length === 0) throw new DataError(400, "Choose at least one image to remove.");
  if (ids.some((id) => !isUuid(id))) throw new DataError(400, "That media id is not valid.");
  return ids;
}

export const GET = withRoute(async (request) => {
  const { supabase, membership } = await requireMember();
  const page = parseMediaPageQuery(new URL(request.url));
  return apiOk(await getMediaPage(supabase, membership.organizationId, page));
});

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`media:${clientAddress(request)}`, 60, 10 * 60 * 1000);
  const { supabase, userId, membership } = await requireEditor();
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new DataError(400, "Choose an image to upload.");
  return apiOk(await uploadMedia(supabase, membership.organizationId, userId, file), 201);
});

export const DELETE = withRoute(async (request) => {
  await enforceRateLimit(`media:${clientAddress(request)}`, 60, 10 * 60 * 1000);
  const { supabase, userId, membership } = await requireEditor();
  const ids = requireMediaIds(new URL(request.url));
  if (ids.length === 1) {
    return apiOk(await deleteMedia(supabase, membership.organizationId, userId, ids[0]!));
  }
  return apiOk(await deleteMediaMany(supabase, membership.organizationId, userId, ids));
});
