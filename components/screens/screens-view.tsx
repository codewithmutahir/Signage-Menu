"use client";

import { memo, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { MenuBoard } from "@/components/board/menu-board";
import { ActionButton } from "@/components/ui/action-button";
import { useHasBeenInView } from "@/components/ui/use-has-been-in-view";
import { zonesForScreen } from "@/lib/menu/design";
import { formatTimeAgo, ONLINE_WINDOW_MS } from "@/lib/menu/format";
import type { MenuItem, ScreenRecord, Zone } from "@/lib/menu/types";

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

type RowProps = Pick<ScreensViewProps, "canEdit" | "items" | "onRename" | "onDesign" | "onPair" | "onUnpair" | "onDelete" | "onInvalid"> & {
  screen: ScreenRecord;
};

// Thumbnails are only previews; a full 5000-item menu per screen freezes the page.
const THUMB_ITEM_LIMIT = 40;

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
  // Photos are the expensive part: each one is a network fetch and decode. Thumbnails show text only.
  const thumbItems = useMemo(
    () => props.items.slice(0, THUMB_ITEM_LIMIT).map((item) => (item.image ? { ...item, image: null } : item)),
    [props.items],
  );
  // Parent passes new callbacks on every render; forward through a ref so rows keep stable props and memo works.
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });
  const handlers = useMemo(
    () => ({
      onRename: (id: string, name: string) => latest.current.onRename(id, name),
      onDesign: (screen: ScreenRecord) => latest.current.onDesign(screen),
      onPair: (id: string, code: string) => latest.current.onPair(id, code),
      onUnpair: (id: string) => latest.current.onUnpair(id),
      onDelete: (id: string) => latest.current.onDelete(id),
      onInvalid: (message: string) => latest.current.onInvalid(message),
    }),
    [],
  );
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
        props.screens.map((screen) => (
          <ScreenRow key={screen.id} screen={screen} items={thumbItems} canEdit={props.canEdit} {...handlers} />
        ))
      )}
    </>
  );
}

const ScreenRow = memo(function ScreenRow({
  screen,
  items,
  canEdit,
  onRename,
  onDesign,
  onPair,
  onUnpair,
  onDelete,
  onInvalid,
}: RowProps) {
  const [code, setCode] = useState("");
  const seenAt = screen.lastSeen ? new Date(screen.lastSeen).getTime() : Number.NaN;
  const elapsedMs = Date.now() - seenAt;
  const isOnline = Number.isFinite(seenAt) && elapsedMs < ONLINE_WINDOW_MS;
  const zones = useMemo(() => zonesForScreen(screen.zones), [screen.zones]);
  const isPortrait = screen.orientation === "portrait";
  const isPaired = Boolean(screen.lastSeen);
  const previewRef = useRef<HTMLDivElement>(null);
  const showPreview = useHasBeenInView(previewRef);

  return (
    <div className="row screen-row">
      <div ref={previewRef} className={isPortrait ? "stage th p" : "stage th"} aria-hidden>
        {showPreview ? (
          <MenuBoard className="screen-thumb" orientation={screen.orientation} zones={zones} items={items} isPreview />
        ) : null}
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
});
