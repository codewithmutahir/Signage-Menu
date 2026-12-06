"use client";

import { useState } from "react";

import { ActionButton } from "@/components/ui/action-button";
import type { LocationRecord, TeamInviteRecord, TeamMemberRecord } from "@/lib/menu/types";

type TeamViewProps = {
  members: TeamMemberRecord[];
  invites: TeamInviteRecord[];
  locations: LocationRecord[];
  canManageTeam: boolean;
  currentEmail: string;
  onInvite: (input: {
    email: string;
    role: string;
    locationScope: string;
  }) => Promise<{ inviteToken?: string } | void>;
  onUpdate: (input: { userId: string; role?: string; locationScope?: string }) => void;
  onRemove: (userId: string) => Promise<void>;
  onInvalid: (message: string) => void;
};

const ROLES = [
  { value: "admin", label: "Admin" },
  { value: "editor", label: "Editor" },
  { value: "viewer", label: "Viewer" },
];

export function TeamView({
  members,
  invites,
  locations,
  canManageTeam,
  currentEmail,
  onInvite,
  onUpdate,
  onRemove,
  onInvalid,
}: TeamViewProps) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("editor");
  const [locationScope, setLocationScope] = useState("all");
  const [lastInvite, setLastInvite] = useState<{ email: string; token: string } | null>(null);

  return (
    <>
      <div className="hd">
        <h1>Team</h1>
      </div>
      <p className="mut" style={{ margin: "6px 0 16px" }}>
        Invite people and choose what they can change. Only the owner can manage the team.
        Until email delivery is set up, ask them to sign in with the invited email — they join automatically.
      </p>

      {canManageTeam ? (
        <div className="card">
          <b>Invite someone</b>
          <div className="trow" style={{ marginTop: 10, alignItems: "end" }}>
            <div>
              <label className="field-label">Email</label>
              <input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@business.com" />
            </div>
            <div>
              <label className="field-label">Role</label>
              <select value={role} onChange={(event) => setRole(event.target.value)}>
                {ROLES.map((entry) => (
                  <option key={entry.value} value={entry.value}>{entry.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Location</label>
              <select value={locationScope} onChange={(event) => setLocationScope(event.target.value)}>
                <option value="all">All locations</option>
                {locations.map((location) => (
                  <option key={location.id} value={location.name}>{location.name}</option>
                ))}
              </select>
            </div>
            <ActionButton
              label="Invite"
              pendingLabel="Inviting…"
              prepare={() => {
                if (!email.trim() || !email.includes("@")) {
                  onInvalid("Enter a valid email address.");
                  return false;
                }
                return true;
              }}
              onAction={async () => {
                const nextEmail = email.trim();
                const result = await onInvite({ email: nextEmail, role, locationScope });
                setEmail("");
                if (result?.inviteToken) {
                  setLastInvite({ email: nextEmail, token: result.inviteToken });
                }
              }}
            />
          </div>
          {lastInvite ? (
            <p className="mut" style={{ margin: "12px 0 0" }}>
              Invite ready for <b>{lastInvite.email}</b>. They can sign in with that email to join.
              Optional token (one-time): <code style={{ wordBreak: "break-all" }}>{lastInvite.token}</code>
            </p>
          ) : null}
        </div>
      ) : null}

      {members.map((member) => (
        <div key={member.userId} className="trow">
          <div>
            <b>{member.name}</b>
            <div className="mut" style={{ margin: 0 }}>{member.email || currentEmail || member.userId.slice(0, 8)}</div>
          </div>
          <select
            value={member.role}
            disabled={!canManageTeam || member.role === "owner"}
            aria-label="Role"
            onChange={(event) => onUpdate({ userId: member.userId, role: event.target.value })}
          >
            <option value="owner">Owner</option>
            {ROLES.map((entry) => (
              <option key={entry.value} value={entry.value}>{entry.label}</option>
            ))}
          </select>
          <select
            value={member.locationScope || "all"}
            disabled={!canManageTeam || member.role === "owner"}
            aria-label="Location scope"
            onChange={(event) => onUpdate({ userId: member.userId, locationScope: event.target.value })}
          >
            <option value="all">All locations</option>
            {locations.map((location) => (
              <option key={location.id} value={location.name}>{location.name}</option>
            ))}
          </select>
          <ActionButton
            className="btn alt"
            label="Remove"
            confirmLabel="Confirm"
            pendingLabel="Removing…"
            disabled={!canManageTeam || member.role === "owner"}
            onAction={() => onRemove(member.userId)}
          />
        </div>
      ))}

      {invites.length > 0 ? (
        <div className="card">
          <b>Pending invites</b>
          {invites.map((invite) => (
            <div key={invite.id} className="lg">
              <span className="mut">{invite.email}</span>
              <span>{invite.role} · {invite.locationScope === "all" ? "All locations" : invite.locationScope}</span>
            </div>
          ))}
        </div>
      ) : null}

      <div className="card">
        <b>What each role can do</b>
        <p className="mut" style={{ margin: "6px 0 0" }}>
          Owner: everything, including team. Admin and editor: content, playlists, schedules, media and locations. Viewer: view only.
        </p>
      </div>
    </>
  );
}
