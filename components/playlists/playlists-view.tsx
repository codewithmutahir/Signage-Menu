"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";

import { MenuBoard } from "@/components/board/menu-board";
import { ActionButton } from "@/components/ui/action-button";
import { createRequestScope } from "@/lib/async/concurrency";
import { zonesForScreen } from "@/lib/menu/design";
import { playlistScreenSelectOptions } from "@/lib/menu/playlist-screens";
import type { MenuItem, PlaylistRecord, PlaylistTransition, ScreenRecord } from "@/lib/menu/types";

type PlaylistItemsPatch = Array<{ screenId: string; durationSec: number; transition: PlaylistTransition }>;

type PlaylistsViewProps = {
  playlists: PlaylistRecord[];
  screens: ScreenRecord[];
  items: MenuItem[];
  canEdit: boolean;
  onCreate: () => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSave: (
    id: string,
    patch: { name?: string; items?: PlaylistItemsPatch },
  ) => void | Promise<void>;
  onInvalid: (message: string) => void;
};

function itemsPatch(entries: PlaylistRecord["items"]): PlaylistItemsPatch {
  return entries.map((entry) => ({
    screenId: entry.screenId,
    durationSec: entry.durationSec,
    transition: entry.transition,
  }));
}

function previewEnterClass(transition: PlaylistTransition | undefined): string {
  if (transition === "slide") return "pl-enter-slide";
  if (transition === "none") return "pl-enter-none";
  return "pl-enter-fade";
}

