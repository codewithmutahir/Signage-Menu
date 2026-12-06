import { DataError } from "@/lib/data/errors";

export type PlaylistSummary = {
  id: string;
  name: string;
  itemCount: number;
};

export type PlaylistPagePayload = {
  playlists: PlaylistSummary[];
  nextCursor: string | null;
};

export const PLAYLIST_PAGE_DEFAULT_LIMIT = 30;
export const PLAYLIST_PAGE_MAX_LIMIT = 100;
export const PLAYLIST_SEARCH_MAX_LENGTH = 80;

// Playlist names are saved trimmed and capped at 120 characters (see updatePlaylist).
const PLAYLIST_NAME_MAX_LENGTH = 120;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CURSOR_MAX_LENGTH = 400;

export type PlaylistCursor = {
  name: string;
  id: string;
};

export type PlaylistPageQuery = {
  limit: number;
  query: string;
  cursor: PlaylistCursor | null;
};

const invalidCursor = () => new DataError(400, "That page link is no longer valid. Reload the playlists.");

/** Sort key is (name, id); the cursor carries exactly those two values. */
export function encodePlaylistCursor(cursor: PlaylistCursor): string {
  return Buffer.from(JSON.stringify([cursor.name, cursor.id]), "utf8").toString("base64url");
}

/**
 * Strict decode: the cursor comes from the client, so every field is checked by type,
 * length and format before it reaches the RPC.
 */
export function decodePlaylistCursor(raw: string): PlaylistCursor {
  if (raw.length > CURSOR_MAX_LENGTH || !/^[A-Za-z0-9_-]+$/.test(raw)) throw invalidCursor();
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    throw invalidCursor();
  }
  if (!Array.isArray(parsed) || parsed.length !== 2) throw invalidCursor();
  const [name, id] = parsed as unknown[];
  if (typeof name !== "string" || name.length === 0 || name.length > PLAYLIST_NAME_MAX_LENGTH) throw invalidCursor();
  if (typeof id !== "string" || !UUID_PATTERN.test(id)) throw invalidCursor();
  return { name, id };
}

export function parsePlaylistPageQuery(url: URL): PlaylistPageQuery {
  const rawLimit = url.searchParams.get("limit");
  let limit = PLAYLIST_PAGE_DEFAULT_LIMIT;
  if (rawLimit !== null && rawLimit !== "") {
    if (!/^\d{1,4}$/.test(rawLimit) || Number(rawLimit) < 1) {
      throw new DataError(400, "Choose a valid number of playlists to show.");
    }
    limit = Math.min(Number(rawLimit), PLAYLIST_PAGE_MAX_LIMIT);
  }

  const query = (url.searchParams.get("q") ?? "").trim();
  if (query.length > PLAYLIST_SEARCH_MAX_LENGTH) {
    throw new DataError(400, "Search text is too long.");
  }

  const rawCursor = url.searchParams.get("cursor");
  return {
    limit,
    query,
    cursor: rawCursor ? decodePlaylistCursor(rawCursor) : null,
  };
}
