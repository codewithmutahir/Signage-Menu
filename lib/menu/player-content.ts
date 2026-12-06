import { isRecord } from "@/lib/api/http";
import { readZoneList } from "@/lib/menu/design";
import { parseItemImage } from "@/lib/menu/item-image";
import type { PairingPoll, PlayerContent, PlayerItem, PlayerPlaylistFrame, PlaylistTransition } from "@/lib/menu/types";

function parsePlayerItem(value: unknown, index: number): PlayerItem | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.name !== "string") return null;
  const price = typeof row.price === "number" ? row.price : Number(row.price);
  return {
    id: typeof row.id === "string" ? row.id : `item-${index}`,
    name: row.name,
    price: Number.isFinite(price) ? price : 0,
    category: typeof row.category === "string" ? row.category : "",
    available: Boolean(row.available),
    image: parseItemImage(row.image),
  };
}

function parseTransition(value: unknown): PlaylistTransition {
  return value === "slide" || value === "none" ? value : "fade";
}

export function parsePlaylistFrame(value: unknown): PlayerPlaylistFrame | null {
  if (!isRecord(value) || typeof value.name !== "string") return null;
  const duration = typeof value.durationSec === "number" ? value.durationSec : Number(value.durationSec);
  return {
    screenId: typeof value.screenId === "string" ? value.screenId : "",
    name: value.name,
    orientation: value.orientation === "portrait" ? "portrait" : "landscape",
    zones: readZoneList(value.zones),
    durationSec: Number.isFinite(duration) ? Math.min(600, Math.max(2, Math.trunc(duration))) : 10,
    transition: parseTransition(value.transition),
  };
}

function parseFrames(value: unknown): PlayerPlaylistFrame[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((frame) => {
    const parsed = parsePlaylistFrame(frame);
    return parsed ? [parsed] : [];
  });
}

export function parsePlayerContent(value: unknown): PlayerContent | null {
  if (!isRecord(value) || !isRecord(value.screen)) return null;
  const screen = value.screen;
  if (typeof screen.name !== "string") return null;
  const items = Array.isArray(value.items)
    ? value.items.flatMap((item, index) => {
        const parsed = parsePlayerItem(item, index);
        return parsed ? [parsed] : [];
      })
    : [];
  const version = typeof value.version === "number" || typeof value.version === "string" ? value.version : null;
  const mode = value.mode === "playlist" ? "playlist" : "design";

  let playlist: PlayerContent["playlist"];
  if (isRecord(value.playlist) && typeof value.playlist.id === "string") {
    const frames = parseFrames(value.playlist.frames);
    if (frames.length > 0) playlist = { id: value.playlist.id, frames };
  } else if (mode === "playlist" && typeof value.playlistId === "string") {
    const frames = parseFrames(value.frames);
    if (frames.length > 0) playlist = { id: value.playlistId, frames };
  }

  return {
    version,
    mode: playlist ? "playlist" : "design",
    screen: {
      id: typeof screen.id === "string" ? screen.id : undefined,
      name: screen.name,
      orientation: screen.orientation === "portrait" ? "portrait" : "landscape",
      zones: readZoneList(screen.zones),
    },
    items,
    playlist,
  };
}

export function interpretPairingPoll(data: unknown): PairingPoll {
  if (!isRecord(data)) return { status: "pending" };
  if (data.status === "expired") return { status: "expired" };
  if (data.status === "paired" && typeof data.token === "string" && data.token.length > 0 && data.token.length <= 500) {
    return { status: "paired", token: data.token };
  }
  return { status: "pending" };
}
