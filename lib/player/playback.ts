import type { PairingPoll, PlayerContent } from "@/lib/menu/types";

export type PlaybackState = {
  version: PlayerContent["version"] | undefined;
  hasBoard: boolean;
};

export type ContentResult = { ok: true; content: PlayerContent | null } | { ok: false };

export type ContentDecision =
  | { type: "ignore" }
  | { type: "unpair" }
  | { type: "offline" }
  | { type: "unchanged" }
  | { type: "show"; content: PlayerContent };

export type PollResult = {
  status: PairingPoll["status"];
  token?: string;
};

export type PollDecision =
  | { type: "ignore" }
  | { type: "pending" }
  | { type: "expired" }
  | { type: "paired"; token: string };

export function decideContent(state: PlaybackState, result: ContentResult, isCurrent: boolean): ContentDecision {
  if (!isCurrent) return { type: "ignore" };
  if (!result.ok) return state.hasBoard ? { type: "offline" } : { type: "ignore" };
  if (result.content === null) return { type: "unpair" };
  if (state.version !== undefined && state.version === result.content.version) return { type: "unchanged" };
  return { type: "show", content: result.content };
}

export function applyShownContent(content: PlayerContent): PlaybackState {
  const playlistFrames = content.mode === "playlist" ? content.playlist?.frames.length ?? 0 : 0;
  return {
    version: content.version,
    hasBoard: content.screen.zones.length > 0 || playlistFrames > 0,
  };
}

export function decidePoll(result: PollResult, isCurrent: boolean): PollDecision {
  if (!isCurrent) return { type: "ignore" };
  if (result.status === "expired") return { type: "expired" };
  if (result.status === "paired" && result.token) return { type: "paired", token: result.token };
  return { type: "pending" };
}

/** Releases a wake lock that resolved after the player effect had already cleaned up. */
export async function settleWakeLock<T extends { release: () => Promise<void> }>(
  lock: T,
  isCurrent: boolean,
): Promise<T | null> {
  if (isCurrent) return lock;
  await lock.release();
  return null;
}
