import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export async function recordActivity(supabase: SupabaseClient, organizationId: string, userId: string, what: string): Promise<void> {
  const { error } = await supabase.from("activity_log").insert({
    org_id: organizationId,
    user_id: userId,
    what: what.slice(0, 500),
  });
  if (error) console.error("Activity log was not saved.", error.message);
}
