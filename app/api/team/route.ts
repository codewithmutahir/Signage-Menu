import { apiOk, assertAllowedKeys, clientAddress, enforceRateLimit, readJsonObject, withRoute } from "@/lib/api/http";
import { isUuid, requireEmail } from "@/lib/api/validation";
import { isMembershipRole, normalizeRole } from "@/lib/auth/roles";
import { DataError } from "@/lib/data/errors";
import { requireMember, requireOwner } from "@/lib/data/members";
import { inviteTeamMember, listTeamInvites, listTeamMembers, removeTeamMember, updateTeamMember } from "@/lib/data/team.server";

export const GET = withRoute(async () => {
  const { supabase, membership } = await requireMember();
  const [members, invites] = await Promise.all([
    listTeamMembers(supabase, membership.organizationId),
    listTeamInvites(supabase, membership.organizationId),
  ]);
  return apiOk({ members, invites });
});

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`team:${clientAddress(request)}`, 30, 10 * 60 * 1000);
  const { supabase, userId, membership } = await requireOwner();
  const body = await readJsonObject(request);
  assertAllowedKeys(body, ["email", "role", "locationScope"]);
  const role = typeof body.role === "string" ? normalizeRole(body.role) : "viewer";
  if (role === "owner") throw new DataError(400, "Invite someone as admin instead of owner.");
  return apiOk(
    await inviteTeamMember(supabase, membership.organizationId, userId, {
      email: requireEmail(body.email),
      role,
      locationScope: typeof body.locationScope === "string" ? body.locationScope : "all",
    }),
    201,
  );
});

export const PATCH = withRoute(async (request) => {
  await enforceRateLimit(`team:${clientAddress(request)}`, 60, 10 * 60 * 1000);
  const { supabase, userId, membership } = await requireOwner();
  const body = await readJsonObject(request);
  assertAllowedKeys(body, ["userId", "role", "locationScope"]);
  if (!isUuid(typeof body.userId === "string" ? body.userId : "")) {
    throw new DataError(400, "That member id is not valid.");
  }
  const patch: { role?: ReturnType<typeof normalizeRole>; locationScope?: string } = {};
  if ("role" in body) {
    if (!isMembershipRole(body.role)) throw new DataError(400, "Choose a valid role.");
    patch.role = body.role;
  }
  if ("locationScope" in body) {
    if (typeof body.locationScope !== "string") throw new DataError(400, "Choose a location scope.");
    patch.locationScope = body.locationScope;
  }
  return apiOk(await updateTeamMember(supabase, membership.organizationId, userId, body.userId as string, patch));
});

export const DELETE = withRoute(async (request) => {
  await enforceRateLimit(`team:${clientAddress(request)}`, 30, 10 * 60 * 1000);
  const { supabase, userId, membership } = await requireOwner();
  const url = new URL(request.url);
  const targetUserId = url.searchParams.get("userId") ?? "";
  if (!isUuid(targetUserId)) throw new DataError(400, "That member id is not valid.");
  return apiOk(await removeTeamMember(supabase, membership.organizationId, userId, targetUserId));
});
