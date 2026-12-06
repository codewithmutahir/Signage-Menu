import { apiOk, withRoute } from "@/lib/api/http";
import { locationScopeAllows } from "@/lib/auth/roles";
import { loadActivityDashboard } from "@/lib/data/activity-dashboard.server";
import { requireMember } from "@/lib/data/members";

export const GET = withRoute(async () => {
  const { supabase, membership } = await requireMember();
  const dashboard = await loadActivityDashboard(supabase, membership.organizationId);
  const screens = dashboard.screens.filter((screen) =>
    locationScopeAllows(membership.locationScope, screen.place === "No location" ? "" : screen.place),
  );
  return apiOk({
    ...dashboard,
    screens,
    stats: {
      screens: screens.length,
      online: screens.filter((screen) => screen.status === "on").length,
      offline: screens.filter((screen) => screen.status === "off").length,
      notPaired: screens.filter((screen) => screen.status === "np").length,
    },
  });
});
