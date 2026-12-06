export function formatPrice(price: number): string {
  return `$${Number(price).toFixed(2)}`;
}

export function formatTimeAgo(elapsedMs: number): string {
  const minutes = Math.round(elapsedMs / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} h ago`;
  return `${Math.round(minutes / 1440)} d ago`;
}

export type ScreenPresence = {
  kind: "np" | "on" | "off";
  label: string;
  detail: string;
};

// A screen counts as online only if it reported in the last 5 minutes.
// Shared with the screens view and the activity count query so they never disagree.
export const ONLINE_WINDOW_MS = 5 * 60_000;

export function screenPresence(lastSeen: string | null, now = Date.now()): ScreenPresence {
  if (!lastSeen) return { kind: "np", label: "Not paired", detail: "" };
  const seenAt = new Date(lastSeen).getTime();
  if (Number.isNaN(seenAt)) return { kind: "off", label: "Offline", detail: "" };
  const elapsed = now - seenAt;
  const isOnline = elapsed < ONLINE_WINDOW_MS;
  return {
    kind: isOnline ? "on" : "off",
    label: isOnline ? "Online" : "Offline",
    detail: `${isOnline ? "Seen" : "Last seen"} ${formatTimeAgo(elapsed)}`,
  };
}
