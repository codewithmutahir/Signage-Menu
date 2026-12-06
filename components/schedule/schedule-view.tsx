"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { useHasBeenInView } from "@/components/ui/use-has-been-in-view";
import { createRequestScope } from "@/lib/async/concurrency";
import { normalizeScheduleTime, nowPlayingName, type ScheduleRule } from "@/lib/menu/schedule";
import type { PlaylistRecord, ScheduleRuleRecord, ScreenRecord } from "@/lib/menu/types";

type ScheduleRulePatch = Array<{ days: number[]; from: string; to: string; playlistId: string }>;

type ScheduleViewProps = {
  screens: ScreenRecord[];
  playlists: PlaylistRecord[];
  rulesByScreen: Record<string, ScheduleRuleRecord[]>;
  canEdit: boolean;
  onDefaultPlaylist: (screenId: string, playlistId: string | null) => void | Promise<void>;
  onRules: (screenId: string, rules: ScheduleRulePatch) => void | Promise<void>;
};

const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];
const DAY_VALUES = [1, 2, 3, 4, 5, 6, 0];

function rulesPayload(rules: ScheduleRuleRecord[]): ScheduleRulePatch {
  return rules.map((entry) => ({
    days: entry.days,
    from: normalizeScheduleTime(entry.from),
    to: normalizeScheduleTime(entry.to),
    playlistId: entry.playlistId,
  }));
}

function playlistOptionsFor(
  playlists: PlaylistRecord[],
  selectedId: string,
): Array<{ id: string; name: string }> {
  const options = playlists.map((playlist) => ({ id: playlist.id, name: playlist.name }));
  if (selectedId && !options.some((option) => option.id === selectedId)) {
    options.unshift({ id: selectedId, name: "Playlist no longer available" });
  }
  return options;
}

export function ScheduleView({
  screens,
  playlists,
  rulesByScreen,
  canEdit,
  onDefaultPlaylist,
  onRules,
}: ScheduleViewProps) {
  // Parent passes new callbacks each render; forward through a ref so cards keep stable props and memo works.
  const latest = useRef({ onDefaultPlaylist, onRules });
  useLayoutEffect(() => {
    latest.current = { onDefaultPlaylist, onRules };
  });
  const handlers = useMemo(
    () => ({
      onDefaultPlaylist: (screenId: string, playlistId: string | null) => latest.current.onDefaultPlaylist(screenId, playlistId),
      onRules: (screenId: string, rules: ScheduleRulePatch) => latest.current.onRules(screenId, rules),
    }),
    [],
  );
  return (
    <>
      <div className="hd">
        <h1>Schedule</h1>
      </div>
      <p className="mut" style={{ margin: "6px 0 16px" }}>
        Choose which playlist each screen plays and when. The first matching rule wins. Otherwise the screen plays its default.
      </p>
      {screens.length === 0 ? <p className="mut empty">Add a screen first.</p> : null}
      {screens.map((screen) => (
        <ScreenScheduleCard
          key={screen.id}
          screen={screen}
          serverRules={rulesByScreen[screen.id]}
          playlists={playlists}
          canEdit={canEdit}
          onDefaultPlaylist={handlers.onDefaultPlaylist}
          onRules={handlers.onRules}
        />
      ))}
    </>
  );
}

type ScreenScheduleCardProps = {
  screen: ScreenRecord;
  serverRules: ScheduleRuleRecord[] | undefined;
  playlists: PlaylistRecord[];
  canEdit: boolean;
  onDefaultPlaylist: ScheduleViewProps["onDefaultPlaylist"];
  onRules: ScheduleViewProps["onRules"];
};

