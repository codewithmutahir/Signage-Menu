import { apiOk, awaitInOrder, clientAddress, enforceRateLimit, withRoute } from "@/lib/api/http";
import { isUuid } from "@/lib/api/validation";
import { requireScreen } from "@/lib/data/catalog.server";
import { DataError } from "@/lib/data/errors";
import { removeSignageSlide } from "@/lib/images/signage-store";
import { requireEditor } from "@/lib/data/members";

const TEN_MINUTES = 10 * 60 * 1000;

async function requireSlideParams(params: Promise<Record<string, string | string[] | undefined>>): Promise<{ screenId: string; slideId: string }> {
  const resolved = await params;
  const screenId = typeof resolved.id === "string" ? resolved.id : "";
  const slideId = typeof resolved.slideId === "string" ? resolved.slideId : "";
  if (!isUuid(screenId)) throw new DataError(400, "That record id is not valid.");
  if (!isUuid(slideId)) throw new DataError(400, "That slide is not valid.");
  return { screenId, slideId };
}

export const DELETE = withRoute(async (request, context) => {
  await enforceRateLimit(`slides:${clientAddress(request)}`, 40, TEN_MINUTES);
  const [{ screenId, slideId }, editor] = await awaitInOrder([
    requireSlideParams(context.params),
    requireEditor(),
  ]);
  await requireScreen(editor.supabase, editor.membership.organizationId, screenId);
  await removeSignageSlide(editor.supabase, editor.membership.organizationId, screenId, slideId);
  return apiOk({ deleted: true as const });
});
