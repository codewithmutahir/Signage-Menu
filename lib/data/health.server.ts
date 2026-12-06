import "server-only";

import { createAnonClient } from "@/lib/supabase/anon";

/** Cheap reachability check. RLS may return zero rows, which still proves the DB answers. */
export async function checkDatabaseHealth(): Promise<boolean> {
  const supabase = createAnonClient();
  const { error } = await supabase.from("org_settings").select("*", { count: "exact", head: true });
  if (error) {
    console.error("Health check database query failed.", error);
    return false;
  }
  return true;
}
