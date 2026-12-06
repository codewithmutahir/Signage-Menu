import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { canEditRole, canManageTeam } from "@/lib/auth/roles";
import { loadMembership } from "@/lib/data/members";
import { claimTeamInvite } from "@/lib/data/team.server";
import type { SessionResponse } from "@/lib/menu/types";
import { createClient } from "@/lib/supabase/server";

export async function sessionFromClient(supabase: SupabaseClient): Promise<SessionResponse> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { status: "signed-out" };
  let membership = await loadMembership(supabase, data.user.id);
  if (!membership) {
    // Invites can be claimed without email delivery: matching signed-in email is enough.
    const claimed = await claimTeamInvite(supabase);
    if (claimed) membership = await loadMembership(supabase, data.user.id);
  }
  if (!membership) return { status: "needs-organization", email: data.user.email ?? "" };
  return {
    status: "ready",
    email: data.user.email ?? "",
    organizationName: membership.organizationName,
    canEdit: canEditRole(membership.role),
    canManageTeam: canManageTeam(membership.role),
    role: membership.role,
    locationScope: membership.locationScope,
  };
}

export async function getSessionState(): Promise<SessionResponse> {
  return sessionFromClient(await createClient());
}
