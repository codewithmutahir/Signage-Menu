import { randomUUID } from "node:crypto";

import { apiOk, awaitInOrder, clientAddress, enforceRateLimit, withRoute } from "@/lib/api/http";
import { requireRouteId } from "@/lib/api/validation";
import { requireScreen } from "@/lib/data/catalog.server";
import { DataError } from "@/lib/data/errors";
import { optimizeSignageSlide } from "@/lib/images/optimize-signage-slide";
import { saveSignageSlide } from "@/lib/images/signage-store";
import { MAX_ITEM_IMAGE_BYTES } from "@/lib/menu/item-image";
import { requireEditor } from "@/lib/data/members";

const TEN_MINUTES = 10 * 60 * 1000;

export const POST = withRoute(async (request, context) => {
  await enforceRateLimit(`slides:${clientAddress(request)}`, 40, TEN_MINUTES);
  const [screenId, editor, form] = await awaitInOrder([
    requireRouteId(context.params),
    requireEditor(),
    request.formData(),
  ]);
  const { supabase, membership } = editor;
  await requireScreen(supabase, membership.organizationId, screenId);
  const file = form.get("file");
  if (!(file instanceof File)) throw new DataError(400, "Choose an image.");
  if (file.size <= 0 || file.size > MAX_ITEM_IMAGE_BYTES) throw new DataError(400, "Use an image up to 8 MB.");
  const slideId = randomUUID();
  const jpeg = await optimizeSignageSlide(Buffer.from(await file.arrayBuffer()));
  const src = await saveSignageSlide(supabase, membership.organizationId, screenId, slideId, jpeg);
  return apiOk({ id: slideId, src }, 201);
});
