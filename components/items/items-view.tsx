"use client";

import { useRef, useState } from "react";

import { ItemPhoto } from "@/components/board/item-photo";
import { fileFromMediaAsset, MediaPickerModal } from "@/components/media/media-picker-modal";
import type { MediaLibrary } from "@/components/media/use-media-library";
import type { ItemsLibrary } from "@/components/items/use-items-library";
import { ActionButton } from "@/components/ui/action-button";
import { MAX_ITEM_IMAGE_BYTES } from "@/lib/menu/item-image";
import type { ItemImageStyle, MediaAssetRecord, MenuItem } from "@/lib/menu/types";

type ItemsViewProps = {
  itemsLibrary: ItemsLibrary;
  /** Category suggestions come from the full list so they do not shrink with search or paging. */
  categories: string[];
  /** Error from the full dashboard list (pickers). The paged list shows its own error. */
  itemsError: string | null;
  media: MediaAssetRecord[];
  library: MediaLibrary;
  canEdit: boolean;
  onAdd: () => Promise<void>;
  onSample: () => Promise<void>;
  onName: (id: string, name: string) => void;
  onPrice: (id: string, price: number) => void;
  onCategory: (id: string, category: string) => void;
  onAvailability: (item: MenuItem) => void;
  onUploadImage: (id: string, file: File) => Promise<void>;
  onUploadMedia: (file: File) => Promise<void>;
  onImageStyle: (id: string, style: ItemImageStyle) => Promise<void>;
  onRemoveImage: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onInvalid: (message: string) => void;
};

export function ItemsView(props: ItemsViewProps) {
  const library = props.itemsLibrary;
  const items = library.items;
  const isEmpty = items.length === 0 && library.status === "ready" && library.query === "";
  const isNoMatch = items.length === 0 && library.status === "ready" && library.query !== "";
  const isFirstLoad = items.length === 0 && library.status === "loading";
  const showFirstError = items.length === 0 && library.status === "error";
  const showMoreError = items.length > 0 && library.error !== null;
  return (
    <>
      <div className="hd">
        <h1>Menu items</h1>
        <div className="pair">
          <ActionButton
            label="Add item"
            pendingLabel="Adding…"
            disabled={!props.canEdit}
            onAction={props.onAdd}
          />
        </div>
      </div>
      <p className="mut" style={{ margin: "6px 0 16px" }}>
        These items appear on your menu board zones. Add a photo, change a price, or mark something sold out and every screen updates within about 30 seconds.
      </p>
      {props.itemsError ? <p className="mut" role="alert">{props.itemsError}</p> : null}
      <datalist id="categories">
        {props.categories.map((category) => <option key={category} value={category} />)}
      </datalist>
      <input
        type="search"
        aria-label="Search menu items"
        placeholder="Search by name or category"
        value={library.query}
        maxLength={80}
        onChange={(event) => library.setQuery(event.target.value)}
        style={{ margin: "0 0 12px", maxWidth: 320 }}
      />
      {items.length > 0 ? (
        <p className="mut" style={{ margin: "0 0 8px" }} aria-live="polite">
          Showing {items.length} of {library.total} {library.total === 1 ? "item" : "items"}
        </p>
      ) : null}
      {isFirstLoad ? <p className="mut">Loading items…</p> : null}
      {showFirstError ? (
        <p className="mut" role="alert">
          <span>{library.error ?? "Could not load menu items."}</span>{" "}
          <button className="btn alt" type="button" onClick={library.retry}>Retry</button>
        </p>
      ) : null}
      {isEmpty ? (
        <>
          <p className="mut empty">No items yet. Add your first item, or start with a sample menu you can edit.</p>
          <ActionButton
            label="Add a sample menu"
            pendingLabel="Adding…"
            disabled={!props.canEdit}
            onAction={props.onSample}
          />
        </>
      ) : null}
      {isNoMatch ? <p className="mut empty">No items match that search.</p> : null}
      {items.length > 0 ? (
        <div aria-busy={library.isLoadingMore || undefined}>
          <div className="irow ih"><span>Item</span><span>Price</span><span>Category</span><span>Status</span><span /></div>
          {items.map((item) => (
            <div className="item-card" key={item.id}>
              <ItemRow item={item} {...props} />
            </div>
          ))}
        </div>
      ) : null}
      {showMoreError ? (
        <p className="mut" role="alert">
          <span>{library.error}</span>{" "}
          <button className="btn alt" type="button" onClick={library.retry}>Retry</button>
        </p>
      ) : null}
      {library.hasMore ? (
        <button
          className={library.isLoadingMore ? "btn alt busy" : "btn alt"}
          type="button"
          disabled={library.isLoadingMore}
          aria-busy={library.isLoadingMore || undefined}
          onClick={library.loadMore}
        >
          {library.isLoadingMore ? <span className="btn-spinner" aria-hidden /> : null}
          {library.isLoadingMore ? "Loading…" : "Load more"}
        </button>
      ) : null}
    </>
  );
}

