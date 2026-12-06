import "server-only";

import { createHash, randomBytes } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import { DataError, throwDatabaseError } from "@/lib/data/errors";
import { recordActivity } from "@/lib/data/activity.server";
import { isMembershipRole, normalizeRole, type MemberRole } from "@/lib/auth/roles";
import type { TeamInviteRecord, TeamMemberRecord } from "@/lib/menu/types";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Simple cap so a huge org cannot make one GET return unbounded rows.
const TEAM_LIST_LIMIT = 100;

export async function listTeamMembers(supabase: SupabaseClient, organizationId: string): Promise<TeamMemberRecord[]> {
  const withScope = await supabase
    .from("memberships")
    .select("user_id, role, location_scope")
    .eq("org_id", organizationId)
    .limit(TEAM_LIST_LIMIT);
  const result = withScope.error
    ? await supabase.from("memberships").select("user_id, role").eq("org_id", organizationId).limit(TEAM_LIST_LIMIT)
    : withScope;
  throwDatabaseError(result.error, "Could not load team members.");

  return (Array.isArray(result.data) ? result.data : []).flatMap((row) => {
    if (!row || typeof row.user_id !== "string") return [];
    const role = normalizeRole(typeof row.role === "string" ? row.role : "viewer");
    const scope =
      "location_scope" in row && typeof row.location_scope === "string" && row.location_scope.trim()
        ? row.location_scope
        : "all";
    return [
      {
        userId: row.user_id,
        email: "",
        name: role === "owner" ? "Owner" : "Member",
        role,
        locationScope: scope,
      },
    ];
  });
}

export async function listTeamInvites(supabase: SupabaseClient, organizationId: string): Promise<TeamInviteRecord[]> {
  const { data, error } = await supabase
    .from("team_invites")
    .select("id, email, role, location_scope, expires_at")
    .eq("org_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(TEAM_LIST_LIMIT);
  if (error) return [];
  return (Array.isArray(data) ? data : []).flatMap((row) => {
    if (!row || typeof row.id !== "string" || typeof row.email !== "string") return [];
    const role = isMembershipRole(row.role) ? row.role : "viewer";
    return [
      {
        id: row.id,
        email: row.email,
        role,
        locationScope: typeof row.location_scope === "string" && row.location_scope ? row.location_scope : "all",
        expiresAt: typeof row.expires_at === "string" ? row.expires_at : new Date().toISOString(),
      },
    ];
  });
}

export async function inviteTeamMember(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  input: { email: string; role: MemberRole; locationScope: string },
): Promise<{ members: TeamMemberRecord[]; invites: TeamInviteRecord[]; inviteToken: string }> {
  const email = input.email.trim().toLowerCase();
  if (!email || !email.includes("@")) throw new DataError(400, "Enter a valid email address.");
  const role = isMembershipRole(input.role) ? input.role : "viewer";
  if (role === "owner") throw new DataError(400, "Invite someone as admin instead of owner.");
  const locationScope = (input.locationScope || "all").trim().slice(0, 120) || "all";

  const token = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await supabase.from("team_invites").insert({
    org_id: organizationId,
    email,
    role,
    location_scope: locationScope,
    token_hash: hashToken(token),
    expires_at: expiresAt,
  });
  throwDatabaseError(error, "Could not create the invite.");
  await recordActivity(supabase, organizationId, userId, `Invited ${email}`);

  const [members, invites] = await Promise.all([
    listTeamMembers(supabase, organizationId),
    listTeamInvites(supabase, organizationId),
  ]);
  return { members, invites, inviteToken: token };
}

export async function updateTeamMember(
  supabase: SupabaseClient,
  organizationId: string,
  actorUserId: string,
  targetUserId: string,
  patch: { role?: MemberRole; locationScope?: string },
): Promise<TeamMemberRecord[]> {
  if (targetUserId === actorUserId && patch.role && patch.role !== "owner") {
    throw new DataError(400, "You cannot demote yourself.");
  }
  const update: Record<string, string> = {};
  if (patch.role) {
    if (!isMembershipRole(patch.role)) throw new DataError(400, "Invalid role.");
    update.role = patch.role;
  }
  if (typeof patch.locationScope === "string") {
    update.location_scope = patch.locationScope.trim().slice(0, 120) || "all";
  }
  if (Object.keys(update).length === 0) throw new DataError(400, "Nothing to update.");

  const { data, error } = await supabase
    .from("memberships")
    .update(update)
    .eq("org_id", organizationId)
    .eq("user_id", targetUserId)
    .select("user_id");
  throwDatabaseError(error, "Could not update the member.");
  if (!Array.isArray(data) || data.length === 0) throw new DataError(404, "Member not found.");
  await recordActivity(supabase, organizationId, actorUserId, "Updated a team member");
  return listTeamMembers(supabase, organizationId);
}

export async function removeTeamMember(
  supabase: SupabaseClient,
  organizationId: string,
  actorUserId: string,
  targetUserId: string,
): Promise<TeamMemberRecord[]> {
  if (targetUserId === actorUserId) throw new DataError(400, "You cannot remove yourself.");
  const { data, error } = await supabase
    .from("memberships")
    .delete()
    .eq("org_id", organizationId)
    .eq("user_id", targetUserId)
    .select("user_id");
  throwDatabaseError(error, "Could not delete the member.");
  if (!Array.isArray(data) || data.length === 0) throw new DataError(404, "Member not found.");
  await recordActivity(supabase, organizationId, actorUserId, "Removed a team member");
  return listTeamMembers(supabase, organizationId);
}

/** Claim a pending invite for the signed-in user's email (no email delivery required). */
export async function claimTeamInvite(supabase: SupabaseClient): Promise<boolean> {
  const { data, error } = await supabase.rpc("claim_team_invite");
  if (error) {
    // Older projects may not have the RPC yet; ignore so sign-in still works.
    if (/could not find|PGRST202|404/i.test(error.message)) return false;
    throwDatabaseError(error, "Could not join with that invite.");
  }
  if (!data || typeof data !== "object") return false;
  return (data as { claimed?: unknown }).claimed === true;
}

/** Accept a one-time invite token returned when the owner created the invite. */
export async function acceptTeamInvite(supabase: SupabaseClient, token: string): Promise<boolean> {
  const trimmed = token.trim();
  if (!trimmed) throw new DataError(400, "Invite token required.");
  const { data, error } = await supabase.rpc("accept_team_invite", { p_token: trimmed });
  throwDatabaseError(error, "Could not accept that invite.");
  if (!data || typeof data !== "object") return false;
  return (data as { claimed?: unknown }).claimed === true;
}
