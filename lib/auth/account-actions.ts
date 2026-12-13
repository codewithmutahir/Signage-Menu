"use server";

import { headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";

import { clientAddressFrom, enforceRateLimit, RateLimitError } from "@/lib/api/http";
import { requireBusinessName, requireEmail, requirePassword } from "@/lib/api/validation";
import { sessionFromClient } from "@/lib/auth/session";
import { requireTurnstile, TURNSTILE_FIELD } from "@/lib/auth/turnstile.server";
import { DataError, throwDatabaseError } from "@/lib/data/errors";
import { loadMembership, requireUser } from "@/lib/data/members";
import { createClient } from "@/lib/supabase/server";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

type AccountFormState = {
  error: string;
};

function formError(error: unknown): AccountFormState {
  if (error instanceof DataError || error instanceof RateLimitError) return { error: error.message };
  console.error(error);
  return { error: "Something went wrong." };
}

export async function submitAccount(_previous: AccountFormState, formData: FormData): Promise<AccountFormState> {
  try {
    const headerList = await headers();
    const address = clientAddressFrom((name) => headerList.get(name));
    const isSignUp = formData.get("mode") === "up";
    await enforceRateLimit(`${isSignUp ? "sign-up" : "sign-in"}:${address}`, isSignUp ? 10 : 20, FIFTEEN_MINUTES);
    await requireTurnstile(formData.get(TURNSTILE_FIELD), address);
    const email = requireEmail(formData.get("email"));
    const password = requirePassword(formData.get("password"));
    const supabase = await createClient();
    if (isSignUp) {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw new DataError(400, error.message.slice(0, 300));
      if (!data.session) redirect("/?notice=confirm-email");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw new DataError(401, error.message.slice(0, 300));
      const session = await sessionFromClient(supabase);
      if (session.status === "signed-out") throw new DataError(401, "Sign in failed.");
    }
    redirect("/");
  } catch (error) {
    unstable_rethrow(error);
    return formError(error);
  }
}

export async function submitOrganization(_previous: AccountFormState, formData: FormData): Promise<AccountFormState> {
  try {
    const { supabase, userId } = await requireUser();
    if (await loadMembership(supabase, userId)) throw new DataError(409, "You already have a business.");
    const { error } = await supabase.rpc("create_organization", { org_name: requireBusinessName(formData.get("name")) });
    throwDatabaseError(error, "Could not create the business.");
    redirect("/");
  } catch (error) {
    unstable_rethrow(error);
    return formError(error);
  }
}
