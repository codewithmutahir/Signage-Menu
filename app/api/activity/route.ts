import { apiOk, withRoute } from "@/lib/api/http";
import { loadActivityDashboard } from "@/lib/data/activity-dashboard.server";
import { requireMember } from "@/lib/data/members";

export const GET = withRoute(async () => {
  const { supabase, membership } = await requireMember();
  const dashboard = await loadActivityDashboard(supabase, membership.organizationId, membership.locationScope);
  return apiOk(dashboard);
});
