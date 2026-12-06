export type MemberRole = "owner" | "admin" | "editor" | "viewer";

export function isMembershipRole(value: unknown): value is MemberRole {
  return value === "owner" || value === "admin" || value === "editor" || value === "viewer";
}

export function normalizeRole(role: string | null | undefined): MemberRole {
  if (isMembershipRole(role)) return role;
  return "viewer";
}

export function canEditRole(role: string | null | undefined): boolean {
  const normalized = normalizeRole(role);
  return normalized === "owner" || normalized === "admin" || normalized === "editor";
}

export function canManageTeam(role: string | null | undefined): boolean {
  return normalizeRole(role) === "owner";
}

export function locationScopeAllows(scope: string | null | undefined, place: string | null | undefined): boolean {
  const normalizedScope = (scope ?? "all").trim() || "all";
  if (normalizedScope === "all") return true;
  return normalizedScope === (place ?? "").trim();
}
