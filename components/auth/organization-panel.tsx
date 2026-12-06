"use client";

import { useActionState } from "react";

import { submitOrganization } from "@/lib/auth/account-actions";

type OrganizationPanelProps = {
  onSignOut: () => void;
};

export function OrganizationPanel({ onSignOut }: OrganizationPanelProps) {
  const [state, formAction, isPending] = useActionState(submitOrganization, { error: "" });

  return (
    <div className="auth">
      <h1>Name your business</h1>
      <p className="mut">This is the account your screens, menus and team will live under.</p>
      <form action={formAction}>
        <div>
          <label htmlFor="business-name">Business name</label>
          <input id="business-name" name="name" required maxLength={80} />
        </div>
        <p className="err" role={state.error ? "alert" : undefined}>{state.error}</p>
        <button className="btn" type="submit" disabled={isPending} aria-busy={isPending || undefined}>
          {isPending ? <span className="btn-spinner" aria-hidden /> : null}
          {isPending ? "Saving…" : "Continue"}
        </button>
      </form>
      <button className="link" type="button" onClick={onSignOut}>Sign out</button>
    </div>
  );
}
