import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { DataError } from "@/lib/data/errors";
import { filterScreensForMember, parseMembership, type Membership } from "@/lib/data/membership";
import { canEditRole, canManageTeam, locationScopeAllows } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

export type { Membership };
export { filterScreensForMember };

export type MemberContext = {
  supabase: SupabaseClient;
  userId: string;
  email: string;
  membership: Membership;
};

export async function loadMembership(supabase: SupabaseClient, userId: string): Promise<Membership | null> {
  const withScope = await supabase
    .from("memberships")
    .select("org_id, role, location_scope, organizations(name)")
    .eq("user_id", userId)
    .limit(1);
  if (!withScope.error) {
    const rows = Array.isArray(withScope.data) ? withScope.data : [];
    return rows.length > 0 ? parseMembership(rows[0]) : null;
  }
  // Before the surfaces migration, location_scope does not exist yet.
  const legacy = await supabase
    .from("memberships")
    .select("org_id, role, organizations(name)")
    .eq("user_id", userId)
    .limit(1);
  if (legacy.error) throw new DataError(400, legacy.error.message.slice(0, 300));
  const rows = Array.isArray(legacy.data) ? legacy.data : [];
  return rows.length > 0 ? parseMembership(rows[0]) : null;
}

export async function requireUser(): Promise<{ supabase: SupabaseClient; userId: string; email: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new DataError(401, "Sign in required.");
  return { supabase, userId: data.user.id, email: data.user.email ?? "" };
}

export async function requireMember(): Promise<MemberContext> {
  const { supabase, userId, email } = await requireUser();
  const membership = await loadMembership(supabase, userId);
  if (!membership) throw new DataError(409, "Create a business before continuing.");
  return { supabase, userId, email, membership };
}

export async function requireEditor(): Promise<MemberContext> {
  const context = await requireMember();
  if (!canEditRole(context.membership.role)) {
    throw new DataError(403, "You do not have permission to change this menu.");
  }
  return context;
}

export async function requireOwner(): Promise<MemberContext> {
  const context = await requireMember();
  if (!canManageTeam(context.membership.role)) {
    throw new DataError(403, "Only the owner can manage the team.");
  }
  return context;
}

export function assertScreenPlaceAccess(membership: Membership, place: string): void {
  if (!locationScopeAllows(membership.locationScope, place)) {
    throw new DataError(403, "You do not have access to screens at that location.");
  }
}
