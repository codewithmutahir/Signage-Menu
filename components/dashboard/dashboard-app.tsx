"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { ActivityView } from "@/components/activity/activity-view";
import { AuthPanel } from "@/components/auth/auth-panel";
import { OrganizationPanel } from "@/components/auth/organization-panel";
import { DesignEditor, type DesignDraft } from "@/components/design/design-editor";
import { ItemsView } from "@/components/items/items-view";
import { placeItem, useItemsLibrary } from "@/components/items/use-items-library";
import { listCategories } from "@/lib/menu/categories";
import { LocationsView } from "@/components/locations/locations-view";
import { MediaView } from "@/components/media/media-view";
import { useMediaLibrary } from "@/components/media/use-media-library";
import { PlaylistsView } from "@/components/playlists/playlists-view";
import { ScheduleView } from "@/components/schedule/schedule-view";
import { ScreensView } from "@/components/screens/screens-view";
import { AppShell, Toast, type WorkspaceNav } from "@/components/shell/app-shell";
import { TeamView } from "@/components/team/team-view";
import {
  ApiError,
  createItem,
  createLocation,
  createPlaylist,
  createSampleMenu,
  createScreen,
  createTemplate,
  deleteItem,
  deleteItemImage,
  deleteLocation,
  deleteMediaMany,
  deletePlaylist,
  deleteScreen,
  deleteSignageSlide,
  deleteTemplate,
  fetchActivity,
  fetchLocations,
  fetchPlaylists,
  fetchSchedules,
  fetchScreens,
  fetchSession,
  fetchTeam,
  inviteTeamMember,
  pairScreen,
  removeTeamMember,
  renameLocation,
  signOut,
  unpairScreen,
  updateActivitySettings,
  updateItem,
  updatePlaylist,
  updateScreen,
  updateScreenSchedule,
  updateTeamMember,
  uploadItemImage,
  uploadMedia,
} from "@/lib/api/browser";
import { createRequestScope } from "@/lib/async/concurrency";
import {
  createInFlightFetch,
  createKeyedResourceGate,
  createResourceGate,
  createTtlResourceGate,
} from "@/lib/async/resource-gate";
import { zonesForScreen } from "@/lib/menu/design";
import { parseSlideSrc, slideSources } from "@/lib/menu/signage";
import type {
  ActivityDashboard,
  LocationRecord,
  MediaUploadPayload,
  MenuItem,
  OrgAlertSettings,
  PlaylistRecord,
  ScheduleRuleRecord,
  ScreenRecord,
  SessionResponse,
  TeamInviteRecord,
  TeamMemberRecord,
  TemplateRecord,
} from "@/lib/menu/types";

function sameAlertSettings(a: OrgAlertSettings, b: OrgAlertSettings): boolean {
  return a.offline === b.offline && a.empty === b.empty && a.sold === b.sold;
}

type DashboardInitial = {
  session: SessionResponse;
  screens: ScreenRecord[];
  items: MenuItem[];
  templates: TemplateRecord[];
  loadError: string | null;
  itemsError: string | null;
};

type WorkspaceView = WorkspaceNav | "design";

/** Activity includes online status; refresh when revisiting after this window. */
const ACTIVITY_CACHE_TTL_MS = 45_000;

/** Matches the server limit on /api/schedules. */
const SCHEDULE_BATCH_SIZE = 200;

