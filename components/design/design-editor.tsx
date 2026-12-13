"use client";

import { cloneElement, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactElement } from "react";

import { MenuBoard } from "@/components/board/menu-board";
import { MediaPickerModal } from "@/components/media/media-picker-modal";
import type { MediaLibrary } from "@/components/media/use-media-library";
import { ActionButton } from "@/components/ui/action-button";
import { SaveHint } from "@/components/ui/save-hint";
import { useAutosave } from "@/hooks/use-autosave";
import { listCategories, resolveCategory } from "@/lib/menu/categories";
import { PRESETS, THEMES, changeZoneType, cloneZones, zoneColors } from "@/lib/menu/design";
import { FONTS, resolveFontId } from "@/lib/menu/fonts";
import { MAX_SIGNAGE_SLIDES } from "@/lib/menu/signage";
import type { LocationRecord, MediaAssetRecord, MenuItem, MenuZone, SignageSlide, SlidesZone, TemplateRecord, Zone } from "@/lib/menu/types";

export type DesignDraft = {
  screenId: string;
  name: string;
  orientation: "landscape" | "portrait";
  place: string;
  zones: Zone[];
  selectedIndex: number;
  isDirty: boolean;
};

/** Only the fields that persist to the screen; place and name save elsewhere. */
export type DesignSavePatch = { zones?: Zone[]; orientation?: DesignDraft["orientation"] };
type DesignAutosaveDraft = { zones: Zone[]; orientation: DesignDraft["orientation"] };

/** Text-like inputs wait this long after the last keystroke before saving. */
const TEXT_SAVE_DELAY_MS = 400;

/** Edits can pass a save delay; selects and toggles save right away. */
type ZoneChange = (zone: Zone, delayMs?: number) => void;

type DesignEditorProps = {
  draft: DesignDraft;
  items: MenuItem[];
  templates: TemplateRecord[];
  locations: LocationRecord[];
  isLocationsLoading: boolean;
  media: MediaAssetRecord[];
  library: MediaLibrary;
  canEdit: boolean;
  onBack: () => void;
  onSave: (patch: DesignSavePatch) => Promise<void>;
  onChange: (draft: DesignDraft) => void;
  onPlace: (place: string) => void;
  onSaveTemplate: (name: string) => Promise<boolean>;
  onDeleteTemplate: (id: string) => Promise<void>;
  onUploadMedia: (file: File) => Promise<void>;
  onInvalid: (message: string) => void;
};

// The platform never changes during a session, so there is nothing to subscribe to.
function subscribeToNothing() {
  return () => {};
}

function getModKey(): string {
  const isApple = /Mac|iPhone|iPad|iPod/.test(navigator.platform) || /Mac OS|Macintosh/.test(navigator.userAgent);
  return isApple ? "⌘" : "Ctrl";
}

// Used during SSR and hydration, where navigator is unavailable.
function getServerModKey(): string {
  return "Ctrl";
}

