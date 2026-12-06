import "server-only";

import { getSessionState } from "@/lib/auth/session";
import { listItems, listScreens, listTemplates } from "@/lib/data/catalog.server";
import { DataError } from "@/lib/data/errors";
import { filterScreensForMember } from "@/lib/data/membership";
import { loadMembership, requireUser } from "@/lib/data/members";
import type { MenuItem, ScreenRecord, SessionResponse, TemplateRecord } from "@/lib/menu/types";

const FIRST_PAGE = { limit: 1000, offset: 0 };

export type DashboardInitial = {
  session: SessionResponse;
  screens: ScreenRecord[];
  items: MenuItem[];
  templates: TemplateRecord[];
  loadError: string | null;
};

export async function loadDashboard(): Promise<DashboardInitial> {
  const session = await getSessionState();
  if (session.status !== "ready") {
    return { session, screens: [], items: [], templates: [], loadError: null };
  }
  try {
    const { supabase, userId } = await requireUser();
    const membership = await loadMembership(supabase, userId);
    const [screens, items, templates] = await Promise.all([
      listScreens(supabase, FIRST_PAGE),
      listItems(supabase, FIRST_PAGE),
      listTemplates(supabase, FIRST_PAGE),
    ]);
    const truncated = [screens, items, templates].some((result) => result.page.total > result.items.length);
    return {
      session,
      screens: membership ? filterScreensForMember(screens.items, membership) : screens.items,
      items: items.items,
      templates: templates.items,
      loadError: truncated ? "Some records were not loaded because the list is larger than 1000." : null,
    };
  } catch (error) {
    console.error(error);
    return {
      session,
      screens: [],
      items: [],
      templates: [],
      loadError: error instanceof DataError ? error.message : "Could not load your menu data.",
    };
  }
}
