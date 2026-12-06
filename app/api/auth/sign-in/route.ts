import { clientAddress, enforceRateLimit, readJsonObject, withRoute, apiOk, assertAllowedKeys } from "@/lib/api/http";
import { requireEmail, requirePassword } from "@/lib/api/validation";
import { sessionFromClient } from "@/lib/auth/session";
import { DataError } from "@/lib/data/errors";
import { createClient } from "@/lib/supabase/server";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`sign-in:${clientAddress(request)}`, 20, FIFTEEN_MINUTES);
  const body = await readJsonObject(request);
  assertAllowedKeys(body, ["email", "password"]);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: requireEmail(body.email),
    password: requirePassword(body.password),
  });
  if (error) throw new DataError(401, error.message.slice(0, 300));
  return apiOk(await sessionFromClient(supabase));
});