function useLatestList<T>(initial: T[]) {
  const [scope] = useState(() => createRequestScope());
  const [items, setItems] = useState(initial);
  const replace = useCallback((next: T[]) => {
    scope.startRequest();
    setItems(next);
  }, [scope]);
  // Local edit after a save. Unlike replace, it keeps an in-flight load alive.
  const update = useCallback((apply: (current: T[]) => T[]) => setItems(apply), []);
  const start = useCallback(() => scope.startRequest(), [scope]);
  // Polls return fresh objects every time; keep the old array when nothing changed so rows don't re-render.
  const publish = useCallback((requestId: number, next: T[]) => {
    if (!scope.isRequest(requestId)) return false;
    setItems((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
    return true;
  }, [scope]);
  const isCurrent = useCallback((requestId: number) => scope.isRequest(requestId), [scope]);
  return { items, replace, update, start, publish, isCurrent };
}

export function DashboardApp({
  initial,
  accountMode,
  authNotice,
  turnstileSiteKey,
}: {
  initial: DashboardInitial;
  accountMode: "in" | "up";
  authNotice: string;
  turnstileSiteKey: string;
}) {
  const [session, setSession] = useState<Exclude<SessionResponse, { status: "confirm-email" }>>(
    initial.session.status === "confirm-email" ? { status: "signed-out" } : initial.session,
  );
  // Set while signing out so autosave flushes from the editor unmount cannot reach the server.
  const signingOutRef = useRef(false);

  useEffect(() => {
    // Any signed-in session (new sign-in) ends the sign-out window.
    if (session.status !== "signed-out") signingOutRef.current = false;
  }, [session.status]);
  const [view, setView] = useState<WorkspaceView>("activity");
  // Screens stays mounted after the first visit: leaving and returning must not rebuild every preview.
  const [hasOpenedScreens, setHasOpenedScreens] = useState(false);
  const [hasOpenedSchedule, setHasOpenedSchedule] = useState(false);
  const { items: screens, replace: commitScreens, start: startScreenLoad, publish: publishScreens, isCurrent: isCurrentScreenLoad } = useLatestList(initial.screens);
  // Full list (up to 1000) for screen, playlist and design pickers. The Items screen pages on its own.
  const { items, replace: replaceItems, update: updateItems } = useLatestList(initial.items);
  const itemsLibrary = useItemsLibrary();
  const { ensureLoaded: ensureItemsLoaded } = itemsLibrary;
  const applyItems = (changed: MenuItem[]) => {
    updateItems((current) => changed.reduce((list, item) => placeItem(list, item, false), current));
    itemsLibrary.applyItems(changed);
  };
  const removeItem = (id: string) => {
    updateItems((current) => current.filter((item) => item.id !== id));
    itemsLibrary.removeItem(id);
  };
  const { items: templates, replace: commitTemplates } = useLatestList(initial.templates);
  const {
    items: playlists,
    replace: commitPlaylists,
    start: startPlaylistLoad,
    publish: publishPlaylists,
    isCurrent: isCurrentPlaylistLoad,
  } = useLatestList<PlaylistRecord>([]);
  const [locations, setLocations] = useState<LocationRecord[]>([]);
  const [isLocationsLoading, setIsLocationsLoading] = useState(false);
  const mediaLibrary = useMediaLibrary();
  const media = mediaLibrary.items;
  const mediaStorage = mediaLibrary.storage;
  const [teamMembers, setTeamMembers] = useState<TeamMemberRecord[]>([]);
  const [teamInvites, setTeamInvites] = useState<TeamInviteRecord[]>([]);
  const [activity, setActivity] = useState<ActivityDashboard | null>(null);
  const [rulesByScreen, setRulesByScreen] = useState<Record<string, ScheduleRuleRecord[]>>({});
  const [draft, setDraft] = useState<DesignDraft | null>(null);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(
    initial.loadError ? { id: 1, message: initial.loadError } : null,
  );
  const isBusy = useRef(false);
  const timeouts = useRef<number[]>([]);
  const alertSettingsDesired = useRef<OrgAlertSettings | null>(null);
  const alertSettingsSaved = useRef<OrgAlertSettings | null>(null);
  const alertSettingsBusy = useRef(false);
  const [locationsGate] = useState(() => createResourceGate());
  const [playlistsGate] = useState(() => createResourceGate());
  const [teamGate] = useState(() => createResourceGate());
  const [activityGate] = useState(() => createTtlResourceGate(ACTIVITY_CACHE_TTL_MS));
  const [schedulesGate] = useState(() => createKeyedResourceGate());
  // One scope per loader: a slow response for an older request must not overwrite a newer one.
  const [activityScope] = useState(() => createRequestScope());
  const [locationsScope] = useState(() => createRequestScope());
  const [teamScope] = useState(() => createRequestScope());
  const [schedulesScope] = useState(() => createRequestScope());
  const [activityFlight] = useState(() => createInFlightFetch<Awaited<ReturnType<typeof fetchActivity>>>());
  const [playlistsFlight] = useState(() => createInFlightFetch<Awaited<ReturnType<typeof fetchPlaylists>>>());
  const [locationsFlight] = useState(() => createInFlightFetch<Awaited<ReturnType<typeof fetchLocations>>>());
  const [teamFlight] = useState(() => createInFlightFetch<Awaited<ReturnType<typeof fetchTeam>>>());
  const flash = useCallback((message: string) => {
    setToast({ id: Date.now(), message });
  }, []);

  const handleError = useCallback(async (error: unknown) => {
    if (error instanceof ApiError && (error.status === 401 || error.status === 409)) {
      try {
        const next = await fetchSession();
        setSession(next.status === "confirm-email" ? { status: "signed-out" } : next);
        setDraft(null);
        setView("activity");
      } catch (refreshError) {
        setToast({ id: Date.now(), message: refreshError instanceof Error ? refreshError.message : "Something went wrong." });
      }
      return;
    }
    setToast({ id: Date.now(), message: error instanceof Error ? error.message : "Something went wrong." });
  }, []);

  const run = useCallback(async (task: () => Promise<void>) => {
    if (isBusy.current) return false;
    isBusy.current = true;
    try {
      await task();
      return true;
    } catch (error) {
      await handleError(error);
      return false;
    } finally {
      isBusy.current = false;
    }
  }, [handleError]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    const pending = timeouts.current;
    return () => {
      for (const timeout of pending) window.clearTimeout(timeout);
    };
  }, []);

  const refreshScreens = useCallback(async () => {
    const requestId = startScreenLoad();
    try {
      const page = await fetchScreens();
      publishScreens(requestId, page.items);
    } catch (error) {
      if (!isCurrentScreenLoad(requestId)) return;
      await handleError(error);
    }
  }, [handleError, isCurrentScreenLoad, publishScreens, startScreenLoad]);

  const loadActivity = useCallback(async (options?: { force?: boolean }) => {
    if (!activityGate.shouldLoad(options?.force)) return;
    const requestId = activityScope.startRequest();
    try {
      const next = await activityFlight.run(fetchActivity, { force: options?.force });
      if (!activityScope.isRequest(requestId)) return;
      activityGate.markLoaded();
      const pending = alertSettingsDesired.current;
      const saved = alertSettingsSaved.current;
      const hasPending =
        alertSettingsBusy.current ||
        Boolean(pending && saved && !sameAlertSettings(pending, saved));
      // A slow refresh must not clobber checkboxes the user already toggled.
      if (hasPending && pending) {
        setActivity({ ...next, settings: pending });
        return;
      }
      alertSettingsSaved.current = next.settings;
      alertSettingsDesired.current = next.settings;
      setActivity(next);
    } catch (error) {
      await handleError(error);
    }
  }, [activityFlight, activityGate, activityScope, handleError]);

  const flushAlertSettings = useCallback(async () => {
    if (alertSettingsBusy.current) return;
    alertSettingsBusy.current = true;
    try {
      while (
        alertSettingsDesired.current &&
        (!alertSettingsSaved.current || !sameAlertSettings(alertSettingsDesired.current, alertSettingsSaved.current))
      ) {
        const toSave = alertSettingsDesired.current;
        const rollbackTo = alertSettingsSaved.current;
        try {
          const next = await updateActivitySettings(toSave);
          alertSettingsSaved.current = next;
          // Never paint an intermediate save over a newer optimistic toggle.
          if (alertSettingsDesired.current && sameAlertSettings(alertSettingsDesired.current, next)) {
            setActivity((current) => (current ? { ...current, settings: next } : current));
          }
        } catch (error) {
          const desired = alertSettingsDesired.current;
          if (desired && sameAlertSettings(desired, toSave)) {
            alertSettingsDesired.current = rollbackTo;
            if (rollbackTo) {
              setActivity((current) => (current ? { ...current, settings: rollbackTo } : current));
            }
            await handleError(error);
            return;
          }
          // User already toggled again; keep going toward the latest desired value.
          await handleError(error);
        }
      }
    } finally {
      alertSettingsBusy.current = false;
      if (
        alertSettingsDesired.current &&
        (!alertSettingsSaved.current || !sameAlertSettings(alertSettingsDesired.current, alertSettingsSaved.current))
      ) {
        void flushAlertSettings();
      }
    }
  }, [handleError]);

  const loadPlaylists = useCallback(async (options?: { force?: boolean }) => {
    if (!playlistsGate.shouldLoad(options?.force)) return;
    const requestId = startPlaylistLoad();
    try {
      const next = await playlistsFlight.run(fetchPlaylists, { force: options?.force });
      if (!publishPlaylists(requestId, next)) return;
      playlistsGate.markLoaded();
    } catch (error) {
      if (!isCurrentPlaylistLoad(requestId)) return;
      await handleError(error);
    }
  }, [handleError, isCurrentPlaylistLoad, playlistsFlight, playlistsGate, publishPlaylists, startPlaylistLoad]);

  const loadLocations = useCallback(async (options?: { force?: boolean }) => {
    if (!locationsGate.shouldLoad(options?.force)) return;
    const showLoading = !locationsGate.isLoaded();
    if (showLoading) setIsLocationsLoading(true);
    const requestId = locationsScope.startRequest();
    try {
      const next = await locationsFlight.run(fetchLocations, { force: options?.force });
      if (!locationsScope.isRequest(requestId)) return;
      setLocations(next);
      locationsGate.markLoaded();
    } catch (error) {
      await handleError(error);
    } finally {
      if (showLoading) setIsLocationsLoading(false);
    }
  }, [handleError, locationsFlight, locationsGate, locationsScope]);

  const { ensureLoaded: ensureMediaLoaded, applyStorage: applyMediaStorage, prependUploaded, removeIds: removeMediaIds, reset: resetMedia } = mediaLibrary;

  const applyUploadedMedia = useCallback((payload: MediaUploadPayload) => {
    const newest = payload.assets[0];
    if (newest) prependUploaded(newest);
    applyMediaStorage(payload.storage);
  }, [applyMediaStorage, prependUploaded]);

  const loadMedia = useCallback(() => {
    ensureMediaLoaded();
  }, [ensureMediaLoaded]);

  const loadTeam = useCallback(async (options?: { force?: boolean }) => {
    if (!teamGate.shouldLoad(options?.force)) return;
    const requestId = teamScope.startRequest();
    try {
      const payload = await teamFlight.run(fetchTeam, { force: options?.force });
      if (!teamScope.isRequest(requestId)) return;
      setTeamMembers(payload.members);
      setTeamInvites(payload.invites);
      teamGate.markLoaded();
    } catch (error) {
      await handleError(error);
    }
  }, [handleError, teamFlight, teamGate, teamScope]);

  const loadSchedules = useCallback(async (screenList: ScreenRecord[], options?: { force?: boolean }) => {
    const ids = screenList.map((screen) => screen.id);
    const need = schedulesGate.missing(ids, options?.force);
    if (need.length === 0) return;
    const requestId = schedulesScope.startRequest();
    try {
      // One batch request instead of one per screen; browsers only run a few requests at a time.
      const batches: string[][] = [];
      for (let start = 0; start < need.length; start += SCHEDULE_BATCH_SIZE) {
        batches.push(need.slice(start, start + SCHEDULE_BATCH_SIZE));
      }
      const payloads = await Promise.all(batches.map((batch) => fetchSchedules(batch)));
      if (!schedulesScope.isRequest(requestId)) return;
      const received = Object.assign({}, ...payloads.map((payload) => payload.rules));
      const entries = need.map((screenId) => [screenId, received[screenId] ?? []] as const);
      schedulesGate.markLoaded(need);
      setRulesByScreen((current) => ({ ...current, ...Object.fromEntries(entries) }));
    } catch (error) {
      if (!schedulesScope.isRequest(requestId)) return;
      await handleError(error);
    }
  }, [handleError, schedulesGate, schedulesScope]);

  const invalidateActivity = useCallback(() => {
    activityGate.invalidate();
  }, [activityGate]);

  useEffect(() => {
    if (session.status !== "ready") return;
    if (view === "activity") void loadActivity();
    if (view === "playlists") {
      void loadPlaylists();
      // Playlist slide pickers need the current Screens list, not a stale SSR snapshot.
      void refreshScreens();
    }
    if (view === "locations" || view === "design" || view === "team" || view === "schedule") void loadLocations();
    if (view === "media" || view === "design" || view === "items") void loadMedia();
    if (view === "items") ensureItemsLoaded();
    if (view === "team") void loadTeam();
  }, [ensureItemsLoaded, loadActivity, loadLocations, loadMedia, loadPlaylists, loadTeam, refreshScreens, session.status, view]);

  // Schedules depend on the screen list; keep this separate so place/name saves do not refetch locations.
  useEffect(() => {
    if (session.status !== "ready") return;
    if (view !== "schedule" && view !== "locations") return;
    void loadPlaylists();
    void loadSchedules(screens);
  }, [loadPlaylists, loadSchedules, screens, session.status, view]);

  useEffect(() => {
    if (session.status !== "ready" || view !== "screens") return;
    const timer = window.setInterval(() => {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.matches("input, select, textarea")) return;
      void refreshScreens();
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [refreshScreens, session.status, view]);

  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (!draft?.isDirty) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [draft?.isDirty]);

  function confirmLeave(): boolean {
    if (!draft?.isDirty) return true;
    return window.confirm("Leave without saving your design changes?");
  }

  function leaveTo(next: WorkspaceNav) {
    if (!confirmLeave()) return;
    setDraft(null);
    if (next === "screens") setHasOpenedScreens(true);
    if (next === "schedule") setHasOpenedSchedule(true);
    setView(next);
  }

  async function handleSignOut() {
    signingOutRef.current = true;
    try {
      await signOut();
    } catch (error) {
      signingOutRef.current = false;
      await handleError(error);
      return;
    }
    setSession({ status: "signed-out" });
    commitScreens([]);
    replaceItems([]);
    commitTemplates([]);
    commitPlaylists([]);
    setLocations([]);
    resetMedia();
    setTeamMembers([]);
    setTeamInvites([]);
    setActivity(null);
    setRulesByScreen({});
    locationsGate.invalidate();
    playlistsGate.invalidate();
    teamGate.invalidate();
    activityGate.invalidate();
    schedulesGate.invalidate();
    // Drop responses still in flight so they cannot repopulate the signed-out view,
    // and stop the next user from joining a fetch that started for this one.
    locationsScope.startRequest();
    teamScope.startRequest();
    activityScope.startRequest();
    schedulesScope.startRequest();
    startPlaylistLoad();
    locationsFlight.reset();
    playlistsFlight.reset();
    teamFlight.reset();
    activityFlight.reset();
    alertSettingsDesired.current = null;
    alertSettingsSaved.current = null;
    setDraft(null);
    setView("activity");
  }

  if (session.status === "signed-out") {
    return (
      <>
        <AuthPanel mode={accountMode} notice={authNotice} turnstileSiteKey={turnstileSiteKey} />
        <Toast message={toast?.message ?? null} />
      </>
    );
  }

  if (session.status === "needs-organization") {
    return (
      <>
        <OrganizationPanel onSignOut={() => { void handleSignOut(); }} />
        <Toast message={toast?.message ?? null} />
      </>
    );
  }

  const ready = session;
  const shellView: WorkspaceNav = view === "design" ? "screens" : view;

  return (
    <>
      <AppShell
        organizationName={ready.organizationName}
        email={ready.email}
        activeView={shellView}
        onNavigate={leaveTo}
        onSignOut={() => { void handleSignOut(); }}
      >
        {view === "activity" ? (
          <ActivityView
            data={activity}
            canEdit={ready.canEdit}
            onRefresh={async () => { await loadActivity({ force: true }); }}
            onToggleSetting={(key, value) => {
              const base = alertSettingsDesired.current ?? activity?.settings;
              if (!base) return;
              if (!alertSettingsSaved.current) alertSettingsSaved.current = base;
              const settings = { ...base, [key]: value };
              alertSettingsDesired.current = settings;
              setActivity((current) => (current ? { ...current, settings } : current));
              void flushAlertSettings();
            }}
          />
        ) : null}

        {view === "items" ? (
          <ItemsView
            itemsLibrary={itemsLibrary}
            categories={listCategories(items)}
            itemsError={initial.itemsError}
            media={media}
            library={mediaLibrary}
            canEdit={ready.canEdit}
            onAdd={async () => {
              await run(async () => {
                applyItems([await createItem()]);
              });
            }}
            onSample={async () => {
              await run(async () => {
                applyItems(await createSampleMenu());
              });
            }}
            onName={(id, name) => { void run(async () => { applyItems([await updateItem(id, { name })]); flash("Saved"); }); }}
            onPrice={(id, price) => { void run(async () => { applyItems([await updateItem(id, { price })]); flash("Saved"); }); }}
            onCategory={(id, category) => { void run(async () => { applyItems([await updateItem(id, { category })]); flash("Saved"); }); }}
            onAvailability={(item) => {
              void run(async () => {
                applyItems([await updateItem(item.id, { available: !item.available })]);
                invalidateActivity();
              });
            }}
            onUploadImage={async (id, file) => {
              const ok = await run(async () => {
                applyItems([await uploadItemImage(id, file)]);
                flash("Photo saved");
              });
              if (!ok) throw new Error("Could not save the photo.");
            }}
            onUploadMedia={async (file) => {
              const ok = await run(async () => {
                applyUploadedMedia(await uploadMedia(file));
              });
              if (!ok) throw new Error("Could not upload the image.");
            }}
            onImageStyle={async (id, style) => { await run(async () => { applyItems([await updateItem(id, { imageStyle: style })]); flash("Saved"); }); }}
            onRemoveImage={async (id) => { await run(async () => { applyItems([await deleteItemImage(id)]); flash("Photo removed"); }); }}
            onDelete={async (id) => {
              await run(async () => {
                removeItem((await deleteItem(id)).id);
              });
            }}
            onInvalid={flash}
          />
        ) : null}

        {hasOpenedScreens ? (
          <div hidden={view !== "screens"}>
          <ScreensView
            screens={screens}
            items={items}
            canEdit={ready.canEdit}
            onAdd={async () => {
              await run(async () => {
                commitScreens((await createScreen()).items);
                invalidateActivity();
              });
            }}
            onRename={(id, name) => { void run(async () => { commitScreens((await updateScreen(id, { name })).items); flash("Saved"); }); }}
            onDesign={(screen) => {
              setDraft({
                screenId: screen.id,
                name: screen.name,
                orientation: screen.orientation,
                place: screen.place,
                zones: zonesForScreen(screen.zones),
                selectedIndex: 0,
                isDirty: false,
              });
              setView("design");
            }}
            onPair={async (id, code) => {
              await run(async () => {
                commitScreens((await pairScreen(id, code)).items);
                invalidateActivity();
                flash("Paired. The TV will connect in a few seconds.");
                timeouts.current.push(window.setTimeout(() => {
                  void refreshScreens();
                }, 5000));
              });
            }}
            onUnpair={async (id) => {
              await run(async () => {
                commitScreens((await unpairScreen(id)).items);
                invalidateActivity();
              });
            }}
            onDelete={async (id) => {
              await run(async () => {
                commitScreens((await deleteScreen(id)).items);
                schedulesGate.invalidate(id);
                setRulesByScreen((current) => {
                  const next = { ...current };
                  delete next[id];
                  return next;
                });
                invalidateActivity();
              });
            }}
            onInvalid={flash}
          />
          </div>
        ) : null}

        {view === "playlists" ? (
          <PlaylistsView
            playlists={playlists}
            screens={screens}
            items={items}
            canEdit={ready.canEdit}
            onCreate={async () => {
              await run(async () => {
                commitPlaylists(await createPlaylist());
                playlistsGate.markLoaded();
                invalidateActivity();
              });
            }}
            onDelete={async (id) => {
              await run(async () => {
                commitPlaylists(await deletePlaylist(id));
                playlistsGate.markLoaded();
                invalidateActivity();
              });
            }}
            onSave={async (id, patch) => {
              // Pending autosave from a signed-out editor must not reach the server or touch the new view.
              if (signingOutRef.current) return;
              // Optimistic slide edits can fire back-to-back; skip the global run() lock.
              try {
                commitPlaylists(await updatePlaylist(id, patch));
                playlistsGate.markLoaded();
                invalidateActivity();
              } catch (error) {
                await handleError(error);
                // Rethrow so the editor's autosave can roll back just this field.
                throw error;
              }
            }}
            onInvalid={flash}
          />
        ) : null}

        {hasOpenedSchedule ? (
          <div hidden={view !== "schedule"}>
          <ScheduleView
            screens={screens}
            playlists={playlists}
            rulesByScreen={rulesByScreen}
            canEdit={ready.canEdit}
            onDefaultPlaylist={async (screenId, playlistId) => {
              // Optimistic default edits skip the global run() lock.
              try {
                commitScreens((await updateScreen(screenId, { defaultPlaylistId: playlistId })).items);
                invalidateActivity();
              } catch (error) {
                await handleError(error);
              }
            }}
            onRules={async (screenId, rules) => {
              // Optimistic rule edits skip the global run() lock and Saved toasts.
              try {
                const payload = await updateScreenSchedule(screenId, { rules });
                setRulesByScreen((current) => ({ ...current, [screenId]: payload.rules }));
                schedulesGate.markLoaded([screenId]);
                invalidateActivity();
              } catch (error) {
                await handleError(error);
              }
            }}
          />
          </div>
        ) : null}

        {view === "locations" ? (
          <LocationsView
            locations={locations}
            screens={screens}
            playlists={playlists}
            rulesByScreen={rulesByScreen}
            canEdit={ready.canEdit}
            onAdd={async (name) =>
              run(async () => {
                setLocations(await createLocation(name));
                locationsGate.markLoaded();
              })
            }
            onRename={(id, name) => {
              void run(async () => {
                setLocations(await renameLocation(id, name));
                locationsGate.markLoaded();
                await refreshScreens();
                flash("Saved");
              });
            }}
            onDelete={async (id) => {
              await run(async () => {
                setLocations(await deleteLocation(id));
                locationsGate.markLoaded();
                await refreshScreens();
              });
            }}
            onInvalid={flash}
          />
        ) : null}

        {view === "team" ? (
          <TeamView
            members={teamMembers}
            invites={teamInvites}
            locations={locations}
            canManageTeam={ready.canManageTeam}
            currentEmail={ready.email}
            onInvite={async (input) => {
              let inviteToken: string | undefined;
              const ok = await run(async () => {
                const payload = await inviteTeamMember(input);
                setTeamMembers(payload.members);
                setTeamInvites(payload.invites);
                teamGate.markLoaded();
                inviteToken = payload.inviteToken;
                flash("Invite created");
              });
              if (!ok) throw new Error("Could not create the invite.");
              return { inviteToken };
            }}
            onUpdate={(input) => {
              void run(async () => {
                setTeamMembers(await updateTeamMember(input));
                teamGate.markLoaded();
                flash("Saved");
              });
            }}
            onRemove={async (userId) => {
              await run(async () => {
                setTeamMembers(await removeTeamMember(userId));
                teamGate.markLoaded();
              });
            }}
            onInvalid={flash}
          />
        ) : null}

        {view === "media" ? (
          <MediaView
            media={media}
            library={mediaLibrary}
            storage={mediaStorage}
            canEdit={ready.canEdit}
            onUploadFile={async (file) => {
              const ok = await run(async () => {
                applyUploadedMedia(await uploadMedia(file));
              });
              if (ok) flash("Uploaded");
            }}
            onDelete={async (ids) => {
              const ok = await run(async () => {
                {
                  const payload = await deleteMediaMany(ids);
                  removeMediaIds(payload.ids);
                  applyMediaStorage(payload.storage);
                }
              });
              if (ok) flash(ids.length === 1 ? "Removed" : `Removed ${ids.length} images`);
            }}
          />
        ) : null}

        {view === "design" && draft ? (
          <DesignEditor
            draft={draft}
            items={items}
            templates={templates}
            locations={locations}
            isLocationsLoading={isLocationsLoading}
            media={media}
            library={mediaLibrary}
            canEdit={ready.canEdit}
            onBack={() => leaveTo("screens")}
            onSave={async (patch) => {
              // Autosave sends one field at a time; a failure is rethrown so only that field shows an error.
              if (signingOutRef.current) return;
              const screenId = draft.screenId;
              try {
                if (patch.orientation) {
                  commitScreens((await updateScreen(screenId, { orientation: patch.orientation })).items);
                }
                if (patch.zones) {
                  const snapshot = patch.zones;
                  const previous = screens.find((screen) => screen.id === screenId)?.zones ?? [];
                  commitScreens((await updateScreen(screenId, { zones: snapshot })).items);
                  const kept = slideSources(snapshot);
                  let warning = "";
                  for (const src of slideSources(previous)) {
                    if (kept.has(src)) continue;
                    const parsed = parseSlideSrc(src);
                    if (!parsed || parsed.screenId !== screenId) continue;
                    try {
                      await deleteSignageSlide(screenId, parsed.slideId);
                    } catch (error) {
                      warning = error instanceof Error ? error.message : "A removed image could not be deleted.";
                    }
                  }
                  if (warning) flash(`Design saved. ${warning}`);
                }
                // A newer edit made while this save was in flight keeps the draft dirty.
                setDraft((current) => {
                  if (!current || current.screenId !== screenId) return current;
                  if (patch.zones && JSON.stringify(current.zones) !== JSON.stringify(patch.zones)) return current;
                  if (patch.orientation && current.orientation !== patch.orientation) return current;
                  return { ...current, isDirty: false };
                });
                invalidateActivity();
              } catch (error) {
                await handleError(error);
                throw error;
              }
            }}
            onChange={setDraft}
            onPlace={(place) => {
              const screenId = draft.screenId;
              const previousPlace = screens.find((screen) => screen.id === screenId)?.place ?? "";
              const applyPlace = (nextPlace: string) => {
                commitScreens(
                  screens.map((screen) => (screen.id === screenId ? { ...screen, place: nextPlace } : screen)),
                );
                setDraft((current) => {
                  if (!current || current.screenId !== screenId) return current;
                  return { ...current, place: nextPlace };
                });
              };
              applyPlace(place);
              void (async () => {
                const requestId = startScreenLoad();
                try {
                  const page = await updateScreen(screenId, { place });
                  if (!publishScreens(requestId, page.items)) return;
                } catch (error) {
                  if (!isCurrentScreenLoad(requestId)) return;
                  applyPlace(previousPlace);
                  await handleError(error);
                }
              })();
            }}
            onSaveTemplate={async (name) => run(async () => {
              commitTemplates((await createTemplate(name, draft.zones)).items);
              flash("Template saved");
            })}
            onDeleteTemplate={async (id) => {
              await run(async () => commitTemplates((await deleteTemplate(id)).items));
            }}
            onUploadMedia={async (file) => {
              const ok = await run(async () => {
                applyUploadedMedia(await uploadMedia(file));
              });
              if (!ok) throw new Error("Could not upload the image.");
            }}
            onInvalid={flash}
          />
        ) : null}
      </AppShell>
      <Toast message={toast?.message ?? null} />
    </>
  );
}
