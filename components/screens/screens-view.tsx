"use client";

import { useState, useSyncExternalStore } from "react";

import { MenuBoard } from "@/components/board/menu-board";
import { ActionButton } from "@/components/ui/action-button";
import { zonesForScreen } from "@/lib/menu/design";
import { formatTimeAgo } from "@/lib/menu/format";
import type { MenuItem, ScreenRecord, Zone } from "@/lib/menu/types";

// A screen counts as online only if it reported in the last 5 minutes.
const ONLINE_WINDOW_MS = 5 * 60_000;

type ScreensViewProps = {
  screens: ScreenRecord[];
  items: MenuItem[];
  canEdit: boolean;
  onAdd: () => Promise<void>;
  onRename: (id: string, name: string) => void;
  onDesign: (screen: ScreenRecord) => void;
  onPair: (id: string, code: string) => Promise<void>;
  onUnpair: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onInvalid: (message: string) => void;
};

function layoutSummary(zones: Zone[]): string {
  if (zones.length === 0) return "Empty layout";
  const types = new Set(zones.map((zone) => zone.t));
  if (types.has("menu") && types.has("promo") && !types.has("slides") && !types.has("clock")) {
    return "Menu and promo";
  }
  if (types.size === 1 && types.has("menu")) return "Menu";
  if (types.size === 1 && types.has("promo")) return "Promo";
  if (types.size === 1 && types.has("slides")) return "Slideshow";
  if (types.size === 1 && types.has("clock")) return "Clock";
  if (types.has("slides") && types.size === 1) return "Slideshow";
  return "Custom layout";
}

export function ScreensView(props: ScreensViewProps) {
  const host = useSyncExternalStore(
    () => () => undefined,
    () => window.location.host,
    () => "this site",
  );

  return (
    <>
      <div className="hd">
        <h1>Screens</h1>
        <ActionButton
          label="Add screen"
          pendingLabel="Adding…"
          disabled={!props.canEdit}
          onAction={props.onAdd}
        />
      </div>
      <p className="mut" style={{ margin: "6px 0 16px" }}>
        To pair a screen, open <b>{host}/player</b> on that screen, then enter the 6-character code it shows.
      </p>
      {props.screens.length === 0 ? (
        <p className="mut empty">No screens yet. Click Add screen to create your first one.</p>
      ) : (
        props.screens.map((screen) => <ScreenRow key={screen.id} screen={screen} {...props} />)
      )}
    </>
  );
}

function ScreenRow({
  screen,
  items,
  canEdit,
  onRename,
  onDesign,
  onPair,
  onUnpair,
  onDelete,
  onInvalid,
}: ScreensViewProps & { screen: ScreenRecord }) {
  const [code, setCode] = useState("");
  const seenAt = screen.lastSeen ? new Date(screen.lastSeen).getTime() : Number.NaN;
  const elapsedMs = Date.now() - seenAt;
  const isOnline = Number.isFinite(seenAt) && elapsedMs < ONLINE_WINDOW_MS;
  const zones = zonesForScreen(screen.zones);
  const isPortrait = screen.orientation === "portrait";
  const isPaired = Boolean(screen.lastSeen);

  return (
    <div className="row screen-row">
      <div className={isPortrait ? "stage th p" : "stage th"} aria-hidden>
        <MenuBoard className="screen-thumb" orientation={screen.orientation} zones={zones} items={items} />
      </div>
      <div>
        <input
          key={screen.name}
          className="nm screen-name"
          aria-label="Screen name"
          defaultValue={screen.name}
          disabled={!canEdit}
          maxLength={120}
          onBlur={(event) => {
            const name = event.target.value.trim();
            if (!name) {
              event.target.value = screen.name;
              onInvalid("A screen needs a name.");
              return;
            }
            if (name !== screen.name) onRename(screen.id, name);
          }}
        />
        <div className="mut" style={{ margin: "2px 0 0" }}>{screen.place || "No location"}</div>
      </div>
      <div className="mut" style={{ margin: 0 }}>
        {layoutSummary(zones)}, {screen.orientation}
        <br />
        {isOnline ? "Online" : "Offline"}
        {isPaired && Number.isFinite(seenAt) ? ` · Last seen ${formatTimeAgo(elapsedMs)}` : ""}
        {isPaired ? (
          <>
            <div style={{ marginTop: 6 }}>
              <ActionButton
                className="btn alt"
                label="Unpair"
                pendingLabel="Unpairing…"
                disabled={!canEdit}
                onAction={() => onUnpair(screen.id)}
              />
            </div>
          </>
        ) : (
          <>
            <div style={{ marginTop: 6 }} className="pair">
              <input
                value={code}
                placeholder="Code from screen"
                maxLength={6}
                aria-label="Pairing code"
                disabled={!canEdit}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
              />
              <ActionButton
                label="Pair"
                pendingLabel="Pairing…"
                disabled={!canEdit || code.trim().length < 6}
                onAction={() => onPair(screen.id, code)}
              />
            </div>
          </>
        )}
      </div>
      <div className="screen-actions">
        <button className="btn alt" type="button" onClick={() => onDesign(screen)}>
          Edit screen
        </button>
        <ActionButton
          className="btn alt"
          label="Delete"
          confirmLabel="Confirm delete"
          pendingLabel="Deleting…"
          disabled={!canEdit}
          onAction={() => onDelete(screen.id)}
        />
      </div>
    </div>
  );
}
