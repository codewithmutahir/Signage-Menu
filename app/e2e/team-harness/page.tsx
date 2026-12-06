"use client";

import { useMemo, useState } from "react";

import { TeamView } from "@/components/team/team-view";
import { canEditRole, canManageTeam, type MemberRole } from "@/lib/auth/roles";
import type { LocationRecord, TeamInviteRecord, TeamMemberRecord } from "@/lib/menu/types";

const OWNER_ID = "11111111-1111-4111-8111-111111111111";
const ADMIN_ID = "22222222-2222-4222-8222-222222222222";
const EDITOR_ID = "33333333-3333-4333-8333-333333333333";
const VIEWER_ID = "44444444-4444-4444-8444-444444444444";

const LOCATIONS: LocationRecord[] = [{ id: "loc-1", name: "Downtown" }];

const BASE_MEMBERS: TeamMemberRecord[] = [
  { userId: OWNER_ID, email: "owner@example.com", name: "Owner", role: "owner", locationScope: "all" },
  { userId: ADMIN_ID, email: "admin@example.com", name: "Admin", role: "admin", locationScope: "all" },
  { userId: EDITOR_ID, email: "editor@example.com", name: "Editor", role: "editor", locationScope: "Downtown" },
  { userId: VIEWER_ID, email: "viewer@example.com", name: "Viewer", role: "viewer", locationScope: "all" },
];

const ROLES: MemberRole[] = ["owner", "admin", "editor", "viewer"];

/**
 * Playwright harness for Team permissions by role without production auth.
 */
export default function TeamHarnessPage() {
  const [role, setRole] = useState<MemberRole>("owner");
  const [members, setMembers] = useState<TeamMemberRecord[]>(BASE_MEMBERS);
  const [invites, setInvites] = useState<TeamInviteRecord[]>([]);
  const [lastAction, setLastAction] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const canEdit = canEditRole(role);
  const manageTeam = canManageTeam(role);
  const current = useMemo(() => members.find((member) => member.role === role) ?? members[0]!, [members, role]);

  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_E2E_HARNESS !== "1") {
    return <p>Not found</p>;
  }

  return (
    <main style={{ padding: 24, maxWidth: 960, margin: "0 auto" }}>
      <div className="hd">
        <h1>Team role harness</h1>
        <div className="pair" data-testid="role-switcher">
          {ROLES.map((entry) => (
            <button
              key={entry}
              type="button"
              className={role === entry ? "btn" : "btn alt"}
              data-testid={`role-${entry}`}
              onClick={() => setRole(entry)}
            >
              {entry}
            </button>
          ))}
        </div>
      </div>

      <p className="mut" data-testid="role-flags">
        acting as <b data-testid="active-role">{role}</b>
        {" · "}
        canEdit=<span data-testid="flag-can-edit">{canEdit ? "yes" : "no"}</span>
        {" · "}
        canManageTeam=<span data-testid="flag-can-manage">{manageTeam ? "yes" : "no"}</span>
      </p>

      <div className="card" style={{ marginBottom: 16 }}>
        <b>Content controls sample</b>
        <div className="pair" style={{ marginTop: 10 }}>
          <button type="button" className="btn" disabled={!canEdit} data-testid="add-item">
            Add item
          </button>
          <button type="button" className="btn alt" disabled={!canEdit} data-testid="upload-media">
            Upload images
          </button>
        </div>
      </div>

      <TeamView
        members={members}
        invites={invites}
        locations={LOCATIONS}
        canManageTeam={manageTeam}
        currentEmail={current.email}
        onInvite={async (input) => {
          await fetch("/e2e/team-invite", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(input),
          }).catch(() => null);
          const id = `inv-${invites.length + 1}`;
          setInvites((currentInvites) => [
            {
              id,
              email: input.email,
              role: input.role,
              locationScope: input.locationScope,
              expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            },
            ...currentInvites,
          ]);
          setLastAction(`invite:${input.email}:${input.role}`);
          setToast("Invite created");
          return { inviteToken: `token-${id}` };
        }}
        onUpdate={(input) => {
          setMembers((currentMembers) =>
            currentMembers.map((member) =>
              member.userId === input.userId
                ? {
                    ...member,
                    role: input.role ?? member.role,
                    locationScope: input.locationScope ?? member.locationScope,
                  }
                : member,
            ),
          );
          setLastAction(`update:${input.userId}:${input.role ?? input.locationScope ?? ""}`);
          setToast("Saved");
        }}
        onRemove={async (userId) => {
          setMembers((currentMembers) => currentMembers.filter((member) => member.userId !== userId));
          setLastAction(`remove:${userId}`);
        }}
        onInvalid={(message) => setToast(message)}
      />

      <pre data-testid="last-action" style={{ marginTop: 16 }}>{lastAction}</pre>
      <div data-testid="toast" aria-live="polite">{toast ?? ""}</div>
    </main>
  );
}
