import { locationScopeAllows } from "@/lib/auth/roles";
import type { ScreenRecord } from "@/lib/menu/types";

export type Membership = {
  organizationId: string;
  organizationName: string;
  role: string;
  locationScope: string;
};

export function filterScreensForMember(screens: ScreenRecord[], membership: Membership): ScreenRecord[] {
  return screens.filter((screen) => locationScopeAllows(membership.locationScope, screen.place));
}

function organizationName(value: unknown): string | null {
  if (Array.isArray(value)) return organizationName(value[0]);
  if (!value || typeof value !== "object" || !("name" in value)) return null;
  const name = (value as { name: unknown }).name;
  return typeof name === "string" && name.trim() ? name : null;
}

export function parseMembership(value: unknown): Membership | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.org_id !== "string" || typeof row.role !== "string") return null;
  return {
    organizationId: row.org_id,
    role: row.role,
    organizationName: organizationName(row.organizations) ?? "Your business",
    locationScope: typeof row.location_scope === "string" && row.location_scope.trim() ? row.location_scope : "all",
  };
}