function ItemRow({
  item,
  media,
  library,
  canEdit,
  onName,
  onPrice,
  onCategory,
  onAvailability,
  onUploadImage,
  onUploadMedia,
  onImageStyle,
  onRemoveImage,
  onDelete,
  onInvalid,
}: ItemsViewProps & { item: MenuItem }) {
  return (
    <>
    <div className="irow">
      <input
        key={item.name}
        aria-label="Item name"
        defaultValue={item.name}
        disabled={!canEdit}
        maxLength={120}
        onBlur={(event) => {
          const name = event.target.value.trim();
          if (!name) {
            event.target.value = item.name;
            onInvalid("An item needs a name.");
            return;
          }
          if (name !== item.name) onName(item.id, name);
        }}
      />
      <input
        key={item.price}
        aria-label="Price"
        type="number"
        step="0.01"
        min="0"
        defaultValue={item.price}
        disabled={!canEdit}
        onBlur={(event) => {
          const price = Math.max(0, Number.parseFloat(event.target.value) || 0);
          if (price !== item.price) onPrice(item.id, price);
        }}
      />
      <input
        key={item.category}
        aria-label="Category"
        list="categories"
        defaultValue={item.category}
        disabled={!canEdit}
        maxLength={80}
        onBlur={(event) => {
          const category = event.target.value.trim() || "Other";
          if (category !== item.category) onCategory(item.id, category);
        }}
      />
      <button className="btn alt" type="button" disabled={!canEdit} onClick={() => onAvailability(item)}>
        {item.available ? "Available" : "Sold out"}
      </button>
      <ActionButton
        className="btn alt"
        label="Remove"
        confirmLabel="Confirm"
        pendingLabel="Removing…"
        disabled={!canEdit}
        onAction={() => onDelete(item.id)}
      />
    </div>
    <ItemImageEditor
      key={item.image ? `${item.image.src}:${item.image.updatedAt}` : "none"}
      item={item}
      media={media}
      library={library}
      canEdit={canEdit}
      onUploadImage={onUploadImage}
      onUploadMedia={onUploadMedia}
      onImageStyle={onImageStyle}
      onRemoveImage={onRemoveImage}
      onInvalid={onInvalid}
    />
    </>
  );
}

