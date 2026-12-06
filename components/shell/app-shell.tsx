"use client";

import { useEffect, useState } from "react";

export type WorkspaceNav =
  | "activity"
  | "screens"
  | "playlists"
  | "schedule"
  | "locations"
  | "team"
  | "items"
  | "media";

type AppShellProps = {
  organizationName: string;
  email: string;
  activeView: WorkspaceNav;
  onNavigate: (view: WorkspaceNav) => void;
  onSignOut: () => void;
  children: React.ReactNode;
};

const THEME_KEY = "menuloop-theme";

const NAV: Array<{ id: WorkspaceNav; label: string }> = [
  { id: "activity", label: "Activity" },
  { id: "screens", label: "Screens" },
  { id: "playlists", label: "Playlists" },
  { id: "schedule", label: "Schedule" },
  { id: "locations", label: "Locations" },
  { id: "team", label: "Team" },
  { id: "items", label: "Menu items" },
  { id: "media", label: "Media" },
];

function readStoredTheme(): "light" | "dark" | null {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

function isDarkTheme(root: HTMLElement): boolean {
  return root.dataset.theme === "dark" || (!root.dataset.theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
}

export function AppShell({ organizationName, email, activeView, onNavigate, onSignOut, children }: AppShellProps) {
  const [themeReady, setThemeReady] = useState(false);

  useEffect(() => {
    const stored = readStoredTheme();
    if (stored) document.documentElement.dataset.theme = stored;
    setThemeReady(true);
  }, []);

  function switchTheme() {
    const root = document.documentElement;
    const next = isDarkTheme(root) ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Ignore private-mode storage failures; the in-page theme still toggles.
    }
  }

  return (
    <div className="app">
      <aside className="rail">
        <div className="logo">MenuLoop</div>
        <nav>
          {NAV.map((entry) => (
            <button
              key={entry.id}
              className={activeView === entry.id ? "nav on" : "nav"}
              type="button"
              onClick={() => onNavigate(entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </nav>
        <button className="btn alt tg" type="button" onClick={switchTheme} disabled={!themeReady}>
          Switch theme
        </button>
        <div className="who">
          <b>{organizationName}</b>
          <br />
          <span className="mut">{email}</span>
          <br />
          <button className="link" type="button" onClick={onSignOut}>Sign out</button>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}

export function Toast({ message }: { message: string | null }) {
  return <div id="toast" role="status" className={message ? "on" : undefined}>{message ?? ""}</div>;
}
