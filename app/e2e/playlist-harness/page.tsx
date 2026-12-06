"use client";

import { useMemo, useState } from "react";

import { PlaylistsView } from "@/components/playlists/playlists-view";
import { buildPlaylistItemInsertRows } from "@/lib/menu/playlist-items";
import type { MenuItem, PlaylistRecord, PlaylistTransition, ScreenRecord } from "@/lib/menu/types";

const ORG_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LOBBY_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const BAR_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const SCREENS: ScreenRecord[] = [
  {
    id: LOBBY_ID,
    name: "Lobby board",
    orientation: "landscape",
    place: "Main",
    zones: [
      {
        id: "z1",
        t: "promo",
        r: [5, 10, 90, 40],
        theme: 2,
        h: "Lunch special",
        s: "Ask at the counter",
      },
    ],
    defaultPlaylistId: null,
    lastSeen: null,
  },
  {
    id: BAR_ID,
    name: "Bar menu",
    orientation: "portrait",
    place: "Bar",
    zones: [
      {
        id: "z2",
        t: "promo",
        r: [8, 20, 84, 30],
        theme: 0,
        h: "Happy hour",
        s: "Half-price appetizers",
      },
    ],
    defaultPlaylistId: null,
    lastSeen: null,
  },
];

const ITEMS: MenuItem[] = [];

/**
 * Playwright harness for playlist create + slide save without production auth.
 */
export default function PlaylistHarnessPage() {
  const [playlists, setPlaylists] = useState<PlaylistRecord[]>([]);
  const [lastInsert, setLastInsert] = useState<unknown>(null);
  const [toast, setToast] = useState<string | null>(null);
  const screens = useMemo(() => SCREENS, []);

  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_E2E_HARNESS !== "1") {
    return <p>Not found</p>;
  }

  return (
    <main style={{ padding: 24, maxWidth: 960, margin: "0 auto" }}>
      <PlaylistsView
        playlists={playlists}
        screens={screens}
        items={ITEMS}
        canEdit
        onCreate={async () => {
          setPlaylists((current) => [
            ...current,
            { id: `pl-${current.length + 1}`, name: "New playlist", items: [] },
          ]);
        }}
        onDelete={async (id) => {
          setPlaylists((current) => current.filter((entry) => entry.id !== id));
        }}
        onSave={async (id, patch) => {
          // Hook for Playwright page.route delays — UI must stay interactive while this awaits.
          await fetch("/e2e/playlist-save", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ id, patch }),
          }).catch(() => null);
          if (patch.items) {
            const rows = buildPlaylistItemInsertRows(
              ORG_ID,
              id,
              patch.items as Array<{ screenId: string; durationSec: number; transition: PlaylistTransition }>,
              () => crypto.randomUUID(),
            );
            setLastInsert(rows);
            if (!rows.every((row) => row.design_screen_id && row.org_id && row.screen_id)) {
              setToast("Could not save playlist items.");
              return;
            }
          }
          setPlaylists((current) =>
            current.map((entry) => {
              if (entry.id !== id) return entry;
              return {
                ...entry,
                name: patch.name ?? entry.name,
                items: patch.items
                  ? patch.items.map((item, index) => ({
                      id: `item-${index}`,
                      screenId: item.screenId,
                      durationSec: item.durationSec,
                      transition: item.transition,
                    }))
                  : entry.items,
              };
            }),
          );
        }}
        onInvalid={setToast}
      />
      <pre data-testid="last-insert">{lastInsert ? JSON.stringify(lastInsert) : ""}</pre>
      <p data-testid="toast">{toast ?? ""}</p>
    </main>
  );
}
