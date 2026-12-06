"use client";

import { ActionButton } from "@/components/ui/action-button";
import type { ActivityDashboard, OrgAlertSettings } from "@/lib/menu/types";

type ActivityViewProps = {
  data: ActivityDashboard | null;
  canEdit: boolean;
  onRefresh: () => Promise<void>;
  onToggleSetting: (key: keyof OrgAlertSettings, value: boolean) => void;
};

export function ActivityView({ data, canEdit, onRefresh, onToggleSetting }: ActivityViewProps) {
  if (!data) {
    return (
      <>
        <div className="hd">
          <h1>Activity</h1>
          <ActionButton
            className="btn alt"
            label="Refresh status"
            pendingLabel="Refreshing…"
            onAction={onRefresh}
          />
        </div>
        <p className="mut">Loading activity…</p>
      </>
    );
  }

  const settings = data.settings;
  return (
    <>
      <div className="hd">
        <h1>Activity</h1>
        <ActionButton
          className="btn alt"
          label="Refresh status"
          pendingLabel="Refreshing…"
          onAction={onRefresh}
        />
      </div>
      <div className="stats">
        <div className="stat"><b>{data.stats.screens}</b><span className="mut">Screens</span></div>
        <div className="stat"><b>{data.stats.online}</b><span className="mut">Online</span></div>
        <div className="stat"><b>{data.stats.offline}</b><span className="mut">Offline</span></div>
        <div className="stat"><b>{data.stats.notPaired}</b><span className="mut">Not paired</span></div>
      </div>

      <div className="card">
        <b>Alerts</b>
        {data.alerts.length === 0 ? (
          <p className="mut" style={{ margin: "8px 0 0" }}>Everything looks fine.</p>
        ) : (
          data.alerts.map((alert, index) => (
            <div key={`${alert.kind}-${index}`} className={`al ${alert.kind}`}>
              <span>{alert.kind === "bad" ? "Offline" : alert.kind === "warn" ? "Check" : "Info"}</span>
              {alert.message}
            </div>
          ))
        )}
      </div>

      <div className="card">
        <b>Screens</b>
        {data.screens.map((screen) => (
          <div key={screen.id} className="srow">
            <span className={screen.status === "np" ? "dot" : `dot ${screen.status}`} />
            <div>
              <b>{screen.name}</b>
              <div className="mut" style={{ margin: 0 }}>{screen.place}</div>
            </div>
            <div>
              {screen.label}
              <div className="mut" style={{ margin: 0 }}>{screen.detail}</div>
            </div>
            <div className="mut" style={{ margin: 0 }}>Playing: {screen.playing}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <b>Recent activity</b>
        {data.recent.length === 0 ? (
          <p className="mut" style={{ margin: "8px 0 0" }}>No recent changes yet.</p>
        ) : (
          data.recent.map((entry) => (
            <div key={entry.id} className="lg">
              <span className="mut">{new Date(entry.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
              <span>{entry.what}</span>
            </div>
          ))
        )}
      </div>

      <div className="card">
        <b>Alert settings</b>
        <p className="mut" style={{ margin: "6px 0 10px" }}>Preferences are stored here. Email and push delivery are not connected yet.</p>
        <label className="ck">
          <input
            type="checkbox"
            checked={settings.offline}
            disabled={!canEdit}
            onChange={(event) => onToggleSetting("offline", event.target.checked)}
          />
          Offline screens
        </label>
        <label className="ck">
          <input
            type="checkbox"
            checked={settings.empty}
            disabled={!canEdit}
            onChange={(event) => onToggleSetting("empty", event.target.checked)}
          />
          Empty playlists
        </label>
        <label className="ck">
          <input
            type="checkbox"
            checked={settings.sold}
            disabled={!canEdit}
            onChange={(event) => onToggleSetting("sold", event.target.checked)}
          />
          Sold-out items
        </label>
      </div>
    </>
  );
}
