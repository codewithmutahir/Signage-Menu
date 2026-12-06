import { apiOk, awaitInOrder, clientAddress, enforceRateLimit, withRoute } from "@/lib/api/http";
import { requireRouteId } from "@/lib/api/validation";
import { listItems, removeItemPhoto, saveItemPhoto } from "@/lib/data/catalog.server";
import { DataError } from "@/lib/data/errors";
import { optimizeItemImage } from "@/lib/images/optimize-item-image";
import { MAX_ITEM_IMAGE_BYTES } from "@/lib/menu/item-image";
import { requireEditor } from "@/lib/data/members";

const FULL_PAGE = { limit: 1000, offset: 0 };
const TEN_MINUTES = 10 * 60 * 1000;

export const POST = withRoute(async (request, context) => {
  await enforceRateLimit(`item-image:${clientAddress(request)}`, 40, TEN_MINUTES);
  const [itemId, editor, form] = await awaitInOrder([
    requireRouteId(context.params),
    requireEditor(),
    request.formData(),
  ]);
  const { supabase, userId, membership } = editor;
  const file = form.get("file");
  if (!(file instanceof File)) throw new DataError(400, "Choose an image.");
  if (file.size <= 0 || file.size > MAX_ITEM_IMAGE_BYTES) throw new DataError(400, "Use an image up to 8 MB.");
  const webp = await optimizeItemImage(Buffer.from(await file.arrayBuffer()));
  await saveItemPhoto(supabase, membership.organizationId, userId, itemId, webp);
  return apiOk(await listItems(supabase, FULL_PAGE));
});

export const DELETE = withRoute(async (request, context) => {
  await enforceRateLimit(`item-image:${clientAddress(request)}`, 40, TEN_MINUTES);
  const itemId = await requireRouteId(context.params);
  const { supabase, userId, membership } = await requireEditor();
  await removeItemPhoto(supabase, membership.organizationId, userId, itemId);
  return apiOk(await listItems(supabase, FULL_PAGE));
});
