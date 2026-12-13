import { clientAddress, enforceRateLimit, readJsonObject, withRoute, apiOk, assertAllowedKeys } from "@/lib/api/http";
import { requireEmail, requirePassword } from "@/lib/api/validation";
import { sessionFromClient } from "@/lib/auth/session";
import { requireTurnstile, TURNSTILE_FIELD } from "@/lib/auth/turnstile.server";
import { DataError } from "@/lib/data/errors";
import { createClient } from "@/lib/supabase/server";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`sign-up:${clientAddress(request)}`, 10, FIFTEEN_MINUTES);
  const body = await readJsonObject(request);
  assertAllowedKeys(body, ["email", "password", TURNSTILE_FIELD]);
  await requireTurnstile(body[TURNSTILE_FIELD], clientAddress(request));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: requireEmail(body.email),
    password: requirePassword(body.password),
  });
  if (error) throw new DataError(400, error.message.slice(0, 300));
  if (!data.session) return apiOk({ status: "confirm-email" as const });
  return apiOk(await sessionFromClient(supabase));
});
