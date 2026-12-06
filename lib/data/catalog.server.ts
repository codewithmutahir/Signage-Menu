import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { PageQuery, PageResult } from "@/lib/api/http";
import { DataError, throwDatabaseError } from "@/lib/data/errors";
import { recordActivity } from "@/lib/data/activity.server";
import { encodeItemCursor, type ItemPagePayload, type ItemPageQuery } from "@/lib/menu/item-page";
import { escapeLikePattern } from "@/lib/media/storage";
import {
  cleanupItemImageObject,
  readItemImage,
  readItemImageObjectPath,
  readItemImages,
  removeItemImageFile,
  saveItemImageFile,
  saveItemImageStyle,
} from "@/lib/images/item-image-store";
import { readZoneList, parseZoneList } from "@/lib/menu/design";
import type { ItemImageStyle, MenuItem, ScreenRecord, TemplateRecord, Zone } from "@/lib/menu/types";

function pageResult<T>(items: T[], query: PageQuery, total: number | null): PageResult<T> {
  return { items, page: { ...query, total: total ?? items.length } };
}

export function parseScreen(value: unknown): ScreenRecord | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.name !== "string") return null;
  return {
    id: row.id,
    name: row.name,
    orientation: row.orientation === "portrait" ? "portrait" : "landscape",
    lastSeen: typeof row.last_seen === "string" ? row.last_seen : null,
    place: typeof row.place === "string" ? row.place : "",
    defaultPlaylistId: typeof row.default_playlist_id === "string" ? row.default_playlist_id : null,
    zones: readZoneList(row.zones),
  };
}

export function parseItem(value: unknown): MenuItem | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.name !== "string") return null;
  const price = typeof row.price === "number" ? row.price : Number(row.price);
  return {
    id: row.id,
    name: row.name,
    price: Number.isFinite(price) ? price : 0,
    category: typeof row.category === "string" && row.category.trim() ? row.category : "Other",
    available: Boolean(row.available),
  };
}

export function parseTemplate(value: unknown): TemplateRecord | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.name !== "string") return null;
  return { id: row.id, name: row.name, zones: readZoneList(row.zones) };
}

function parseRows<T>(value: unknown, parse: (entry: unknown) => T | null): T[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const parsed = parse(entry);
    return parsed ? [parsed] : [];
  });
}

export async function listScreens(supabase: SupabaseClient, query: PageQuery): Promise<PageResult<ScreenRecord>> {
  const withPlace = await supabase
    .from("screens")
    .select("id, name, orientation, last_seen, place, default_playlist_id, zones, created_at", { count: "exact" })
    .order("created_at", { ascending: true })
    .range(query.offset, query.offset + query.limit - 1);
  if (!withPlace.error) {
    return pageResult(parseRows(withPlace.data, parseScreen), query, withPlace.count);
  }
  const legacy = await supabase
    .from("screens")
    .select("id, name, orientation, last_seen, zones, created_at", { count: "exact" })
    .order("created_at", { ascending: true })
    .range(query.offset, query.offset + query.limit - 1);
  throwDatabaseError(legacy.error, "Could not load screens.");
  return pageResult(parseRows(legacy.data, parseScreen), query, legacy.count);
}

export async function createScreen(supabase: SupabaseClient, organizationId: string, userId: string): Promise<void> {
  const { error } = await supabase.from("screens").insert({ org_id: organizationId, name: "New screen" });
  throwDatabaseError(error, "Could not add a screen.");
  await recordActivity(supabase, organizationId, userId, "Added a screen");
}

export async function requireScreen(supabase: SupabaseClient, organizationId: string, screenId: string): Promise<void> {
  const { data, error } = await supabase.from("screens").select("id").eq("id", screenId).eq("org_id", organizationId).maybeSingle();
  throwDatabaseError(error, "Could not load the screen.");
  if (!data) throw new DataError(404, "Screen not found.");
}

export async function updateScreenName(supabase: SupabaseClient, organizationId: string, userId: string, screenId: string, name: string): Promise<void> {
  const { data, error } = await supabase.from("screens").update({ name }).eq("id", screenId).eq("org_id", organizationId).select("id");
  throwDatabaseError(error, "Could not rename the screen.");
  if (!Array.isArray(data) || data.length === 0) throw new DataError(404, "Screen not found.");
  await recordActivity(supabase, organizationId, userId, "Updated a screen");
}

