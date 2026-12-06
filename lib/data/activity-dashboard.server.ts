import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { PageQuery } from "@/lib/api/http";
import { throwDatabaseError } from "@/lib/data/errors";
import { listItems, listScreens } from "@/lib/data/catalog.server";
import { listPlaylists } from "@/lib/data/playlists.server";
import { listScheduleForOrg } from "@/lib/data/schedule.server";
import { screenPresence } from "@/lib/menu/format";
import { nowPlayingName } from "@/lib/menu/schedule";
import type { ActivityDashboard, OrgAlertSettings } from "@/lib/menu/types";

const FULL_PAGE: PageQuery = { limit: 1000, offset: 0 };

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

export async function loadActivityDashboard(supabase: SupabaseClient, organizationId: string): Promise<ActivityDashboard> {
  const [screensPage, itemsPage, playlists, schedules, settings] = await Promise.all([
    listScreens(supabase, FULL_PAGE),
    listItems(supabase, FULL_PAGE),
    listPlaylists(supabase, organizationId).catch(() => []),
    listScheduleForOrg(supabase, organizationId).catch(() => new Map()),
    loadOrgSettings(supabase, organizationId),
  ]);

  const now = Date.now();
  const screens = screensPage.items.map((screen) => {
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
  if (settings.sold) {
    const sold = itemsPage.items.filter((item) => !item.available);
    if (sold.length > 0) {
      alerts.push({ kind: "info", message: `Sold out: ${sold.map((item) => item.name).join(", ")}.` });
    }
  }

  const { data: logRows } = await supabase
    .from("activity_log")
    .select("id, what, created_at, user_id")
    .eq("org_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(15);

  const recent = (Array.isArray(logRows) ? logRows : []).map((row, index) => ({
    id: typeof row.id === "string" ? row.id : `log-${index}`,
    what: typeof row.what === "string" ? row.what : "",
    who: "Team",
    at: typeof row.created_at === "string" ? row.created_at : new Date().toISOString(),
  }));

  return {
    stats: {
      screens: screens.length,
      online: screens.filter((screen) => screen.status === "on").length,
      offline: screens.filter((screen) => screen.status === "off").length,
      notPaired: screens.filter((screen) => screen.status === "np").length,
    },
    alerts,
    screens,
    recent,
    settings,
  };
}
