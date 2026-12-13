"use client";

import { useEffect, useReducer, useRef } from "react";

import { createRequestScope } from "@/lib/async/concurrency";

/** idle: saved · dirty: edited, not sent yet · saving: request in flight · error: last save failed, value kept */
export type AutosaveStatus = "idle" | "dirty" | "saving" | "error";

export type AutosaveState<T> = {
  draft: T;
  status: Record<keyof T, AutosaveStatus>;
};

export type AutosaveAction<T> =
  | { type: "edit"; field: keyof T; value: T[keyof T] }
  | { type: "saving"; field: keyof T }
  | { type: "saved"; field: keyof T; dirty: boolean }
  | { type: "failed"; field: keyof T }
  | { type: "reset"; draft: T };

export function statusMap<T extends object>(draft: T, status: AutosaveStatus): Record<keyof T, AutosaveStatus> {
  return Object.fromEntries(Object.keys(draft).map((key) => [key, status])) as Record<keyof T, AutosaveStatus>;
}

/** Pure state transitions; the draft is only changed by "edit" and "reset". */
export function autosaveReducer<T extends object>(
  state: AutosaveState<T>,
  action: AutosaveAction<T>,
): AutosaveState<T> {
  switch (action.type) {
    case "edit":
      return {
        draft: { ...state.draft, [action.field]: action.value } as T,
        status: { ...state.status, [action.field]: "dirty" },
      };
    case "saving":
      return { ...state, status: { ...state.status, [action.field]: "saving" } };
    case "saved":
      // A newer edit may have landed while the request was in flight; keep it dirty.
      return { ...state, status: { ...state.status, [action.field]: action.dirty ? "dirty" : "idle" } };
    case "failed":
      // The user's value stays in the draft so Retry can send it again.
      return { ...state, status: { ...state.status, [action.field]: "error" } };
    case "reset":
      return { draft: action.draft, status: statusMap(action.draft, "idle") };
  }
}

export type Autosave<T> = {
  draft: T;
  status: Record<keyof T, AutosaveStatus>;
  /** Synchronous draft read for handlers that run several edits in one tick. */
  getDraft: () => T;
  /** Optimistic: updates the draft immediately, no await. */
  setField: <K extends keyof T>(field: K, value: T[K]) => void;
  /** Saves the field's current draft; `delayMs` coalesces rapid edits. */
  saveField: (field: keyof T, delayMs?: number) => void;
  /** Drops pending saves and ignores responses still in flight. */
  cancel: () => void;
  /** Sends the field's current draft again (after status "error"). */
  retry: (field: keyof T) => void;
  /** Starts a fresh draft (e.g. opening another playlist). */
  reset: (next: T) => void;
};

const MAX_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 800;

/**
 * Per-field autosave: latest-wins, one request per field at a time, and up to
 * 3 attempts before the field shows "error" (the value stays in the draft).
 */
export function useAutosave<T extends object>(
  initial: T,
  save: (field: keyof T, value: T[keyof T]) => Promise<void>,
): Autosave<T> {
  const [state, dispatch] = useReducer(
    autosaveReducer<T>,
    initial,
    (draft) => ({ draft, status: statusMap(draft, "idle") }),
  );

  // Refs hold the synchronous truth for handlers; the reducer mirrors them for render.
  const draftRef = useRef(initial);
  const saveRef = useRef(save);
  saveRef.current = save;
  const timers = useRef(new Map<keyof T, number>());
  const scopes = useRef(new Map<keyof T, ReturnType<typeof createRequestScope>>());
  const inFlight = useRef(new Set<keyof T>());
  const queued = useRef(new Set<keyof T>());
  const attempts = useRef(new Map<keyof T, number>());
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    const pendingTimers = timers.current;
    return () => {
      mounted.current = false;
      // Leaving the editor (unmount / view switch) sends debounced edits now instead of dropping them.
      for (const field of [...pendingTimers.keys()]) {
        window.clearTimeout(pendingTimers.get(field));
        pendingTimers.delete(field);
        run(field);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only; run() reads refs only
  }, []);

  function scopeFor(field: keyof T) {
    let scope = scopes.current.get(field);
    if (!scope) {
      scope = createRequestScope();
      scopes.current.set(field, scope);
    }
    return scope;
  }

  function finish(field: keyof T, requestId: number, value: T[keyof T], ok: boolean): void {
    // A reset/cancel happened while this request was in flight; its result is stale.
    if (!scopeFor(field).isRequest(requestId)) return;
    inFlight.current.delete(field);
    // The editor is gone: the save already went out, so skip state updates and retries.
    if (!mounted.current) return;
    const hasQueued = queued.current.delete(field);
    if (ok) {
      attempts.current.delete(field);
      dispatch({ type: "saved", field, dirty: draftRef.current[field] !== value });
    } else if (!hasQueued && !timers.current.has(field)) {
      const attempt = (attempts.current.get(field) ?? 0) + 1;
      if (attempt < MAX_ATTEMPTS) {
        // Back off a little before the next try; the field stays "saving".
        attempts.current.set(field, attempt);
        saveField(field, RETRY_BASE_DELAY_MS * attempt);
        return;
      }
      attempts.current.delete(field);
      dispatch({ type: "failed", field });
    }
    if (hasQueued) run(field);
  }

  function run(field: keyof T): void {
    // One request per field; edits made meanwhile are sent right after it finishes.
    if (inFlight.current.has(field)) {
      queued.current.add(field);
      return;
    }
    inFlight.current.add(field);
    const requestId = scopeFor(field).startRequest();
    const value = draftRef.current[field];
    if (mounted.current) dispatch({ type: "saving", field });
    saveRef.current(field, value).then(
      () => finish(field, requestId, value, true),
      () => finish(field, requestId, value, false),
    );
  }

  function setField<K extends keyof T>(field: K, value: T[K]): void {
    draftRef.current = { ...draftRef.current, [field]: value } as T;
    dispatch({ type: "edit", field, value });
  }

  function saveField(field: keyof T, delayMs = 0): void {
    const pending = timers.current.get(field);
    if (pending !== undefined) window.clearTimeout(pending);
    timers.current.delete(field);
    if (delayMs <= 0) {
      run(field);
      return;
    }
    timers.current.set(
      field,
      window.setTimeout(() => {
        timers.current.delete(field);
        run(field);
      }, delayMs),
    );
  }

  function retry(field: keyof T): void {
    attempts.current.delete(field);
    saveField(field);
  }

  function cancel(): void {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current.clear();
    inFlight.current.clear();
    queued.current.clear();
    attempts.current.clear();
    scopes.current.forEach((scope) => scope.startSession());
  }

  function reset(next: T): void {
    cancel();
    draftRef.current = next;
    dispatch({ type: "reset", draft: next });
  }

  return {
    draft: state.draft,
    status: state.status,
    getDraft: () => draftRef.current,
    setField,
    saveField,
    cancel,
    retry,
    reset,
  };
}
