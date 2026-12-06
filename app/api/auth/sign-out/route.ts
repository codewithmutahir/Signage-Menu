import { apiOk, withRoute } from "@/lib/api/http";
import { DataError } from "@/lib/data/errors";
import { createClient } from "@/lib/supabase/server";

export const POST = withRoute(async () => {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) throw new DataError(400, error.message.slice(0, 300));
  return apiOk({ status: "signed-out" as const });
});
