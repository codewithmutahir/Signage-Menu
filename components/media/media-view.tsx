"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type { MediaAssetRecord, MediaStorageUsage } from "@/lib/menu/types";
import type { MediaLibrary } from "@/components/media/use-media-library";

type PendingUpload = {
  id: string;
  name: string;
};

type MediaViewProps = {
  media: MediaAssetRecord[];
  storage: MediaStorageUsage | null;
  library: MediaLibrary;
  canEdit: boolean;
  onUploadFile: (file: File) => Promise<void>;
  onDelete: (ids: string[]) => Promise<void>;
};

function formatStorageLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
}

function displayNameFor(file: File): string {
  return (file.name || "Image").replace(/\.[^.]+$/, "").slice(0, 120) || "Image";
}

export function MediaView({ media, storage, library, canEdit, onUploadFile, onDelete }: MediaViewProps) {
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [removingIds, setRemovingIds] = useState<string[]>([]);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const isUploading = pending.length > 0;
  const isRemoving = removingIds.length > 0;
  const isBusy = isUploading || isRemoving;
  const isFull = Boolean(storage && storage.remainingBytes <= 0);
  const canUpload = canEdit && !isFull && !isBusy;
  const usedLabel = storage ? formatStorageLabel(storage.usedBytes) : null;
  const limitLabel = storage ? formatStorageLabel(storage.limitBytes) : null;
  const usedRatio = storage && storage.limitBytes > 0 ? Math.min(1, storage.usedBytes / storage.limitBytes) : 0;
  const isEmpty = media.length === 0 && pending.length === 0 && library.status === "ready";
  const isFirstLoad = media.length === 0 && library.status === "loading";
  const showFirstError = media.length === 0 && library.status === "error";
  const showMoreError = media.length > 0 && library.status === "ready" && library.error !== null;
  const mediaIds = useMemo(() => media.map((asset) => asset.id), [media]);
  const selectedCount = selectedIds.length;
  const allSelected = media.length > 0 && selectedCount === media.length;
  const someSelected = selectedCount > 0 && !allSelected;
  const removingSet = useMemo(() => new Set(removingIds), [removingIds]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  useEffect(() => {
    const available = new Set(mediaIds);
    setSelectedIds((current) => {
      const next = current.filter((id) => available.has(id));
      return next.length === current.length ? current : next;
    });
  }, [mediaIds]);

  useEffect(() => {
    if (!selectAllRef.current) return;
    selectAllRef.current.indeterminate = someSelected;
  }, [someSelected]);

  function toggleSelected(id: string) {
    if (isBusy) return;
    setSelectedIds((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));
  }

  function toggleSelectAll() {
    if (isBusy || media.length === 0) return;
    setSelectedIds(allSelected ? [] : media.map((asset) => asset.id));
  }

  async function removeIds(ids: string[]) {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length === 0 || isBusy) return;
    setRemovingIds(uniqueIds);
    try {
      await onDelete(uniqueIds);
      setSelectedIds((current) => current.filter((id) => !uniqueIds.includes(id)));
    } finally {
      setRemovingIds([]);
    }
  }

  return (
    <>
      <div className="hd">
        <h1>Media library</h1>
        <label
          className="btn"
          style={{ margin: 0, cursor: canUpload ? "pointer" : "not-allowed", opacity: canUpload ? 1 : 0.55 }}
        >
          {isUploading ? `Uploading… (${pending.length})` : "Upload images"}
          <input
            type="file"
            accept="image/*,.jfif,.jfi"
            multiple
            hidden
            disabled={!canUpload}
            onChange={(event) => {
              const files = event.target.files;
              if (!files || files.length === 0) return;
              const selected = Array.from(files);
              const placeholders = selected.map((file, index) => ({
                id: `upload-${Date.now()}-${index}`,
                name: displayNameFor(file),
              }));
              setPending(placeholders);
              event.target.value = "";
              void (async () => {
                for (let index = 0; index < selected.length; index += 1) {
                  const placeholderId = placeholders[index]?.id;
                  try {
                    await onUploadFile(selected[index]!);
                  } finally {
                    if (placeholderId) {
                      setPending((current) => current.filter((item) => item.id !== placeholderId));
                    }
                  }
                }
              })();
            }}
          />
        </label>
      </div>
      <p className="mut" style={{ margin: "6px 0 10px" }}>
        Images you upload here can be used on any screen. Each file can be up to 8 MB
        {limitLabel
          ? `, and this business can use up to ${limitLabel} total across media, item photos, and slides`
          : ""}.
      </p>
      {storage && usedLabel && limitLabel ? (
        <div style={{ margin: "0 0 16px", maxWidth: 420 }}>
          <div className="mut" style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 6 }}>
            <span>
              {usedLabel} of {limitLabel} used
            </span>
            <span>{Math.round(usedRatio * 100)}%</span>
          </div>
          <div
            aria-hidden="true"
            style={{
              height: 8,
              borderRadius: 999,
              background: "color-mix(in srgb, currentColor 12%, transparent)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${Math.max(usedRatio > 0 ? 2 : 0, usedRatio * 100)}%`,
                height: "100%",
                borderRadius: 999,
                background: isFull ? "#b42318" : "color-mix(in srgb, currentColor 55%, transparent)",
              }}
            />
          </div>
          {isFull ? (
            <p className="mut" style={{ margin: "8px 0 0", color: "#b42318" }}>
              Storage is full. Remove images to free space before uploading more.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="mg-toolbar">
        <input
          type="search"
          value={library.query}
          placeholder="Search images by name"
          aria-label="Search images by name"
          onChange={(event) => library.setQuery(event.target.value)}
          style={{ maxWidth: 260 }}
        />
      </div>
      {media.length > 0 ? (
        <p className="mut" style={{ margin: "0 0 8px" }} aria-live="polite">
          Showing {media.length} of {library.total} {library.total === 1 ? "image" : "images"}
        </p>
      ) : null}

      {showFirstError ? (
        <div role="alert" className="mut" style={{ display: "flex", gap: 12, alignItems: "center", margin: "8px 0" }}>
          <span>{library.error ?? "Could not load the media library."}</span>
          <button className="btn alt" type="button" onClick={library.retry}>
            Retry
          </button>
        </div>
      ) : null}

      {canEdit && media.length > 0 ? (
        <div className="mg-toolbar">
          <label className="mg-select-all">
            <input
              ref={selectAllRef}
              type="checkbox"
              checked={allSelected}
              disabled={isBusy}
              onChange={toggleSelectAll}
            />
            <span>{allSelected ? "Deselect all" : "Select all"}</span>
          </label>
          {selectedCount > 0 ? (
            <>
              <span className="mut">
                {selectedCount} selected
                {isRemoving ? ` · Removing…` : ""}
              </span>
              <button
                className={isRemoving ? "btn alt busy" : "btn alt"}
                type="button"
                disabled={isBusy}
                aria-busy={isRemoving || undefined}
                onClick={() => {
                  void removeIds(selectedIds);
                }}
              >
                {isRemoving ? <span className="btn-spinner" aria-hidden /> : null}
                {isRemoving ? `Removing ${removingIds.length}…` : `Remove selected (${selectedCount})`}
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="mg" aria-busy={isBusy || isFirstLoad || library.isLoadingMore || undefined}>
        {isFirstLoad ? <p className="mut">Loading images…</p> : null}
        {isEmpty ? (
          <p className="mut">{library.query.trim() ? "No images match that search." : "No images yet."}</p>
        ) : null}
        {pending.map((item) => (
          <figure key={item.id} aria-label={`Uploading ${item.name}`}>
            <span className="sk-thumb" />
            <figcaption>
              <span className="sk-line name" aria-hidden="true" />
              <span className="sk-line action" aria-hidden="true" />
            </figcaption>
          </figure>
        ))}
        {media.map((asset) => {
          const isSelected = selectedSet.has(asset.id);
          const isCardRemoving = removingSet.has(asset.id);
          const classes = [
            isSelected ? "is-selected" : "",
            isCardRemoving ? "is-removing" : "",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <figure key={asset.id} className={classes || undefined} aria-busy={isCardRemoving}>
              {canEdit ? (
                <input
                  className="sk-check"
                  type="checkbox"
                  checked={isSelected}
                  disabled={isBusy}
                  aria-label={`Select ${asset.name}`}
                  onChange={() => toggleSelected(asset.id)}
                />
              ) : null}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={asset.src} alt={asset.name} />
              {isCardRemoving ? (
                <div className="sk-removing" aria-label={`Removing ${asset.name}`}>
                  <span className="sk-spinner" />
                </div>
              ) : null}
              <figcaption>
                <span title={asset.name}>{asset.name}</span>
                <button
                  className={isCardRemoving ? "btn alt busy" : "btn alt"}
                  type="button"
                  disabled={!canEdit || isBusy}
                  aria-busy={isCardRemoving || undefined}
                  onClick={() => {
                    void removeIds([asset.id]);
                  }}
                >
                  {isCardRemoving ? <span className="btn-spinner" aria-hidden /> : null}
                  {isCardRemoving ? "Removing…" : "Remove"}
                </button>
              </figcaption>
            </figure>
          );
        })}
      </div>

      {showMoreError ? (
        <div role="alert" className="mut" style={{ display: "flex", gap: 12, alignItems: "center", margin: "12px 0" }}>
          <span>{library.error}</span>
          <button className="btn alt" type="button" onClick={library.retry}>
            Retry
          </button>
        </div>
      ) : null}

      {library.hasMore ? (
        <div style={{ margin: "16px 0", textAlign: "center" }}>
          <button
            className={library.isLoadingMore ? "btn alt busy" : "btn alt"}
            type="button"
            aria-busy={library.isLoadingMore || undefined}
            onClick={library.loadMore}
          >
            {library.isLoadingMore ? <span className="btn-spinner" aria-hidden /> : null}
            {library.isLoadingMore ? "Loading…" : "Load more"}
          </button>
        </div>
      ) : null}
    </>
  );
}
