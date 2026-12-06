export type ScheduleRule = {
  id: string;
  days: number[];
  from: string;
  to: string;
  playlistId: string;
};

export type PlaylistSummary = {
  id: string;
  name: string;
};

/** Normalize HTML time values (`11:00` or `11:00:00`) to `HH:MM`. */
export function normalizeScheduleTime(value: string): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) return "00:00";
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || hour > 23 || minute > 59) return "00:00";
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function ruleMatches(rule: Pick<ScheduleRule, "days" | "from" | "to">, at = new Date()): boolean {
  const day = at.getDay();
  if (!rule.days.includes(day)) return false;
  const hm = `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
  const from = normalizeScheduleTime(rule.from);
  const to = normalizeScheduleTime(rule.to);
  if (from <= to) return hm >= from && hm < to;
  return hm >= from || hm < to;
}

export function resolvePlaylistId(
  rules: readonly ScheduleRule[],
  defaultPlaylistId: string | null | undefined,
  at = new Date(),
): string | null {
  const match = rules.find((rule) => ruleMatches(rule, at));
  if (match) return match.playlistId;
  return defaultPlaylistId ?? null;
}

export function nowPlayingName(
  rules: readonly ScheduleRule[],
  defaultPlaylistId: string | null | undefined,
  playlists: readonly PlaylistSummary[],
  at = new Date(),
): string {
  const playlistId = resolvePlaylistId(rules, defaultPlaylistId, at);
  if (!playlistId) return "Its own design";
  return playlists.find((playlist) => playlist.id === playlistId)?.name ?? "Its own design";
}
