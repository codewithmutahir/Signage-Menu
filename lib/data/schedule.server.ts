import "server-only";

import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import { DataError, throwDatabaseError } from "@/lib/data/errors";
import { recordActivity } from "@/lib/data/activity.server";
import type { ScheduleRule } from "@/lib/menu/schedule";
import type { ScheduleRuleRecord } from "@/lib/menu/types";

function parseRule(value: unknown): ScheduleRuleRecord | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.playlist_id !== "string") return null;
  const days = Array.isArray(row.days)
    ? row.days.filter((day): day is number => typeof day === "number" && day >= 0 && day <= 6)
    : [];
  return {
    id: row.id,
    days,
    from: typeof row.time_from === "string" ? row.time_from : "09:00",
    to: typeof row.time_to === "string" ? row.time_to : "17:00",
    playlistId: row.playlist_id,
  };
}

export async function listScheduleForOrg(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<Map<string, ScheduleRule[]>> {
  const { data: screens, error: screensError } = await supabase.from("screens").select("id").eq("org_id", organizationId);
  throwDatabaseError(screensError, "Could not load the schedule.");
  const ids = (Array.isArray(screens) ? screens : []).flatMap((row) => (typeof row.id === "string" ? [row.id] : []));
  const map = new Map<string, ScheduleRule[]>();
  for (const id of ids) map.set(id, []);
  if (ids.length === 0) return map;

  const { data, error } = await supabase
    .from("schedule_rules")
    .select("id, screen_id, days, time_from, time_to, playlist_id, position")
    .in("screen_id", ids)
    .order("position", { ascending: true });
  throwDatabaseError(error, "Could not load the schedule.");
  for (const row of Array.isArray(data) ? data : []) {
    if (!row || typeof row.screen_id !== "string") continue;
    const parsed = parseRule(row);
    if (!parsed) continue;
    const list = map.get(row.screen_id) ?? [];
    list.push(parsed);
    map.set(row.screen_id, list);
  }
  return map;
}

/** Rules for many screens in two queries. Ids outside the organization are silently dropped. */
export async function listScheduleForScreens(
  supabase: SupabaseClient,
  organizationId: string,
  screenIds: string[],
): Promise<Record<string, ScheduleRuleRecord[]>> {
  const result: Record<string, ScheduleRuleRecord[]> = {};
  if (screenIds.length === 0) return result;
  const { data: screens, error: screensError } = await supabase
    .from("screens")
    .select("id")
    .eq("org_id", organizationId)
    .in("id", screenIds);
  throwDatabaseError(screensError, "Could not load the schedule.");
  const ids = (Array.isArray(screens) ? screens : []).flatMap((row) => (typeof row.id === "string" ? [row.id] : []));
  for (const id of ids) result[id] = [];
  if (ids.length === 0) return result;

  const { data, error } = await supabase
    .from("schedule_rules")
    .select("id, screen_id, days, time_from, time_to, playlist_id, position")
    .in("screen_id", ids)
    .order("position", { ascending: true });
  throwDatabaseError(error, "Could not load the schedule.");
  for (const row of Array.isArray(data) ? data : []) {
    if (!row || typeof row.screen_id !== "string" || !(row.screen_id in result)) continue;
    const parsed = parseRule(row);
    if (parsed) result[row.screen_id].push(parsed);
  }
  return result;
}

export async function listScheduleForScreen(
  supabase: SupabaseClient,
  organizationId: string,
  screenId: string,
): Promise<ScheduleRuleRecord[]> {
  const owned = await supabase.from("screens").select("id").eq("id", screenId).eq("org_id", organizationId).maybeSingle();
  throwDatabaseError(owned.error, "Could not load the schedule.");
  if (!owned.data) throw new DataError(404, "Screen not found.");
  const { data, error } = await supabase
    .from("schedule_rules")
    .select("id, days, time_from, time_to, playlist_id, position")
    .eq("screen_id", screenId)
    .order("position", { ascending: true });
  throwDatabaseError(error, "Could not load the schedule.");
  return (Array.isArray(data) ? data : []).flatMap((row) => {
    const parsed = parseRule(row);
    return parsed ? [parsed] : [];
  });
}

export async function replaceScheduleForScreen(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  screenId: string,
  rules: Array<{ days: number[]; from: string; to: string; playlistId: string }>,
): Promise<ScheduleRuleRecord[]> {
  const owned = await supabase.from("screens").select("id").eq("id", screenId).eq("org_id", organizationId).maybeSingle();
  throwDatabaseError(owned.error, "Could not save the schedule.");
  if (!owned.data) throw new DataError(404, "Screen not found.");

  const { error: clearError } = await supabase.from("schedule_rules").delete().eq("screen_id", screenId);
  throwDatabaseError(clearError, "Could not save the schedule.");

  if (rules.length > 0) {
    // Live DB keeps org_id NOT NULL on schedule_rules (older schema); always set it.
    const rows = rules.map((rule, index) => ({
      id: randomUUID(),
      org_id: organizationId,
      screen_id: screenId,
      days: rule.days.filter((day) => day >= 0 && day <= 6),
      time_from: rule.from,
      time_to: rule.to,
      playlist_id: rule.playlistId,
      position: index,
    }));
    const { error } = await supabase.from("schedule_rules").insert(rows);
    throwDatabaseError(error, "Could not save the schedule.");
  }

  await recordActivity(supabase, organizationId, userId, "Added a schedule rule");
  return listScheduleForScreen(supabase, organizationId, screenId);
}