export function DesignEditor({
  draft,
  items,
  templates,
  locations,
  isLocationsLoading,
  media,
  library,
  canEdit,
  onBack,
  onSave,
  onChange,
  onPlace,
  onSaveTemplate,
  onDeleteTemplate,
  onUploadMedia,
  onInvalid,
}: DesignEditorProps) {
  const [isOverflowing, setIsOverflowing] = useState(false);
  const modKey = useSyncExternalStore(subscribeToNothing, getModKey, getServerModKey);
  const [templateName, setTemplateName] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const canEditRef = useRef(canEdit);
  const zone = draft.zones[draft.selectedIndex] ?? draft.zones[0];
  const categories = listCategories(items);
  const templateValue = selectedTemplate.startsWith("t:") && !templates.some((template) => `t:${template.id}` === selectedTemplate)
    ? ""
    : selectedTemplate;

  const autosave = useAutosave<DesignAutosaveDraft>(
    { zones: draft.zones, orientation: draft.orientation },
    async (field, value) => {
      if (field === "zones" && Array.isArray(value)) {
        await onSave({ zones: value });
        return;
      }
      if (field === "orientation" && (value === "landscape" || value === "portrait")) {
        await onSave({ orientation: value });
      }
    },
  );
  const isSaving = autosave.status.zones === "saving" || autosave.status.orientation === "saving";
  const failedField = autosave.status.zones === "error" ? "zones" : autosave.status.orientation === "error" ? "orientation" : null;

  // Load the autosave draft only when a different screen's design opens.
  useEffect(() => {
    autosave.reset({ zones: draft.zones, orientation: draft.orientation });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync on screen change only
  }, [draft.screenId]);

  function saveAll() {
    if (!canEditRef.current) return;
    autosave.saveField("zones");
    autosave.saveField("orientation");
  }
  const saveAllRef = useRef(saveAll);

  // Refs keep the window Ctrl+S listener (registered once) on the latest values.
  useEffect(() => {
    canEditRef.current = canEdit;
    saveAllRef.current = saveAll;
  });

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== "s") return;
      if (!canEditRef.current) return;
      event.preventDefault();
      saveAllRef.current();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  /** Optimistic: the preview updates now; the save is coalesced by `delayMs`. */
  function commitZones(zones: Zone[], options: { delayMs?: number; selectedIndex?: number } = {}) {
    autosave.setField("zones", zones);
    onChange({
      ...draft,
      isDirty: true,
      zones,
      selectedIndex: options.selectedIndex ?? draft.selectedIndex,
    });
    autosave.saveField("zones", options.delayMs ?? 0);
  }

  const updateZone: ZoneChange = (next, delayMs) => {
    commitZones(
      draft.zones.map((current, index) => (index === draft.selectedIndex ? next : current)),
      { delayMs },
    );
  };

  async function saveTemplate(): Promise<void> {
    const name = templateName.trim();
    try {
      const saved = await onSaveTemplate(name);
      if (saved) setTemplateName("");
    } catch (error) {
      onInvalid(error instanceof Error ? error.message : "Could not save the template.");
    }
  }

  if (!zone) return null;

  return (
    <>
      <div className="hd">
        <button className="btn alt" type="button" onClick={onBack}>Back to screens</button>
        <div className="save-cluster">
          {canEdit ? (
            <span className="kbd-hint" aria-hidden="true">
              <kbd className="kbd-key">{modKey}</kbd>
              <span className="kbd-plus">+</span>
              <kbd className="kbd-key">S</kbd>
            </span>
          ) : null}
          <SaveHint
            status={failedField ? "error" : isSaving ? "saving" : "idle"}
            onRetry={() => {
              if (failedField) autosave.retry(failedField);
            }}
          />
          <button
            type="button"
            className={isSaving ? "btn busy" : "btn"}
            disabled={!canEdit}
            aria-busy={isSaving || undefined}
            aria-keyshortcuts="Control+s Meta+s"
            onClick={saveAll}
          >
            {isSaving ? <span className="btn-spinner" aria-hidden /> : null}
            {isSaving ? "Saving…" : "Save design"}
          </button>
        </div>
      </div>
      <h1 style={{ marginTop: 10 }}>{draft.name}</h1>
      <div className="ed">
        <div>
          <MenuBoard
            className={draft.orientation === "portrait" ? "stagebox p" : "stagebox"}
            orientation={draft.orientation}
            zones={draft.zones}
            items={items}
            selectedIndex={draft.selectedIndex}
            onSelect={(index) => onChange({ ...draft, selectedIndex: index })}
            onOverflowChange={setIsOverflowing}
          />
          <p className="hint">{isOverflowing ? "Some text does not fit even at the smallest size. Try more columns, fewer items or a bigger zone." : ""}</p>
          <p className="mut" style={{ margin: "6px 0 0" }}>Click a zone in the preview to edit it. Text shrinks automatically as you add more items.</p>
        </div>
        <div className="pn">
          <div>
            <Field label="Location">
              <select
                value={draft.place}
                disabled={!canEdit || (isLocationsLoading && locations.length === 0)}
                aria-busy={isLocationsLoading && locations.length === 0}
                onChange={(event) => {
                  const place = event.target.value;
                  onChange({ ...draft, place });
                  onPlace(place);
                }}
              >
                {isLocationsLoading && locations.length === 0 ? (
                  <option value="">Loading locations…</option>
                ) : (
                  <>
                    <option value="">No location</option>
                    {draft.place && !locations.some((location) => location.name === draft.place) ? (
                      <option value={draft.place}>{draft.place}</option>
                    ) : null}
                    {locations.map((location) => (
                      <option key={location.id} value={location.name}>{location.name}</option>
                    ))}
                  </>
                )}
              </select>
            </Field>
            {!isLocationsLoading && locations.length === 0 ? (
              <p className="mut" style={{ margin: "4px 0 0" }}>
                No locations yet. Add them under Locations.
              </p>
            ) : null}
          </div>
          <Field label="Orientation">
            <select
              value={draft.orientation}
              disabled={!canEdit}
              onChange={(event) => {
                const orientation = event.target.value === "portrait" ? "portrait" : "landscape";
                autosave.setField("orientation", orientation);
                onChange({ ...draft, orientation, isDirty: true });
                autosave.saveField("orientation");
              }}
            >
              <option value="landscape">Landscape</option>
              <option value="portrait">Portrait</option>
            </select>
          </Field>
          <Field label="Start from a template">
            <select
              value={templateValue}
              onChange={(event) => {
                const value = event.target.value;
                if (!value) {
                  setSelectedTemplate("");
                  return;
                }
                if (!window.confirm("Replace the current design with this template? Unsaved changes will be lost.")) return;
                const source = value.startsWith("p:")
                  ? PRESETS.find((preset) => preset.id === value.slice(2))
                  : templates.find((template) => template.id === value.slice(2));
                if (!source) return;
                setSelectedTemplate(value);
                commitZones(cloneZones(source.zones), { selectedIndex: 0 });
              }}
            >
              <option value="">Choose a template...</option>
              <optgroup label="Ready-made">
                {PRESETS.map((preset) => <option key={preset.id} value={`p:${preset.id}`}>{preset.name}</option>)}
              </optgroup>
              {templates.length > 0 ? (
                <optgroup label="My templates">
                  {templates.map((template) => <option key={template.id} value={`t:${template.id}`}>{template.name}</option>)}
                </optgroup>
              ) : null}
            </select>
          </Field>
          <h3>Zone {draft.selectedIndex + 1} of {draft.zones.length}</h3>
          <Field label="Content">
            <select
              value={zone.t}
              onChange={(event) => {
                const type = event.target.value;
                if (type !== "menu" && type !== "promo" && type !== "clock" && type !== "slides") return;
                updateZone(changeZoneType(zone, type));
              }}
            >
              <option value="menu">Menu board</option>
              <option value="promo">Promo text</option>
              <option value="clock">Clock</option>
              <option value="slides">Image slides</option>
            </select>
          </Field>
          <div>
            <p className="field-label">Colours</p>
            <div>
              {THEMES.map((theme, index) => (
                <button
                  key={theme.name}
                  className={!zone.color && zone.theme === index ? "sw on" : "sw"}
                  type="button"
                  aria-label={theme.name}
                  style={{ background: theme.background, boxShadow: `inset 0 0 0 5px ${theme.accent}` }}
                  onClick={() => updateZone({ ...zone, theme: index, color: undefined })}
                />
              ))}
              <input
                type="color"
                className={zone.color ? "sw sw-custom on" : "sw sw-custom"}
                aria-label="Custom colour"
                title="Custom colour"
                value={zoneColors(zone).background.toLowerCase()}
                onChange={(event) => updateZone({ ...zone, color: event.target.value.toUpperCase() })}
              />
            </div>
          </div>
          {zone.t !== "slides" ? (
            <Field label="Font">
              <select
                value={resolveFontId(zone.font)}
                onChange={(event) => updateZone({ ...zone, font: resolveFontId(event.target.value) })}
              >
                {FONTS.map((font) => (
                  <option key={font.id} value={font.id}>{font.label}</option>
                ))}
              </select>
            </Field>
          ) : null}
          <ZoneFields
            zone={zone}
            categories={categories}
            items={items}
            media={media}
            library={library}
            canEdit={canEdit}
            onChange={updateZone}
            onUploadMedia={onUploadMedia}
            onInvalid={onInvalid}
          />
          <hr />
          <div>
            <label htmlFor="template-name">Save this design as your own template</label>
            <div className="pair">
              <input
                id="template-name"
                className="template-name"
                placeholder="Template name"
                maxLength={60}
                value={templateName}
                disabled={!canEdit}
                onChange={(event) => setTemplateName(event.target.value)}
              />
              <ActionButton
                label="Save"
                pendingLabel="Saving…"
                disabled={!canEdit}
                prepare={() => {
                  if (!templateName.trim()) {
                    onInvalid("Give your template a name first.");
                    return false;
                  }
                  return true;
                }}
                onAction={saveTemplate}
              />
            </div>
          </div>
          {templates.length > 0 ? (
            <div>
              <h3>My templates</h3>
              {templates.map((template) => (
                <div key={template.id} className="trow">
                  <span>{template.name}</span>
                  <ActionButton
                    className="btn alt"
                    label="Delete"
                    confirmLabel="Confirm"
                    pendingLabel="Deleting…"
                    disabled={!canEdit}
                    onAction={() => onDeleteTemplate(template.id)}
                  />
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}

function Field({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const controlId = useId();
  return (
    <div>
      <label htmlFor={controlId}>{label}</label>
      {cloneElement(children, { id: controlId })}
    </div>
  );
}

function ZoneFields({
  zone,
  categories,
  items,
  media,
  library,
  canEdit,
  onChange,
  onUploadMedia,
  onInvalid,
}: {
  zone: Zone;
  categories: string[];
  items: MenuItem[];
  media: MediaAssetRecord[];
  library: MediaLibrary;
  canEdit: boolean;
  onChange: ZoneChange;
  onUploadMedia: (file: File) => Promise<void>;
  onInvalid: (message: string) => void;
}) {
  if (zone.t === "clock") return <p className="mut" style={{ margin: 0 }}>Shows the local time and date.</p>;
  if (zone.t === "slides") {
    return (
      <SlidesFields
        zone={zone}
        canEdit={canEdit}
        media={media}
        library={library}
        onChange={onChange}
        onUploadMedia={onUploadMedia}
        onInvalid={onInvalid}
      />
    );
  }
  if (zone.t === "promo") {
    return (
      <>
        <Field label="Headline">
          <input value={zone.h} onChange={(event) => onChange({ ...zone, h: event.target.value }, TEXT_SAVE_DELAY_MS)} />
        </Field>
        <Field label="Text">
          <input value={zone.s} onChange={(event) => onChange({ ...zone, s: event.target.value }, TEXT_SAVE_DELAY_MS)} />
        </Field>
      </>
    );
  }
  return <MenuFields zone={zone} categories={categories} items={items} onChange={onChange} />;
}

function moveSlide(slides: SignageSlide[], from: number, to: number): SignageSlide[] {
  if (to < 0 || to >= slides.length) return slides;
  const next = slides.slice();
  const [slide] = next.splice(from, 1);
  if (!slide) return slides;
  next.splice(to, 0, slide);
  return next;
}

function SlidesFields({
  zone,
  canEdit,
  media,
  library,
  onChange,
  onUploadMedia,
  onInvalid,
}: {
  zone: SlidesZone;
  canEdit: boolean;
  media: MediaAssetRecord[];
  library: MediaLibrary;
  onChange: ZoneChange;
  onUploadMedia: (file: File) => Promise<void>;
  onInvalid: (message: string) => void;
}) {
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const room = Math.max(0, MAX_SIGNAGE_SLIDES - zone.slides.length);
  const atLimit = room <= 0;

  return (
    <>
      <Field label="Seconds on each image">
        <input
          type="number"
          min={3}
          max={60}
          value={zone.duration}
          disabled={!canEdit}
          onChange={(event) => {
            const duration = Number.parseInt(event.target.value, 10);
            if (!Number.isInteger(duration)) return;
            onChange({ ...zone, duration: Math.min(60, Math.max(3, duration)) }, TEXT_SAVE_DELAY_MS);
          }}
        />
      </Field>
      <Field label="Image fit">
        <select value={zone.fit} disabled={!canEdit} onChange={(event) => onChange({ ...zone, fit: event.target.value === "contain" ? "contain" : "cover" })}>
          <option value="cover">Fill the zone</option>
          <option value="contain">Show the whole image</option>
        </select>
      </Field>
      {canEdit ? (
        <button
          type="button"
          className="btn alt"
          disabled={atLimit}
          onClick={() => setIsPickerOpen(true)}
        >
          {atLimit ? "Slideshow is full" : "Select images"}
        </button>
      ) : null}
      {canEdit ? (
        <MediaPickerModal
          open={isPickerOpen}
          media={media}
          library={library}
          canUpload={canEdit && !atLimit}
          title="Slideshow images"
          description="Pick from your media library, or upload new images."
          confirmLabel={room === 1 ? "Add image" : "Add images"}
          maxSelections={Math.max(1, room)}
          onClose={() => setIsPickerOpen(false)}
          onUpload={onUploadMedia}
          onInvalid={onInvalid}
          onConfirm={(assets) => {
            const accepted = assets.slice(0, room);
            if (accepted.length === 0) return;
            if (accepted.length < assets.length) {
              onInvalid(`Only the first ${room} images were added. A slideshow holds ${MAX_SIGNAGE_SLIDES}.`);
            }
            const stamp = Date.now();
            onChange({
              ...zone,
              slides: [
                ...zone.slides,
                ...accepted.map((asset, index) => ({
                  id: `media-${asset.id}-${stamp}-${index}`,
                  src: asset.src,
                })),
              ],
            });
          }}
        />
      ) : null}
      {zone.slides.map((slide, index) => (
        <div key={slide.id} className="slide-row">
          {/* Same JPEG the TV shows, already resized. A second optimizer is not needed for this thumbnail. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={slide.src} alt="" width={96} height={54} />
          <div className="slide-row-meta">
            <span className="slide-index">{index + 1}</span>
            {canEdit ? (
              <div className="slide-actions">
                <button className="btn alt" type="button" onClick={() => onChange({ ...zone, slides: moveSlide(zone.slides, index, index - 1) })}>Earlier</button>
                <button className="btn alt" type="button" onClick={() => onChange({ ...zone, slides: moveSlide(zone.slides, index, index + 1) })}>Later</button>
                <button className="btn alt" type="button" onClick={() => onChange({ ...zone, slides: zone.slides.filter((item) => item.id !== slide.id) })}>Remove</button>
              </div>
            ) : null}
          </div>
        </div>
      ))}
      <p className="mut" style={{ margin: 0 }}>Images play in this order. The Fire TV remote left and right buttons also move between them.</p>
    </>
  );
}

function MenuFields({ zone, categories, items, onChange }: { zone: MenuZone; categories: string[]; items: MenuItem[]; onChange: ZoneChange }) {
  const picked = Array.isArray(zone.cat) ? zone.cat : [resolveCategory(zone.cat, items) ?? "all"];
  const allChecked = !picked.some((name) => categories.includes(name));
  const current = allChecked ? [] : picked;
  const setCategories = (names: string[]) => {
    const ordered = categories.filter((category) => names.includes(category));
    onChange({ ...zone, cat: ordered.length === 0 ? "all" : ordered.length === 1 ? ordered[0] : ordered });
  };
  return (
    <>
      <div>
        <label htmlFor="zone-title">Title</label>
        <input
          id="zone-title"
          value={zone.title}
          placeholder="Leave empty to use the category name"
          onChange={(event) => onChange({ ...zone, title: event.target.value }, TEXT_SAVE_DELAY_MS)}
        />
      </div>
      <div>
        <label>Show</label>
        <label className="ck">
          <input type="checkbox" checked={allChecked} onChange={() => onChange({ ...zone, cat: "all" })} />
          All categories
        </label>
        {categories.map((category) => {
          const isOn = current.includes(category);
          return (
            <label className="ck" key={category}>
              <input
                type="checkbox"
                checked={isOn}
                onChange={() => setCategories(isOn ? current.filter((name) => name !== category) : [...current, category])}
              />
              {category}
            </label>
          );
        })}
        {categories.length === 0 ? <p className="mut" style={{ margin: 0 }}>No categories yet. Add menu items first.</p> : null}
      </div>
      <Field label="Columns">
        <select value={String(zone.cols || 1)} onChange={(event) => onChange({ ...zone, cols: Number(event.target.value) })}>
          <option value="1">1</option>
          <option value="2">2</option>
          <option value="3">3</option>
        </select>
      </Field>
      <label className="ck">
        <input type="checkbox" checked={zone.prices} onChange={(event) => onChange({ ...zone, prices: event.target.checked })} />
        Show prices
      </label>
      <label className="ck">
        <input type="checkbox" checked={zone.hide} onChange={(event) => onChange({ ...zone, hide: event.target.checked })} />
        Hide sold-out items
      </label>
    </>
  );
}
