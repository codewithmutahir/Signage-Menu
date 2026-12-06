import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { locationScopeAllows } from "@/lib/auth/roles";
import type { PageQuery } from "@/lib/api/http";
import { throwDatabaseError } from "@/lib/data/errors";
import { listScreens } from "@/lib/data/catalog.server";
import { listPlaylists } from "@/lib/data/playlists.server";
import { listScheduleForOrg } from "@/lib/data/schedule.server";
import { ONLINE_WINDOW_MS, screenPresence } from "@/lib/menu/format";
import { nowPlayingName } from "@/lib/menu/schedule";
import type { ActivityDashboard, OrgAlertSettings } from "@/lib/menu/types";

const FULL_PAGE: PageQuery = { limit: 1000, offset: 0 };

type ActivityStats = ActivityDashboard["stats"];

export async function loadOrgSettings(supabase: SupabaseClient, organizationId: string): Promise<OrgAlertSettings> {
  const { data, error } = await supabase
    .from("org_settings")
    .select("alert_offline, alert_empty, alert_sold")
    .eq("org_id", organizationId)
    .maybeSingle();
  if (error) {
    return { offline: true, empty: true, sold: false };
  }
  return {
    offline: data?.alert_offline !== false,
    empty: data?.alert_empty !== false,
    sold: Boolean(data?.alert_sold),
  };
}

export async function saveOrgSettings(
  supabase: SupabaseClient,
  organizationId: string,
  settings: OrgAlertSettings,
): Promise<OrgAlertSettings> {
  const { error } = await supabase.from("org_settings").upsert({
    org_id: organizationId,
    alert_offline: settings.offline,
    alert_empty: settings.empty,
    alert_sold: settings.sold,
  });
  throwDatabaseError(error, "Could not save alert settings.");
  return settings;
}

// Head-only counts in SQL. The scope filter mirrors locationScopeAllows():
// blank or "all" means every screen.
async function countScreenStats(
  supabase: SupabaseClient,
  locationScope: string,
  now: number,
): Promise<ActivityStats | null> {
  const scope = locationScope.trim();
  const cutoff = new Date(now - ONLINE_WINDOW_MS).toISOString();
  const scopedScreens = () => {
    const query = supabase.from("screens").select("id", { count: "exact", head: true });
    return scope && scope !== "all" ? query.eq("place", scope) : query;
  };
  const [total, online, offline, notPaired] = await Promise.all([
    scopedScreens(),
    scopedScreens().gt("last_seen", cutoff),
    scopedScreens().lte("last_seen", cutoff),
    scopedScreens().is("last_seen", null),
  ]);
  const failed = [total, online, offline, notPaired].find((result) => result.error);
  if (failed?.error) {
    console.error("Activity stats count failed", failed.error);
    return null;
  }
  return {
    screens: total.count ?? 0,
    online: online.count ?? 0,
    offline: offline.count ?? 0,
    notPaired: notPaired.count ?? 0,
  };
}

// Fallback when the count query fails: derive the same numbers from the list.
function statsFromScreens(screens: ActivityDashboard["screens"]): ActivityStats {
  return {
    screens: screens.length,
    online: screens.filter((screen) => screen.status === "on").length,
    offline: screens.filter((screen) => screen.status === "off").length,
    notPaired: screens.filter((screen) => screen.status === "np").length,
  };
}

async function loadSoldItemNames(supabase: SupabaseClient, organizationId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("items")
    .select("name")
    .eq("org_id", organizationId)
    .eq("available", false)
    .limit(FULL_PAGE.limit);
  throwDatabaseError(error, "Could not load menu items.");
  return (Array.isArray(data) ? data : []).flatMap((row) => (typeof row.name === "string" ? [row.name] : []));
}

export async function loadActivityDashboard(
  supabase: SupabaseClient,
  organizationId: string,
  locationScope: string,
): Promise<ActivityDashboard> {
  const now = Date.now();
  const [screensPage, soldNames, playlists, schedules, settings, countedStats, logResult] = await Promise.all([
    listScreens(supabase, FULL_PAGE),
    loadSoldItemNames(supabase, organizationId),
    listPlaylists(supabase, organizationId).catch(() => []),
    listScheduleForOrg(supabase, organizationId).catch(() => new Map()),
    loadOrgSettings(supabase, organizationId),
    countScreenStats(supabase, locationScope, now),
    supabase
      .from("activity_log")
      .select("id, what, created_at")
      .eq("org_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  const screens = screensPage.items
    .filter((screen) => locationScopeAllows(locationScope, screen.place))
    .map((screen) => {
      const presence = screenPresence(screen.lastSeen, now);
      const rules = schedules.get(screen.id) ?? [];
      return {
        id: screen.id,
        name: screen.name,
        place: screen.place || "No location",
        status: presence.kind === "on" ? "on" as const : presence.kind === "off" ? "off" as const : "np" as const,
        label: presence.label,
        detail: presence.detail ?? "",
        playing: nowPlayingName(rules, screen.defaultPlaylistId, playlists),
      };
    });

  const alerts: ActivityDashboard["alerts"] = [];
  for (const screen of screens) {
    if (settings.offline && screen.status === "off") {
      alerts.push({ kind: "bad", message: `${screen.name} is offline. ${screen.detail}`.trim() });
    }
    if (screen.status === "np") {
      alerts.push({ kind: "warn", message: `${screen.name} is not paired to a device yet.` });
    }
  }
  if (settings.empty) {
    for (const playlist of playlists) {
      if (playlist.items.length === 0) {
        alerts.push({ kind: "warn", message: `Playlist ${playlist.name} is empty.` });
      }
    }
  }
  if (settings.sold && soldNames.length > 0) {
    alerts.push({ kind: "info", message: `Sold out: ${soldNames.join(", ")}.` });
  }

  const logRows = logResult.data;
  const recent = (Array.isArray(logRows) ? logRows : []).map((row, index) => ({
    id: typeof row.id === "string" ? row.id : `log-${index}`,
    what: typeof row.what === "string" ? row.what : "",
    who: "Team",
    at: typeof row.created_at === "string" ? row.created_at : new Date().toISOString(),
  }));

  return {
    stats: countedStats ?? statsFromScreens(screens),
    alerts,
    screens,
    recent,
    settings,
  };
}