export async function updateScreenOrientation(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  screenId: string,
  orientation: "landscape" | "portrait",
): Promise<void> {
  const { data, error } = await supabase
    .from("screens")
    .update({ orientation })
    .eq("id", screenId)
    .eq("org_id", organizationId)
    .select("id");
  throwDatabaseError(error, "Could not update the screen.");
  if (!Array.isArray(data) || data.length === 0) throw new DataError(404, "Screen not found.");
  await recordActivity(supabase, organizationId, userId, "Updated a screen");
}

export async function updateScreenZones(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  screenId: string,
  zones: Zone[],
): Promise<void> {
  const { data, error } = await supabase.from("screens").update({ zones }).eq("id", screenId).eq("org_id", organizationId).select("id");
  throwDatabaseError(error, "Could not save the design.");
  if (!Array.isArray(data) || data.length === 0) throw new DataError(404, "Screen not found.");
  await recordActivity(supabase, organizationId, userId, "Saved a screen design");
}

export async function updateScreenPlace(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  screenId: string,
  place: string,
): Promise<void> {
  const { data, error } = await supabase.from("screens").update({ place }).eq("id", screenId).eq("org_id", organizationId).select("id");
  throwDatabaseError(error, "Could not update the location.");
  if (!Array.isArray(data) || data.length === 0) throw new DataError(404, "Screen not found.");
  await recordActivity(supabase, organizationId, userId, "Updated a screen");
}

export async function updateScreenDefaultPlaylist(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  screenId: string,
  defaultPlaylistId: string | null,
): Promise<void> {
  const { data, error } = await supabase
    .from("screens")
    .update({ default_playlist_id: defaultPlaylistId })
    .eq("id", screenId)
    .eq("org_id", organizationId)
    .select("id");
  throwDatabaseError(error, "Could not update the default playlist.");
  if (!Array.isArray(data) || data.length === 0) throw new DataError(404, "Screen not found.");
  await recordActivity(supabase, organizationId, userId, "Updated a schedule");
}

export async function deleteScreen(supabase: SupabaseClient, organizationId: string, userId: string, screenId: string): Promise<void> {
  const { data, error } = await supabase.from("screens").delete().eq("id", screenId).eq("org_id", organizationId).select("id");
  throwDatabaseError(error, "Could not delete the screen.");
  if (!Array.isArray(data) || data.length === 0) throw new DataError(404, "Screen not found.");
  await recordActivity(supabase, organizationId, userId, "Deleted a screen");
}

export async function pairScreen(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  screenId: string,
  code: string,
): Promise<void> {
  const { data: owned, error: ownedError } = await supabase
    .from("screens")
    .select("id")
    .eq("id", screenId)
    .eq("org_id", organizationId)
    .maybeSingle();
  throwDatabaseError(ownedError, "Could not pair the screen.");
  if (!owned) throw new DataError(404, "Screen not found.");
  const { data, error } = await supabase.rpc("claim_pairing_code", { p_code: code, p_screen: screenId });
  throwDatabaseError(error, "Could not pair the screen.");
  if (!data) throw new DataError(404, "That code was not found or has expired. Check the TV and try again.");
  await recordActivity(supabase, organizationId, userId, "Paired a screen");
}

export async function unpairScreen(supabase: SupabaseClient, organizationId: string, userId: string, screenId: string): Promise<void> {
  const { data: owned, error: ownedError } = await supabase
    .from("screens")
    .select("id")
    .eq("id", screenId)
    .eq("org_id", organizationId)
    .maybeSingle();
  throwDatabaseError(ownedError, "Could not unpair the screen.");
  if (!owned) throw new DataError(404, "Screen not found.");
  const { error } = await supabase.rpc("unpair_screen", { p_screen: screenId });
  throwDatabaseError(error, "Could not unpair the screen.");
  await recordActivity(supabase, organizationId, userId, "Unpaired a screen");
}

export async function listItems(supabase: SupabaseClient, query: PageQuery): Promise<PageResult<MenuItem>> {
  const { data, error, count } = await supabase
    .from("items")
    .select("id, name, price, category, available", { count: "exact" })
    .order("category", { ascending: true })
    .order("name", { ascending: true })
    .range(query.offset, query.offset + query.limit - 1);
  throwDatabaseError(error, "Could not load menu items.");
  const items = parseRows(data, parseItem);
  const images = await readItemImages(
    supabase,
    items.map((item) => item.id),
  );
  return pageResult(
    items.map((item) => {
      const image = images.get(item.id);
      return image ? { ...item, image } : item;
    }),
    query,
    count,
  );
}