const ScreenScheduleCard = memo(function ScreenScheduleCard({
  screen,
  serverRules,
  playlists,
  canEdit,
  onDefaultPlaylist,
  onRules,
}: ScreenScheduleCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  // Controls (one playlist select per option) are the heavy part; build them only when the card is near the screen.
  const showBody = useHasBeenInView(cardRef);
  const [draftRules, setDraftRules] = useState<ScheduleRuleRecord[]>(serverRules ?? []);
  const [defaultPlaylistId, setDefaultPlaylistId] = useState<string | null>(screen.defaultPlaylistId);
  const draftRulesRef = useRef(draftRules);
  const saveTimer = useRef<number | null>(null);
  const pendingSaveRef = useRef<ScheduleRuleRecord[] | null>(null);
  const saveInFlightRef = useRef(false);
  const saveScope = useRef(createRequestScope());
  const hydratedRef = useRef(serverRules !== undefined);
  draftRulesRef.current = draftRules;

  // Hydrate once when this screen's schedule first arrives — never overwrite draft after edits.
  useEffect(() => {
    if (hydratedRef.current || serverRules === undefined) return;
    hydratedRef.current = true;
    setDraftRules(serverRules);
    draftRulesRef.current = serverRules;
  }, [serverRules]);

  useEffect(() => {
    return () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    };
  }, []);

  function flushRulesSave(): void {
    if (saveInFlightRef.current) return;
    const snapshot = pendingSaveRef.current;
    if (!snapshot) return;
    pendingSaveRef.current = null;
    saveInFlightRef.current = true;
    const requestId = saveScope.current.startRequest();
    void Promise.resolve(onRules(screen.id, rulesPayload(snapshot))).then(
      () => {
        saveInFlightRef.current = false;
        if (!saveScope.current.isRequest(requestId)) return;
        if (pendingSaveRef.current) flushRulesSave();
      },
      () => {
        saveInFlightRef.current = false;
        if (pendingSaveRef.current && saveScope.current.isRequest(requestId)) flushRulesSave();
      },
    );
  }

  function queueRulesSave(snapshot: ScheduleRuleRecord[], delayMs: number): void {
    pendingSaveRef.current = snapshot;
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    const run = () => {
      saveTimer.current = null;
      flushRulesSave();
    };
    if (delayMs <= 0) {
      run();
      return;
    }
    saveTimer.current = window.setTimeout(run, delayMs);
  }

  function persistRules(next: ScheduleRuleRecord[], delayMs = 0): void {
    draftRulesRef.current = next;
    setDraftRules(next);
    queueRulesSave(next, delayMs);
  }

  const playing = nowPlayingName(draftRules as ScheduleRule[], defaultPlaylistId, playlists);
  const isScheduleLoading = !hydratedRef.current && serverRules === undefined;

  return (
    <div ref={cardRef} className="card" data-testid={`schedule-screen-${screen.id}`} style={showBody ? undefined : { minHeight: 140 }}>
      <div className="hd">
        <div>
          <b>{screen.name}</b> <span className="mut">{screen.place || "No location"}</span>
        </div>
        <span className="mut">Playing now: {playing}</span>
      </div>
      {showBody ? (
      <>
      <label className="field-label" htmlFor={`schedule-default-${screen.id}`}>Default</label>
      <select
        id={`schedule-default-${screen.id}`}
        value={defaultPlaylistId ?? ""}
        disabled={!canEdit}
        aria-label={`${screen.name} default playlist`}
        onChange={(event) => {
          const playlistId = event.target.value || null;
          setDefaultPlaylistId(playlistId);
          void onDefaultPlaylist(screen.id, playlistId);
        }}
      >
        <option value="">Its own design</option>
        {playlists.map((playlist) => (
          <option key={playlist.id} value={playlist.id}>{playlist.name}</option>
        ))}
      </select>
      {isScheduleLoading ? <p className="mut" style={{ marginTop: 8 }}>Loading schedule…</p> : null}
      {draftRules.map((rule, index) => {
        const options = playlistOptionsFor(playlists, rule.playlistId);
        return (
          <div key={rule.id} className="rule">
            {DAY_VALUES.map((day, dayIndex) => {
              const on = rule.days.includes(day);
              return (
                <button
                  key={`${rule.id}-${day}`}
                  className={on ? "dy on" : "dy"}
                  type="button"
                  disabled={!canEdit}
                  aria-label={`${screen.name} rule ${index + 1} ${DAY_LABELS[dayIndex]}`}
                  aria-pressed={on}
                  onClick={() => {
                    const next = draftRulesRef.current.map((entry, entryIndex) => {
                      if (entryIndex !== index) return entry;
                      const days = on
                        ? entry.days.filter((value) => value !== day)
                        : [...entry.days, day].sort((a, b) => a - b);
                      return { ...entry, days };
                    });
                    persistRules(next, 0);
                  }}
                >
                  {DAY_LABELS[dayIndex]}
                </button>
              );
            })}
            <input
              type="time"
              value={normalizeScheduleTime(rule.from)}
              disabled={!canEdit}
              aria-label={`${screen.name} rule ${index + 1} from`}
              onChange={(event) => {
                const from = normalizeScheduleTime(event.target.value);
                const next = draftRulesRef.current.map((entry, entryIndex) =>
                  entryIndex === index ? { ...entry, from } : entry,
                );
                draftRulesRef.current = next;
                setDraftRules(next);
                queueRulesSave(next, 400);
              }}
              onBlur={() => queueRulesSave(draftRulesRef.current, 0)}
            />
            <input
              type="time"
              value={normalizeScheduleTime(rule.to)}
              disabled={!canEdit}
              aria-label={`${screen.name} rule ${index + 1} to`}
              onChange={(event) => {
                const to = normalizeScheduleTime(event.target.value);
                const next = draftRulesRef.current.map((entry, entryIndex) =>
                  entryIndex === index ? { ...entry, to } : entry,
                );
                draftRulesRef.current = next;
                setDraftRules(next);
                queueRulesSave(next, 400);
              }}
              onBlur={() => queueRulesSave(draftRulesRef.current, 0)}
            />
            <select
              value={rule.playlistId}
              disabled={!canEdit || options.length === 0}
              aria-label={`${screen.name} rule ${index + 1} playlist`}
              onChange={(event) => {
                const next = draftRulesRef.current.map((entry, entryIndex) =>
                  entryIndex === index ? { ...entry, playlistId: event.target.value } : entry,
                );
                persistRules(next, 0);
              }}
            >
              {options.map((playlist) => (
                <option key={playlist.id} value={playlist.id}>{playlist.name}</option>
              ))}
            </select>
            <button
              className="btn alt"
              type="button"
              disabled={!canEdit}
              aria-label={`Remove ${screen.name} rule ${index + 1}`}
              onClick={() => {
                persistRules(
                  draftRulesRef.current.filter((_, entryIndex) => entryIndex !== index),
                  0,
                );
              }}
            >
              Remove
            </button>
          </div>
        );
      })}
      <button
        className="btn alt"
        type="button"
        disabled={!canEdit || playlists.length === 0}
        aria-label={`Add rule for ${screen.name}`}
        onClick={() => {
          const playlistId = playlists[0]?.id;
          if (!playlistId) return;
          persistRules(
            [
              ...draftRulesRef.current,
              {
                id: `local-${crypto.randomUUID()}`,
                days: [1, 2, 3, 4, 5],
                from: "11:00",
                to: "15:00",
                playlistId,
              },
            ],
            0,
          );
        }}
      >
        Add rule
      </button>
      </>
      ) : null}
    </div>
  );
});