export function PlaylistsView({
  playlists,
  screens,
  items,
  canEdit,
  onCreate,
  onDelete,
  onSave,
  onInvalid,
}: PlaylistsViewProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const playlist = playlists.find((entry) => entry.id === editingId) ?? null;
  const [name, setName] = useState("");
  const [draftItems, setDraftItems] = useState<PlaylistRecord["items"]>([]);
  const [previewIndex, setPreviewIndex] = useState(0);
  const saveTimer = useRef<number | null>(null);
  const saveScope = useRef(createRequestScope());
  const draftItemsRef = useRef(draftItems);
  const pendingSaveRef = useRef<PlaylistRecord["items"] | null>(null);
  const saveInFlightRef = useRef(false);
  draftItemsRef.current = draftItems;

  // Load draft only when opening / switching playlists — not after every background save.
  useEffect(() => {
    if (!editingId) return;
    const entry = playlists.find((playlistEntry) => playlistEntry.id === editingId);
    if (!entry) {
      setEditingId(null);
      return;
    }
    setName(entry.name);
    setDraftItems(entry.items);
    setPreviewIndex(0);
    saveScope.current.startSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync on edit target only
  }, [editingId]);

  useEffect(() => {
    return () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!editingId || draftItems.length === 0) return;
    const current = draftItems[previewIndex] ?? draftItems[0];
    const timer = window.setTimeout(() => {
      setPreviewIndex((index) => (index + 1) % draftItems.length);
    }, Math.max(2, current?.durationSec ?? 10) * 1000);
    return () => window.clearTimeout(timer);
  }, [editingId, draftItems, previewIndex]);

  function flushItemsSave(playlistId: string): void {
    if (saveInFlightRef.current) return;
    const snapshot = pendingSaveRef.current;
    if (!snapshot) return;
    pendingSaveRef.current = null;
    saveInFlightRef.current = true;
    const requestId = saveScope.current.startRequest();
    void Promise.resolve(onSave(playlistId, { items: itemsPatch(snapshot) })).then(
      () => {
        saveInFlightRef.current = false;
        if (!saveScope.current.isRequest(requestId)) return;
        // A newer edit landed while this save was in flight — persist that next.
        if (pendingSaveRef.current) flushItemsSave(playlistId);
      },
      () => {
        saveInFlightRef.current = false;
        // Keep the draft; queue another attempt only if the user edited again.
        if (pendingSaveRef.current && saveScope.current.isRequest(requestId)) {
          flushItemsSave(playlistId);
        }
      },
    );
  }

  function queueItemsSave(snapshot: PlaylistRecord["items"], delayMs: number): void {
    if (!playlist) return;
    pendingSaveRef.current = snapshot;
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    const playlistId = playlist.id;
    const run = () => {
      saveTimer.current = null;
      flushItemsSave(playlistId);
    };
    if (delayMs <= 0) {
      run();
      return;
    }
    saveTimer.current = window.setTimeout(run, delayMs);
  }

  /** Optimistic local update; coalesce rapid edits into one background save. */
  function persistItems(next: PlaylistRecord["items"], delayMs = 280): void {
    if (!playlist) return;
    draftItemsRef.current = next;
    setDraftItems(next);
    if (previewIndex >= next.length) setPreviewIndex(0);
    queueItemsSave(next, delayMs);
  }

  function updateSlide(
    index: number,
    patch: Partial<Pick<PlaylistRecord["items"][number], "screenId" | "durationSec" | "transition">>,
    options?: { preview?: boolean; delayMs?: number },
  ): void {
    const next = draftItemsRef.current.map((entry, entryIndex) =>
      entryIndex === index ? { ...entry, ...patch } : entry,
    );
    if (options?.preview) setPreviewIndex(index);
    persistItems(next, options?.delayMs ?? 0);
  }

  const safePreviewIndex = draftItems.length === 0 ? 0 : previewIndex % draftItems.length;
  const previewEntry = draftItems[safePreviewIndex];
  const deferredPreview = useDeferredValue(previewEntry);
  const previewScreenId = deferredPreview?.screenId ?? previewEntry?.screenId;
  const previewScreen = screens.find((screen) => screen.id === previewScreenId);
  const previewZones = previewScreen ? zonesForScreen(previewScreen.zones) : [];
  const enterClass = previewEnterClass(previewEntry?.transition);

  if (!playlist) {
    return (
      <>
        <div className="hd">
          <h1>Playlists</h1>
          <ActionButton
            label="New playlist"
            pendingLabel="Creating…"
            disabled={!canEdit}
            onAction={onCreate}
          />
        </div>
        <p className="mut" style={{ margin: "6px 0 16px" }}>
          A playlist plays screen designs one after another, in a loop. Pick screens from the Screens page.
        </p>
        {playlists.length === 0 ? <p className="mut empty">No playlists yet.</p> : null}
        {playlists.map((entry) => {
          const seconds = entry.items.reduce((sum, item) => sum + item.durationSec, 0);
          return (
            <div key={entry.id} className="row2">
              <div>
                <b>{entry.name}</b>
                <div className="mut" style={{ margin: "2px 0 0" }}>
                  {entry.items.length} slides, {seconds} seconds per loop
                </div>
              </div>
              <button className="btn alt" type="button" onClick={() => setEditingId(entry.id)}>Edit</button>
            </div>
          );
        })}
      </>
    );
  }

  return (
    <>
      <div className="hd">
        <button className="btn alt" type="button" onClick={() => setEditingId(null)}>Back to playlists</button>
        <ActionButton
          className="btn alt"
          label="Delete playlist"
          confirmLabel="Confirm delete"
          pendingLabel="Deleting…"
          disabled={!canEdit}
          onAction={async () => {
            if (saveTimer.current !== null) {
              window.clearTimeout(saveTimer.current);
              saveTimer.current = null;
            }
            saveScope.current.startSession();
            await onDelete(playlist.id);
            setEditingId(null);
          }}
        />
      </div>
      {previewScreen ? (
        <div
          key={`${previewScreen.id}-${safePreviewIndex}-${previewEntry?.transition ?? "fade"}`}
          className={`playlist-preview-frame ${enterClass}`}
          data-testid="playlist-preview"
          data-transition={previewEntry?.transition ?? "fade"}
        >
          <MenuBoard
            className={previewScreen.orientation === "portrait" ? "stagebox p" : "stagebox"}
            orientation={previewScreen.orientation}
            zones={previewZones}
            items={items}
          />
        </div>
      ) : (
        <p className="mut" style={{ marginTop: 12 }}>
          {screens.length === 0
            ? "No screens yet. Open Screens, add a screen, then come back to build this playlist."
            : "Add a screen design to preview the loop."}
        </p>
      )}
      {previewScreen && draftItems.length > 1 ? (
        <p className="mut" style={{ margin: "8px 0 0" }}>
          Previewing slide {safePreviewIndex + 1} of {draftItems.length}
          {previewScreen.name ? ` · ${previewScreen.name}` : ""}
        </p>
      ) : null}
      <div className="pn" style={{ marginTop: 16 }}>
        <label className="field-label" htmlFor="playlist-name">Playlist name</label>
        <input
          id="playlist-name"
          value={name}
          disabled={!canEdit}
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => {
            const trimmed = name.trim();
            if (!trimmed) {
              setName(playlist.name);
              onInvalid("A playlist needs a name.");
              return;
            }
            if (trimmed !== playlist.name) void onSave(playlist.id, { name: trimmed });
          }}
        />
        {screens.length === 0 ? (
          <p className="mut" style={{ margin: "12px 0 0" }}>
            Screens you add on the Screens page appear here as designs you can put in the loop.
          </p>
        ) : null}
        {draftItems.map((item, index) => {
          const options = playlistScreenSelectOptions(screens, item.screenId);
          return (
            <div key={item.id} className="sl">
              <b>{index + 1}</b>
              <select
                value={item.screenId}
                disabled={!canEdit || options.length === 0}
                aria-label="Screen design"
                onChange={(event) => {
                  updateSlide(index, { screenId: event.target.value }, { preview: true, delayMs: 0 });
                }}
              >
                {options.map((option) => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
              <input
                type="number"
                min={2}
                max={600}
                value={item.durationSec}
                disabled={!canEdit}
                aria-label="Seconds"
                onChange={(event) => {
                  const durationSec = Number(event.target.value) || 10;
                  const next = draftItemsRef.current.map((entry, entryIndex) =>
                    entryIndex === index ? { ...entry, durationSec } : entry,
                  );
                  draftItemsRef.current = next;
                  setDraftItems(next);
                  queueItemsSave(next, 400);
                }}
                onBlur={() => {
                  queueItemsSave(draftItemsRef.current, 0);
                }}
              />
              <select
                value={item.transition}
                disabled={!canEdit}
                aria-label="Transition"
                onChange={(event) => {
                  updateSlide(
                    index,
                    { transition: event.target.value as PlaylistTransition },
                    { preview: true, delayMs: 0 },
                  );
                }}
              >
                <option value="fade">Fade</option>
                <option value="slide">Slide</option>
                <option value="none">None</option>
              </select>
              <span>
                <button
                  className="btn alt"
                  type="button"
                  disabled={!canEdit || index === 0}
                  aria-label="Move up"
                  onClick={() => {
                    const next = draftItemsRef.current.slice();
                    const [moved] = next.splice(index, 1);
                    next.splice(index - 1, 0, moved);
                    setPreviewIndex(index - 1);
                    persistItems(next, 280);
                  }}
                >
                  ↑
                </button>
                <button
                  className="btn alt"
                  type="button"
                  disabled={!canEdit || index === draftItems.length - 1}
                  aria-label="Move down"
                  onClick={() => {
                    const next = draftItemsRef.current.slice();
                    const [moved] = next.splice(index, 1);
                    next.splice(index + 1, 0, moved);
                    setPreviewIndex(index + 1);
                    persistItems(next, 280);
                  }}
                >
                  ↓
                </button>
                <button
                  className="btn alt"
                  type="button"
                  disabled={!canEdit}
                  aria-label="Remove"
                  onClick={() => {
                    persistItems(
                      draftItemsRef.current.filter((_, entryIndex) => entryIndex !== index),
                      0,
                    );
                  }}
                >
                  ✕
                </button>
              </span>
            </div>
          );
        })}
        <button
          className="btn alt"
          type="button"
          disabled={!canEdit || screens.length === 0}
          onClick={() => {
            const screenId = screens[0]?.id;
            if (!screenId) return;
            persistItems(
              [
                ...draftItemsRef.current,
                { id: `local-${Date.now()}`, screenId, durationSec: 10, transition: "fade" },
              ],
              0,
            );
          }}
        >
          Add slide
        </button>
      </div>
    </>
  );
}
