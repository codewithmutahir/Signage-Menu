"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

import type { MediaAssetRecord } from "@/lib/menu/types";
import type { MediaLibrary } from "@/components/media/use-media-library";

export type MediaPickerModalProps = {
  open: boolean;
  media: MediaAssetRecord[];
  library: MediaLibrary;
  canUpload: boolean;
  title?: string;
  description?: string;
  confirmLabel?: string;
  /** 1 = single select (default). Higher values allow multi-select up to the limit. */
  maxSelections?: number;
  onClose: () => void;
  onConfirm: (assets: MediaAssetRecord[]) => void | Promise<void>;
  onUpload: (file: File) => Promise<void>;
  onInvalid?: (message: string) => void;
};

function displayNameFor(file: File): string {
  return (file.name || "Image").replace(/\.[^.]+$/, "").slice(0, 120) || "Image";
}

export function MediaPickerModal({
  open,
  media,
  library,
  canUpload,
  title = "Choose images",
  description = "Pick from your library, or upload new images.",
  confirmLabel,
  maxSelections = 1,
  onClose,
  onConfirm,
  onUpload,
  onInvalid,
}: MediaPickerModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingNames, setPendingNames] = useState<string[]>([]);
  const [isConfirming, setIsConfirming] = useState(false);
  const titleId = useId();
  const descId = useId();
  const knownIdsRef = useRef<Set<string>>(new Set());
  const autoSelectUploadsRef = useRef(false);
  const isBusy = pendingNames.length > 0 || isConfirming;
  const limit = Math.max(1, maxSelections);
  const isMulti = limit > 1;
  const selectedAssets = useMemo(
    () => media.filter((asset) => selectedIds.includes(asset.id)),
    [media, selectedIds],
  );
  const actionLabel =
    confirmLabel ??
    (selectedAssets.length <= 1 ? "Use image" : `Use ${selectedAssets.length} images`);

  useEffect(() => {
    if (!open) return;
    setSelectedIds([]);
    setPendingNames([]);
    setIsConfirming(false);
    autoSelectUploadsRef.current = false;
    knownIdsRef.current = new Set(media.map((asset) => asset.id));
    // Reset only when the dialog opens; media updates are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally omit media
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const known = knownIdsRef.current;
    const fresh = media.filter((asset) => !known.has(asset.id));
    knownIdsRef.current = new Set(media.map((asset) => asset.id));
    if (!autoSelectUploadsRef.current || fresh.length === 0) return;
    autoSelectUploadsRef.current = false;
    setSelectedIds((current) => {
      if (!isMulti) return fresh[0] ? [fresh[0].id] : current;
      const merged = [...current];
      for (const asset of fresh) {
        if (merged.includes(asset.id)) continue;
        if (merged.length >= limit) break;
        merged.push(asset.id);
      }
      return merged;
    });
  }, [media, open, isMulti, limit]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || isBusy) return;
      event.preventDefault();
      onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, isBusy, onClose]);

  if (!open) return null;

  function toggle(id: string) {
    if (isBusy) return;
    setSelectedIds((current) => {
      if (current.includes(id)) return current.filter((value) => value !== id);
      if (!isMulti) return [id];
      if (current.length >= limit) {
        onInvalid?.(`You can select up to ${limit}.`);
        return current;
      }
      return [...current, id];
    });
  }

  async function handleUpload(files: File[]) {
    if (!canUpload || isBusy || files.length === 0) return;
    const queue = isMulti ? files : files.slice(0, 1);
    autoSelectUploadsRef.current = true;
    setPendingNames(queue.map(displayNameFor));
    try {
      for (const file of queue) {
        await onUpload(file);
        setPendingNames((current) => current.slice(1));
      }
    } catch (error) {
      onInvalid?.(error instanceof Error ? error.message : "Could not upload the image.");
      setPendingNames([]);
      autoSelectUploadsRef.current = false;
    }
  }

  async function handleConfirm() {
    if (selectedAssets.length === 0 || isBusy) return;
    setIsConfirming(true);
    try {
      await onConfirm(selectedAssets);
      onClose();
    } catch (error) {
      onInvalid?.(error instanceof Error ? error.message : "Could not use that image.");
    } finally {
      setIsConfirming(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isBusy) onClose();
      }}
    >
      <div
        className="modal media-picker-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <div className="media-picker-head">
          <div>
            <h2 id={titleId} className="modal-title">
              {title}
            </h2>
            <p id={descId} className="mut modal-desc">
              {description}
              {isMulti ? ` Select up to ${limit}.` : ""}
            </p>
          </div>
          {canUpload ? (
            <label className={isBusy ? "btn busy" : "btn"} style={{ margin: 0 }}>
              {pendingNames.length > 0 ? `Uploading… (${pendingNames.length})` : "Upload"}
              <input
                className="file-input"
                type="file"
                accept="image/jpeg,image/jpg,image/pjpeg,image/jfif,.jfif,.jpg,.jpeg,image/png,image/webp,image/gif"
                multiple={isMulti}
                disabled={isBusy}
                aria-label="Upload images to library"
                onChange={(event) => {
                  const files = [...(event.target.files ?? [])];
                  event.target.value = "";
                  void handleUpload(files);
                }}
              />
            </label>
          ) : null}
        </div>

        <div style={{ margin: "0 0 10px" }}>
          <input
            type="search"
            value={library.query}
            placeholder="Search images by name"
            aria-label="Search images by name"
            onChange={(event) => library.setQuery(event.target.value)}
            style={{ maxWidth: 260 }}
          />
        </div>

        {library.status === "error" && media.length === 0 ? (
          <div role="alert" className="mut media-picker-empty">
            <span>{library.error ?? "Could not load the media library."}</span>{" "}
            <button className="btn alt" type="button" onClick={library.retry}>
              Retry
            </button>
          </div>
        ) : null}

        <div className="media-picker-grid" aria-busy={isBusy || library.isLoadingMore || undefined}>
          {pendingNames.map((name, index) => (
            <figure key={`pending-${name}-${index}`} className="media-picker-card is-pending" aria-label={`Uploading ${name}`}>
              <span className="sk-thumb" />
              <figcaption>
                <span>{name}</span>
              </figcaption>
            </figure>
          ))}
          {media.length === 0 && pendingNames.length === 0 && library.status === "ready" ? (
            <p className="mut media-picker-empty">
              {library.query.trim() ? "No images match that search." : "No images yet. Upload one to get started."}
            </p>
          ) : null}
          {media.map((asset) => {
            const isSelected = selectedIds.includes(asset.id);
            return (
              <button
                key={asset.id}
                type="button"
                className={isSelected ? "media-picker-card is-selected" : "media-picker-card"}
                disabled={isBusy}
                aria-pressed={isSelected}
                onClick={() => toggle(asset.id)}
                onDoubleClick={() => {
                  if (isBusy) return;
                  if (!isMulti) {
                    setSelectedIds([asset.id]);
                    void (async () => {
                      setIsConfirming(true);
                      try {
                        await onConfirm([asset]);
                        onClose();
                      } catch (error) {
                        onInvalid?.(error instanceof Error ? error.message : "Could not use that image.");
                      } finally {
                        setIsConfirming(false);
                      }
                    })();
                  }
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={asset.src} alt="" />
                <span className="media-picker-name" title={asset.name}>
                  {asset.name}
                </span>
                {isSelected ? <span className="media-picker-check" aria-hidden>✓</span> : null}
              </button>
            );
          })}
        </div>

        {library.error && library.status === "ready" ? (
          <div role="alert" className="mut" style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <span>{library.error}</span>
            <button className="btn alt" type="button" onClick={library.retry}>
              Retry
            </button>
          </div>
        ) : null}

        {library.hasMore ? (
          <div style={{ textAlign: "center", margin: "8px 0" }}>
            <button
              type="button"
              className={library.isLoadingMore ? "btn alt busy" : "btn alt"}
              aria-busy={library.isLoadingMore || undefined}
              onClick={library.loadMore}
            >
              {library.isLoadingMore ? "Loading…" : "Load more"}
            </button>
          </div>
        ) : null}

        <div className="modal-actions">
          <button type="button" className="btn alt" disabled={isBusy} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={isConfirming ? "btn busy" : "btn"}
            disabled={isBusy || selectedAssets.length === 0}
            aria-busy={isConfirming || undefined}
            onClick={() => {
              void handleConfirm();
            }}
          >
            {isConfirming ? <span className="btn-spinner" aria-hidden /> : null}
            {isConfirming ? "Working…" : actionLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Build a File from a library asset so callers can reuse existing upload APIs. */
export async function fileFromMediaAsset(asset: MediaAssetRecord): Promise<File> {
  const response = await fetch(asset.src);
  if (!response.ok) throw new Error("Could not load that image.");
  const blob = await response.blob();
  if (blob.size <= 0) throw new Error("Could not load that image.");
  const type = blob.type || "image/jpeg";
  const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : type.includes("gif") ? "gif" : "jpg";
  const base = (asset.name || "image").replace(/\.[^.]+$/, "").slice(0, 80) || "image";
  return new File([blob], `${base}.${ext}`, { type });
}