/** One keyset page of items for the Items screen. Other callers still use listItems. */
export async function getItemPage(
  supabase: SupabaseClient,
  organizationId: string,
  page: ItemPageQuery,
): Promise<ItemPagePayload> {
  const likeQuery = escapeLikePattern(page.query);
  const [pageResponse, countResponse] = await Promise.all([
    supabase.rpc("items_page", {
      p_org_id: organizationId,
      p_limit: page.limit + 1,
      p_query: likeQuery,
      p_after_category: page.cursor?.category ?? null,
      p_after_name: page.cursor?.name ?? null,
      p_after_id: page.cursor?.id ?? null,
    }),
    supabase.rpc("items_count", { p_org_id: organizationId, p_query: likeQuery }),
  ]);
  const { data, error } = pageResponse;
  throwDatabaseError(error, "Could not load menu items.");
  throwDatabaseError(countResponse.error, "Could not load menu items.");
  const total = Number(countResponse.data) || 0;

  const rows = Array.isArray(data) ? data : [];
  const hasMore = rows.length > page.limit;
  const pageRows = hasMore ? rows.slice(0, page.limit) : rows;
  const items = parseRows(pageRows, parseItem);
  const images = await readItemImages(
    supabase,
    items.map((item) => item.id),
  );
  // The cursor must hold the raw sort values from the row, not parseItem's "Other" fallback.
  const lastRow = pageRows[pageRows.length - 1] as { id?: unknown; name?: unknown; category?: unknown } | undefined;
  const nextCursor =
    hasMore && lastRow && typeof lastRow.id === "string" && typeof lastRow.name === "string"
      ? encodeItemCursor({
          category: typeof lastRow.category === "string" ? lastRow.category : "",
          name: lastRow.name,
          id: lastRow.id,
        })
      : null;
  return {
    items: items.map((item) => {
      const image = images.get(item.id);
      return image ? { ...item, image } : item;
    }),
    nextCursor,
    total,
  };
}

async function firstItemCategory(supabase: SupabaseClient): Promise<string> {
  const { data, error } = await supabase.from("items").select("category").order("category", { ascending: true }).order("name", { ascending: true }).limit(1);
  throwDatabaseError(error, "Could not add an item.");
  const row = Array.isArray(data) ? data[0] : null;
  if (row && typeof row === "object" && "category" in row && typeof row.category === "string" && row.category.trim()) {
    return row.category;
  }
  return "Mains";
}

/** One item with its photo, so mutation routes can return the saved row. */
export async function readItem(supabase: SupabaseClient, organizationId: string, itemId: string): Promise<MenuItem> {
  const { data, error } = await supabase
    .from("items")
    .select("id, name, price, category, available")
    .eq("id", itemId)
    .eq("org_id", organizationId)
    .maybeSingle();
  throwDatabaseError(error, "Could not load the item.");
  const item = parseItem(data);
  if (!item) throw new DataError(404, "Item not found.");
  const image = (await readItemImages(supabase, [item.id])).get(item.id);
  return image ? { ...item, image } : item;
}

export async function createItem(supabase: SupabaseClient, organizationId: string): Promise<MenuItem> {
  const category = await firstItemCategory(supabase);
  const { data, error } = await supabase
    .from("items")
    .insert({ org_id: organizationId, name: "New item", price: 0, category })
    .select("id, name, price, category, available")
    .single();
  throwDatabaseError(error, "Could not add an item.");
  const item = parseItem(data);
  if (!item) throw new DataError(500, "Could not add an item.");
  return item;
}

export async function createSampleMenu(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  rows: readonly { name: string; price: number; category: string }[],
): Promise<MenuItem[]> {
  const { data, error } = await supabase
    .from("items")
    .insert(rows.map((row) => ({ org_id: organizationId, ...row })))
    .select("id, name, price, category, available");
  throwDatabaseError(error, "Could not add the sample menu.");
  await recordActivity(supabase, organizationId, userId, "Added a sample menu");
  // New rows have no photo yet, so there is nothing to attach.
  return parseRows(data, parseItem);
}

