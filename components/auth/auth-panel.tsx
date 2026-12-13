"use client";

import Link from "next/link";
import { useActionState } from "react";

import { TurnstileWidget } from "@/components/auth/turnstile-widget";
import { submitAccount } from "@/lib/auth/account-actions";

type AuthMode = "in" | "up";

type AuthPanelProps = {
  mode: AuthMode;
  notice: string;
  turnstileSiteKey: string;
};

export function AuthPanel({ mode, notice, turnstileSiteKey }: AuthPanelProps) {
  const [state, formAction, isPending] = useActionState(submitAccount, { error: "" });
  const isSignIn = mode === "in";

  return (
    <div className="auth">
      <h1>MenuLoop</h1>
      <p className="mut">{isSignIn ? "Sign in to manage your screens." : "Create your account."}</p>
      <form action={formAction}>
        <input type="hidden" name="mode" value={mode} />
        <div>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div>
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            minLength={8}
            autoComplete={isSignIn ? "current-password" : "new-password"}
            required
          />
        </div>
        <TurnstileWidget siteKey={turnstileSiteKey} resetSignal={state} />
        <p className="err" role={state.error ? "alert" : undefined}>{state.error}</p>
        <p className="mut" style={{ margin: 0 }}>{notice}</p>
        <button className="btn" type="submit" disabled={isPending} aria-busy={isPending || undefined}>
          {isPending ? <span className="btn-spinner" aria-hidden /> : null}
          {isPending ? (isSignIn ? "Signing in…" : "Creating…") : isSignIn ? "Sign in" : "Create account"}
        </button>
      </form>
      <Link className="link" href={isSignIn ? "/?mode=up" : "/"}>
        {isSignIn ? "New here? Create an account" : "Have an account? Sign in"}
      </Link>
    </div>
  );
}
