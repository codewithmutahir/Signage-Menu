import { apiOk, assertAllowedKeys, awaitInOrder, clientAddress, enforceRateLimit, readJsonObject, withRoute } from "@/lib/api/http";
import { requireCategory, requireItemImageStyle, requireItemName, requirePrice, requireRouteId } from "@/lib/api/validation";
import { deleteItem, listItems, saveItemPhotoStyle, updateItem } from "@/lib/data/catalog.server";
import { DataError } from "@/lib/data/errors";
import { requireEditor } from "@/lib/data/members";

const FULL_PAGE = { limit: 1000, offset: 0 };

export const PATCH = withRoute(async (request, context) => {
  await enforceRateLimit(`items:${clientAddress(request)}`, 300, 10 * 60 * 1000);
  const [itemId, editor, body] = await awaitInOrder([
    requireRouteId(context.params),
    requireEditor(),
    readJsonObject(request),
  ]);
  const { supabase, userId, membership } = editor;
  const keys = Object.keys(body);
  if (keys.length !== 1) throw new DataError(400, "Update one item field at a time.");
  const organizationId = membership.organizationId;
  if (keys[0] === "name") await updateItem(supabase, organizationId, userId, itemId, { name: requireItemName(body.name) });
  else if (keys[0] === "price") await updateItem(supabase, organizationId, userId, itemId, { price: requirePrice(body.price) });
  else if (keys[0] === "category") await updateItem(supabase, organizationId, userId, itemId, { category: requireCategory(body.category) });
  else if (keys[0] === "available") {
    if (typeof body.available !== "boolean") throw new DataError(400, "Availability must be true or false.");
    await updateItem(supabase, organizationId, userId, itemId, { available: body.available });
  } else if (keys[0] === "imageStyle") {
    await saveItemPhotoStyle(supabase, organizationId, userId, itemId, requireItemImageStyle(body.imageStyle));
  } else throw new DataError(400, "The request has an unsupported field.");
  assertAllowedKeys(body, ["name", "price", "category", "available", "imageStyle"]);
  return apiOk(await listItems(supabase, FULL_PAGE));
});

export const DELETE = withRoute(async (request, context) => {
  await enforceRateLimit(`items:${clientAddress(request)}`, 300, 10 * 60 * 1000);
  const itemId = await requireRouteId(context.params);
  const { supabase, membership } = await requireEditor();
  await deleteItem(supabase, membership.organizationId, itemId);
  return apiOk(await listItems(supabase, FULL_PAGE));
});