function ItemImageEditor({
  item,
  media,
  library,
  canEdit,
  onUploadImage,
  onUploadMedia,
  onImageStyle,
  onRemoveImage,
  onInvalid,
}: {
  item: MenuItem;
  media: MediaAssetRecord[];
  library: MediaLibrary;
  canEdit: boolean;
  onUploadImage: (id: string, file: File) => Promise<void>;
  onUploadMedia: (file: File) => Promise<void>;
  onImageStyle: (id: string, style: ItemImageStyle) => Promise<void>;
  onRemoveImage: (id: string) => Promise<void>;
  onInvalid: (message: string) => void;
}) {
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isRemovingPhoto, setIsRemovingPhoto] = useState(false);
  const [draft, setDraft] = useState<ItemImageStyle | null>(null);
  const draftRef = useRef<ItemImageStyle | null>(null);
  const image = item.image;
  const style = draft ?? (image ? { radius: image.radius, fit: image.fit, borderWidth: image.borderWidth, borderColor: image.borderColor } : null);

  function updateDraft(next: ItemImageStyle) {
    draftRef.current = next;
    setDraft(next);
  }

  async function applyFile(file: File) {
    if (file.size > MAX_ITEM_IMAGE_BYTES) {
      throw new Error("Use an image up to 8 MB.");
    }
    setIsUploading(true);
    try {
      await onUploadImage(item.id, file);
    } finally {
      setIsUploading(false);
    }
  }

  function commitStyle(next: ItemImageStyle | null) {
    if (!image || !next) return;
    if (next.radius === image.radius && next.fit === image.fit && next.borderWidth === image.borderWidth && next.borderColor === image.borderColor) return;
    void onImageStyle(item.id, next);
  }

  if (!canEdit && !image) return null;

  return (
    <div className="item-image">
      {image && style ? <ItemPhoto image={{ ...image, ...style }} alt={`Photo of ${item.name}`} variant="thumb" /> : null}
      {canEdit ? (
        <button
          type="button"
          className={isUploading ? "btn alt busy" : "btn alt"}
          disabled={isUploading}
          aria-busy={isUploading || undefined}
          onClick={() => setIsPickerOpen(true)}
        >
          {isUploading ? <span className="btn-spinner" aria-hidden /> : null}
          {isUploading ? "Saving photo…" : image ? "Replace photo" : "Add photo"}
        </button>
      ) : null}
      {canEdit ? (
        <MediaPickerModal
          open={isPickerOpen}
          media={media}
          library={library}
          canUpload={canEdit && !isUploading}
          title={image ? "Replace photo" : "Add photo"}
          description="Choose an image from your media library, or upload a new one."
          confirmLabel="Use photo"
          maxSelections={1}
          onClose={() => setIsPickerOpen(false)}
          onUpload={onUploadMedia}
          onInvalid={onInvalid}
          onConfirm={async (assets) => {
            const asset = assets[0];
            if (!asset) return;
            const file = await fileFromMediaAsset(asset);
            await applyFile(file);
          }}
        />
      ) : null}
      {canEdit && image && style ? (
        <>
          <label>
            Corners
            <input
              type="range"
              min={0}
              max={50}
              step={1}
              aria-label={`Corner radius for ${item.name}`}
              value={style.radius}
              onChange={(event) => updateDraft({ ...style, radius: Number(event.target.value) })}
              onPointerUp={() => commitStyle(draftRef.current)}
              onKeyUp={() => commitStyle(draftRef.current)}
              onBlur={() => commitStyle(draftRef.current)}
            />
          </label>
          <label>
            Fit
            <select
              aria-label={`Photo fit for ${item.name}`}
              value={style.fit}
              onChange={(event) => {
                const fit: ItemImageStyle["fit"] = event.target.value === "contain" ? "contain" : "cover";
                const next = { ...style, fit };
                updateDraft(next);
                commitStyle(next);
              }}
            >
              <option value="cover">Cover</option>
              <option value="contain">Contain</option>
            </select>
          </label>
          <label>
            Border
            <input
              type="range"
              min={0}
              max={8}
              step={1}
              aria-label={`Border width for ${item.name}`}
              value={style.borderWidth}
              onChange={(event) => updateDraft({ ...style, borderWidth: Number(event.target.value) })}
              onPointerUp={() => commitStyle(draftRef.current)}
              onKeyUp={() => commitStyle(draftRef.current)}
              onBlur={() => commitStyle(draftRef.current)}
            />
          </label>
          <label>
            Border color
            <input
              type="color"
              aria-label={`Border color for ${item.name}`}
              value={style.borderColor}
              onChange={(event) => updateDraft({ ...style, borderColor: event.target.value })}
              onBlur={() => commitStyle(draftRef.current)}
            />
          </label>
          <ActionButton
            className="btn alt"
            label="Remove photo"
            pendingLabel="Removing…"
            disabled={isUploading || isRemovingPhoto}
            onAction={async () => {
              setIsRemovingPhoto(true);
              try {
                await onRemoveImage(item.id);
              } finally {
                setIsRemovingPhoto(false);
              }
            }}
          />
        </>
      ) : null}
    </div>
  );
}