export async function updateItem(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  itemId: string,
  patch: Partial<Pick<MenuItem, "name" | "price" | "category" | "available">>,
): Promise<void> {
  const { data: current, error: currentError } = await supabase
    .from("items")
    .select("id, name, available")
    .eq("id", itemId)
    .eq("org_id", organizationId)
    .maybeSingle();
  throwDatabaseError(currentError, "Could not update the item.");
  const currentRow = parseCurrentItem(current);
  if (!currentRow) throw new DataError(404, "Item not found.");
  const { data, error } = await supabase.from("items").update(patch).eq("id", itemId).eq("org_id", organizationId).select("id");
  throwDatabaseError(error, "Could not update the item.");
  if (!Array.isArray(data) || data.length === 0) throw new DataError(404, "Item not found.");
  if (patch.available !== undefined && patch.available !== currentRow.available) {
    await recordActivity(
      supabase,
      organizationId,
      userId,
      `Marked ${currentRow.name}${currentRow.available ? " sold out" : " available"}`,
    );
  }
}

async function requireOwnedItem(supabase: SupabaseClient, organizationId: string, itemId: string): Promise<void> {
  const { data, error } = await supabase.from("items").select("id").eq("id", itemId).eq("org_id", organizationId).maybeSingle();
  throwDatabaseError(error, "Could not update the item.");
  if (!data) throw new DataError(404, "Item not found.");
}

export async function saveItemPhoto(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  itemId: string,
  webp: Buffer,
): Promise<void> {
  await requireOwnedItem(supabase, organizationId, itemId);
  await saveItemImageFile(supabase, organizationId, itemId, webp);
  await recordActivity(supabase, organizationId, userId, "Updated an item photo");
}

export async function saveItemPhotoStyle(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  itemId: string,
  style: ItemImageStyle,
): Promise<void> {
  await requireOwnedItem(supabase, organizationId, itemId);
  await saveItemImageStyle(supabase, organizationId, itemId, style);
  await recordActivity(supabase, organizationId, userId, "Updated an item photo");
}

export async function removeItemPhoto(supabase: SupabaseClient, organizationId: string, userId: string, itemId: string): Promise<void> {
  await requireOwnedItem(supabase, organizationId, itemId);
  if (!(await readItemImage(supabase, itemId))) throw new DataError(404, "This item has no photo.");
  await removeItemImageFile(supabase, organizationId, itemId);
  await recordActivity(supabase, organizationId, userId, "Removed an item photo");
}

export async function deleteItem(supabase: SupabaseClient, organizationId: string, itemId: string): Promise<void> {
  const objectPath = await readItemImageObjectPath(supabase, organizationId, itemId);
  const { data, error } = await supabase.from("items").delete().eq("id", itemId).eq("org_id", organizationId).select("id");
  throwDatabaseError(error, "Could not remove the item.");
  if (!Array.isArray(data) || data.length === 0) throw new DataError(404, "Item not found.");
  // item_images cascades with the item; still clear Storage + the quota ledger.
  if (objectPath) await cleanupItemImageObject(supabase, organizationId, objectPath);
}

function parseCurrentItem(value: unknown): { name: string; available: boolean } | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.name !== "string") return null;
  return { name: row.name, available: Boolean(row.available) };
}

// Templates are few per org, so one page of 50 covers the picker; the API caps requests at 100.
export const TEMPLATE_PAGE_DEFAULT_LIMIT = 50;
export const TEMPLATE_PAGE_MAX_LIMIT = 100;
export const FIRST_TEMPLATE_PAGE: PageQuery = { limit: TEMPLATE_PAGE_DEFAULT_LIMIT, offset: 0 };

export async function listTemplates(supabase: SupabaseClient, query: PageQuery): Promise<PageResult<TemplateRecord>> {
  const { data, error, count } = await supabase
    .from("templates")
    .select("id, name, zones, created_at", { count: "exact" })
    .order("created_at", { ascending: true })
    .range(query.offset, query.offset + query.limit - 1);
  throwDatabaseError(error, "Could not load templates.");
  return pageResult(parseRows(data, parseTemplate), query, count);
}

export async function createTemplate(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  name: string,
  zones: Zone[],
): Promise<void> {
  const { error } = await supabase.from("templates").insert({ org_id: organizationId, name, zones });
  throwDatabaseError(error, "Could not save the template.");
  await recordActivity(supabase, organizationId, userId, "Saved a template");
}

export async function deleteTemplate(supabase: SupabaseClient, organizationId: string, templateId: string): Promise<void> {
  const { data, error } = await supabase.from("templates").delete().eq("id", templateId).eq("org_id", organizationId).select("id");
  throwDatabaseError(error, "Could not delete the template.");
  if (!Array.isArray(data) || data.length === 0) throw new DataError(404, "Template not found.");
}

export function requireZones(value: unknown): Zone[] {
  const zones = parseZoneList(value);
  if (!zones) throw new DataError(400, "The design is not valid.");
  return zones;
}
