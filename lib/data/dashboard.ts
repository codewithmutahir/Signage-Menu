import "server-only";

import { getSessionState } from "@/lib/auth/session";
import { FIRST_TEMPLATE_PAGE, listItems, listScreens, listTemplates } from "@/lib/data/catalog.server";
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
  /** Items have their own error so a failed item load does not hide screens or templates. */
  itemsError: string | null;
};

const ITEMS_LOAD_FALLBACK = "Could not load menu items.";

export async function loadDashboard(): Promise<DashboardInitial> {
  const session = await getSessionState();
  if (session.status !== "ready") {
    return { session, screens: [], items: [], templates: [], loadError: null, itemsError: null };
  }
  try {
    const { supabase, userId } = await requireUser();
    const membership = await loadMembership(supabase, userId);
    const [screens, itemsResult, templates] = await Promise.all([
      listScreens(supabase, FIRST_PAGE),
      listItems(supabase, FIRST_PAGE).then(
        (page) => ({ page, error: null }),
        (error: unknown) => {
          console.error(error);
          return { page: null, error: error instanceof DataError ? error.message : ITEMS_LOAD_FALLBACK };
        },
      ),
      listTemplates(supabase, FIRST_TEMPLATE_PAGE),
    ]);
    const items = itemsResult.page;
    const truncated = [screens, items].some((result) => result !== null && result.page.total > result.items.length);
    const templatesTruncated = templates.page.total > templates.items.length;
    const truncationMessages = [
      truncated ? "Some records were not loaded because the list is larger than 1000." : null,
      templatesTruncated ? `Only the first ${FIRST_TEMPLATE_PAGE.limit} templates are loaded.` : null,
    ].filter((message): message is string => message !== null);
    return {
      session,
      screens: membership ? filterScreensForMember(screens.items, membership) : screens.items,
      items: items?.items ?? [],
      templates: templates.items,
      loadError: truncationMessages.length > 0 ? truncationMessages.join(" ") : null,
      itemsError: itemsResult.error,
    };
  } catch (error) {
    console.error(error);
    return {
      session,
      screens: [],
      items: [],
      templates: [],
      loadError: error instanceof DataError ? error.message : "Could not load your menu data.",
      itemsError: null,
    };
  }
}
