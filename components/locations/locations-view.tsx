"use client";

import { useEffect, useId, useRef, useState } from "react";

import { ActionButton } from "@/components/ui/action-button";
import { nowPlayingName } from "@/lib/menu/schedule";
import type { LocationRecord, PlaylistRecord, ScheduleRuleRecord, ScreenRecord } from "@/lib/menu/types";

type LocationsViewProps = {
  locations: LocationRecord[];
  screens: ScreenRecord[];
  playlists: PlaylistRecord[];
  rulesByScreen: Record<string, ScheduleRuleRecord[]>;
  canEdit: boolean;
  onAdd: (name: string) => Promise<boolean>;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => Promise<void>;
  onInvalid: (message: string) => void;
};

export function LocationsView({
  locations,
  screens,
  playlists,
  rulesByScreen,
  canEdit,
  onAdd,
  onRename,
  onDelete,
  onInvalid,
}: LocationsViewProps) {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [formError, setFormError] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!isAddOpen) return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [isAddOpen]);

  useEffect(() => {
    if (!isAddOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || isAdding) return;
      event.preventDefault();
      setIsAddOpen(false);
      setDraftName("");
      setFormError("");
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isAddOpen, isAdding]);

  function openAddModal() {
    setDraftName("");
    setFormError("");
    setIsAddOpen(true);
  }

  function closeAddModal() {
    if (isAdding) return;
    setIsAddOpen(false);
    setDraftName("");
    setFormError("");
  }

  async function submitAdd() {
    const trimmed = draftName.trim();
    if (!trimmed) {
      setFormError("Enter a location name.");
      inputRef.current?.focus();
      return;
    }
    setFormError("");
    setIsAdding(true);
    try {
      const saved = await onAdd(trimmed);
      if (!saved) return;
      setIsAddOpen(false);
      setDraftName("");
    } finally {
      setIsAdding(false);
    }
  }

  return (
    <>
      <div className="hd">
        <h1>Locations</h1>
        <button type="button" className="btn" disabled={!canEdit} onClick={openAddModal}>
          Add location
        </button>
      </div>
      <p className="mut" style={{ margin: "6px 0 16px" }}>
        Group screens by where they are. Rename a location here and every screen in it updates.
      </p>
      {locations.length === 0 ? <p className="mut empty">No locations yet.</p> : null}
      {locations.map((location) => {
        const inPlace = screens.filter((screen) => screen.place === location.name);
        return (
          <div key={location.id} className="card">
            <div className="hd">
              <input
                key={location.name}
                className="nm"
                defaultValue={location.name}
                disabled={!canEdit}
                maxLength={120}
                aria-label="Location name"
                style={{ maxWidth: 320, fontWeight: 600 }}
                onBlur={(event) => {
                  const next = event.target.value.trim();
                  if (!next) {
                    event.target.value = location.name;
                    onInvalid("A location needs a name.");
                    return;
                  }
                  if (next !== location.name) onRename(location.id, next);
                }}
              />
              <ActionButton
                className="btn alt"
                label="Remove"
                confirmLabel="Confirm remove"
                pendingLabel="Removing…"
                disabled={!canEdit}
                onAction={() => onDelete(location.id)}
              />
            </div>
            <p className="mut" style={{ margin: "8px 0 0" }}>
              {inPlace.length === 0
                ? "No screens yet. Set a screen's location in its editor."
                : inPlace
                    .map(
                      (screen) =>
                        `${screen.name} (${nowPlayingName(rulesByScreen[screen.id] ?? [], screen.defaultPlaylistId, playlists)})`,
                    )
                    .join(", ")}
            </p>
          </div>
        );
      })}

      {isAddOpen ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeAddModal();
          }}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
          >
            <h2 id={titleId} className="modal-title">
              New location
            </h2>
            <p id={descId} className="mut modal-desc">
              Name a place so you can group screens there.
            </p>
            <label className="field-label" htmlFor="location-name-input">
              Name
            </label>
            <input
              ref={inputRef}
              id="location-name-input"
              value={draftName}
              maxLength={120}
              disabled={isAdding}
              placeholder="e.g. Downtown patio"
              aria-invalid={formError ? true : undefined}
              aria-describedby={formError ? "location-name-error" : undefined}
              onChange={(event) => {
                setDraftName(event.target.value);
                if (formError) setFormError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void submitAdd();
                }
              }}
            />
            {formError ? (
              <p id="location-name-error" className="err" style={{ marginTop: 8 }}>
                {formError}
              </p>
            ) : null}
            <div className="modal-actions">
              <button type="button" className="btn alt" disabled={isAdding} onClick={closeAddModal}>
                Cancel
              </button>
              <button
                type="button"
                className={isAdding ? "btn busy" : "btn"}
                disabled={isAdding}
                aria-busy={isAdding || undefined}
                onClick={() => {
                  void submitAdd();
                }}
              >
                {isAdding ? <span className="btn-spinner" aria-hidden /> : null}
                {isAdding ? "Adding…" : "Add location"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
