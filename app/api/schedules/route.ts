import { apiOk, withRoute } from "@/lib/api/http";
import { isUuid } from "@/lib/api/validation";
import { DataError } from "@/lib/data/errors";
import { requireMember } from "@/lib/data/members";
import { listScheduleForScreens } from "@/lib/data/schedule.server";

// Keeps the query string short; the dashboard asks for one batch per view load.
const MAX_SCREENS_PER_REQUEST = 200;

export const GET = withRoute(async (request) => {
  const raw = new URL(request.url).searchParams.get("screenIds") ?? "";
  const screenIds = [...new Set(raw.split(",").map((id) => id.trim()).filter(Boolean))];
  if (screenIds.length > MAX_SCREENS_PER_REQUEST || !screenIds.every((id) => isUuid(id))) {
    throw new DataError(400, "Choose valid screens.");
  }
  const { supabase, membership } = await requireMember();
  const rules = await listScheduleForScreens(supabase, membership.organizationId, screenIds);
  return apiOk({ rules });
});
