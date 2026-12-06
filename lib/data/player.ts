import "server-only";

import { isRecord } from "@/lib/api/http";
import { DataError, throwDatabaseError } from "@/lib/data/errors";
import { readItemImages } from "@/lib/images/item-image-store";
import { versionWithImages } from "@/lib/menu/item-image";
import { interpretPairingPoll, parsePlayerContent } from "@/lib/menu/player-content";
import { readZoneList } from "@/lib/menu/design";
import type { PairingPoll, PlayerContent, PlayerPlaylistFrame, PlaylistTransition } from "@/lib/menu/types";
import { createAnonClient } from "@/lib/supabase/anon";

export async function requestPairingCode(): Promise<{ code: string; secret: string }> {
  const supabase = createAnonClient();
  const { data, error } = await supabase.rpc("request_pairing_code");
  throwDatabaseError(error, "Could not create a pairing code.");
  if (!isRecord(data) || typeof data.code !== "string" || typeof data.secret !== "string" || !data.code || !data.secret) {
    throw new DataError(502, "Pairing did not return a code.");
  }
  return { code: data.code, secret: data.secret };
}

export async function pollPairing(code: string, secret: string): Promise<PairingPoll> {
  const supabase = createAnonClient();
  const { data, error } = await supabase.rpc("poll_pairing", { p_code: code, p_secret: secret });
  throwDatabaseError(error, "Could not check the pairing code.");
  return interpretPairingPoll(data);
}

function parsePlaybackFrames(value: unknown): PlayerPlaylistFrame[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.name !== "string") return [];
    const duration = typeof entry.durationSec === "number" ? entry.durationSec : Number(entry.durationSec);
    const transition: PlaylistTransition =
      entry.transition === "slide" || entry.transition === "none" ? entry.transition : "fade";
    return [
      {
        screenId: typeof entry.screenId === "string" ? entry.screenId : "",
        name: entry.name,
        orientation: entry.orientation === "portrait" ? "portrait" : "landscape",
        zones: readZoneList(entry.zones),
        durationSec: Number.isFinite(duration) ? Math.min(600, Math.max(2, Math.trunc(duration))) : 10,
        transition,
      },
    ];
  });
}

export async function loadScreenContent(token: string): Promise<PlayerContent | null> {
  const supabase = createAnonClient();
  const { data, error } = await supabase.rpc("get_screen_content", { p_token: token });
  throwDatabaseError(error, "Could not load this screen.");
  if (data === null) return null;
  const content = parsePlayerContent(data);
  if (!content) throw new DataError(502, "The screen content could not be read.");
  const imageMap = await readItemImages(
    supabase,
    content.items.map((item) => item.id),
  );
  const items = content.items.map((item) => {
    const image = imageMap.get(item.id);
    return image ? { ...item, image } : item;
  });
  let next: PlayerContent = {
    ...content,
    mode: content.mode ?? "design",
    items,
    version: versionWithImages(content.version, items),
  };

  const playback = await supabase.rpc("get_screen_playback", { p_token: token });
  if (playback.error) console.error(playback.error.message);
  if (!playback.error && isRecord(playback.data) && playback.data.mode === "playlist") {
    const frames = parsePlaybackFrames(playback.data.frames);
    if (frames.length > 0) {
      const first = frames[0];
      next = {
        ...next,
        mode: "playlist",
        screen: {
          id: typeof playback.data.screenId === "string" ? playback.data.screenId : next.screen.id,
          name: first.name,
          orientation: first.orientation,
          zones: first.zones,
        },
        playlist: {
          id: typeof playback.data.playlistId === "string" ? playback.data.playlistId : "playlist",
          frames,
        },
        version: `${String(next.version)}:pl:${typeof playback.data.playlistId === "string" ? playback.data.playlistId : "x"}:${frames.length}`,
      };
    }
  }

  return next;
}
