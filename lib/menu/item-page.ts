import { DataError } from "@/lib/data/errors";
import type { MenuItem } from "@/lib/menu/types";

export type ItemPagePayload = {
  items: MenuItem[];
  nextCursor: string | null;
  /** Count of rows matching the search (all items when search is empty). */
  total: number;
};

export const ITEM_PAGE_DEFAULT_LIMIT = 50;
export const ITEM_PAGE_MAX_LIMIT = 100;
export const ITEM_SEARCH_MAX_LENGTH = 80;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CURSOR_MAX_LENGTH = 600;
const CATEGORY_MAX_LENGTH = 80;
const NAME_MAX_LENGTH = 120;

export type ItemCursor = {
  category: string;
  name: string;
  id: string;
};

export type ItemPageQuery = {
  limit: number;
  query: string;
  cursor: ItemCursor | null;
};

const invalidCursor = () => new DataError(400, "That page link is no longer valid. Reload the menu items.");

/** Sort key is (category, name, id); the cursor carries exactly those three values. */
export function encodeItemCursor(cursor: ItemCursor): string {
  return Buffer.from(JSON.stringify([cursor.category, cursor.name, cursor.id]), "utf8").toString("base64url");
}

/**
 * Strict decode: the cursor comes from the client, so every field is checked by type,
 * length and format before it is passed to the RPC.
 */
export function decodeItemCursor(raw: string): ItemCursor {
  if (raw.length > CURSOR_MAX_LENGTH || !/^[A-Za-z0-9_-]+$/.test(raw)) throw invalidCursor();
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    throw invalidCursor();
  }
  if (!Array.isArray(parsed) || parsed.length !== 3) throw invalidCursor();
  const [category, name, id] = parsed as unknown[];
  if (typeof category !== "string" || category.length > CATEGORY_MAX_LENGTH) throw invalidCursor();
  if (typeof name !== "string" || name.length > NAME_MAX_LENGTH) throw invalidCursor();
  if (typeof id !== "string" || !UUID_PATTERN.test(id)) throw invalidCursor();
  return { category, name, id };
}

export function parseItemPageQuery(url: URL): ItemPageQuery {
  const rawLimit = url.searchParams.get("limit");
  let limit = ITEM_PAGE_DEFAULT_LIMIT;
  if (rawLimit !== null && rawLimit !== "") {
    if (!/^\d{1,4}$/.test(rawLimit) || Number(rawLimit) < 1) {
      throw new DataError(400, "Choose a valid number of items to show.");
    }
    limit = Math.min(Number(rawLimit), ITEM_PAGE_MAX_LIMIT);
  }

  const query = (url.searchParams.get("q") ?? "").trim();
  if (query.length > ITEM_SEARCH_MAX_LENGTH) {
    throw new DataError(400, "Search text is too long.");
  }

  const rawCursor = url.searchParams.get("cursor");
  return {
    limit,
    query,
    cursor: rawCursor ? decodeItemCursor(rawCursor) : null,
  };
}
