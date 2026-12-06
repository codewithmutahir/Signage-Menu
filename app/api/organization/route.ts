import { apiOk, assertAllowedKeys, readJsonObject, withRoute } from "@/lib/api/http";
import { requireBusinessName } from "@/lib/api/validation";
import { sessionFromClient } from "@/lib/auth/session";
import { throwDatabaseError } from "@/lib/data/errors";
import { loadMembership, requireUser } from "@/lib/data/members";
import { DataError } from "@/lib/data/errors";

export const POST = withRoute(async (request) => {
  const { supabase, userId } = await requireUser();
  if (await loadMembership(supabase, userId)) throw new DataError(409, "You already have a business.");
  const body = await readJsonObject(request);
  assertAllowedKeys(body, ["name"]);
  const { error } = await supabase.rpc("create_organization", { org_name: requireBusinessName(body.name) });
  throwDatabaseError(error, "Could not create the business.");
  return apiOk(await sessionFromClient(supabase), 201);
});
