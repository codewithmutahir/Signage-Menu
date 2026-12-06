"use client";

import { useMemo, useState } from "react";

import { ScheduleView } from "@/components/schedule/schedule-view";
import type { PlaylistRecord, ScheduleRuleRecord, ScreenRecord } from "@/lib/menu/types";

const LOBBY_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const LUNCH_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const EVENING_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

const SCREENS: ScreenRecord[] = [
  {
    id: LOBBY_ID,
    name: "Lobby board",
    orientation: "landscape",
    place: "Main",
    zones: [],
    defaultPlaylistId: null,
    lastSeen: null,
  },
];

const PLAYLISTS: PlaylistRecord[] = [
  { id: LUNCH_ID, name: "Lunch loop", items: [] },
  { id: EVENING_ID, name: "Evening loop", items: [] },
];

/**
 * Playwright harness for schedule rule edits without production auth.
 */
export default function ScheduleHarnessPage() {
  const [screens, setScreens] = useState(SCREENS);
  const [rulesByScreen, setRulesByScreen] = useState<Record<string, ScheduleRuleRecord[]>>({
    [LOBBY_ID]: [],
  });
  const [lastRulesSave, setLastRulesSave] = useState<unknown>(null);
  const [lastDefaultSave, setLastDefaultSave] = useState<unknown>(null);
  const playlists = useMemo(() => PLAYLISTS, []);

  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_E2E_HARNESS !== "1") {
    return <p>Not found</p>;
  }

  return (
    <main style={{ padding: 24, maxWidth: 960, margin: "0 auto" }}>
      <ScheduleView
        screens={screens}
        playlists={playlists}
        rulesByScreen={rulesByScreen}
        canEdit
        onDefaultPlaylist={async (screenId, playlistId) => {
          await fetch("/e2e/schedule-save", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ screenId, defaultPlaylistId: playlistId }),
          }).catch(() => null);
          setLastDefaultSave({ screenId, defaultPlaylistId: playlistId });
          setScreens((current) =>
            current.map((screen) =>
              screen.id === screenId ? { ...screen, defaultPlaylistId: playlistId } : screen,
            ),
          );
        }}
        onRules={async (screenId, rules) => {
          await fetch("/e2e/schedule-save", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ screenId, rules }),
          }).catch(() => null);
          const saved = rules.map((rule, index) => ({
            id: `rule-${index}`,
            days: rule.days,
            from: rule.from,
            to: rule.to,
            playlistId: rule.playlistId,
          }));
          setLastRulesSave({ screenId, rules: saved });
          setRulesByScreen((current) => ({ ...current, [screenId]: saved }));
        }}
      />
      <pre data-testid="last-rules-save">{lastRulesSave ? JSON.stringify(lastRulesSave) : ""}</pre>
      <pre data-testid="last-default-save">{lastDefaultSave ? JSON.stringify(lastDefaultSave) : ""}</pre>
      <p data-testid="toast" />
    </main>
  );
}
