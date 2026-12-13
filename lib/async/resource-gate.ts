/** Tracks whether a dashboard resource was already fetched this session. */
export type ResourceGate = {
  shouldLoad(force?: boolean): boolean;
  markLoaded(): void;
  invalidate(): void;
  isLoaded(): boolean;
};

export function createResourceGate(): ResourceGate {
  let loaded = false;
  return {
    shouldLoad(force = false) {
      if (force) return true;
      return !loaded;
    },
    markLoaded() {
      loaded = true;
    },
    invalidate() {
      loaded = false;
    },
    isLoaded() {
      return loaded;
    },
  };
}

/** Like ResourceGate, but expires after ttlMs so semi-fresh data can refresh. */
export function createTtlResourceGate(ttlMs: number): ResourceGate {
  let loadedAt = 0;
  return {
    shouldLoad(force = false) {
      if (force) return true;
      if (!loadedAt) return true;
      return Date.now() - loadedAt >= ttlMs;
    },
    markLoaded() {
      loadedAt = Date.now();
    },
    invalidate() {
      loadedAt = 0;
    },
    isLoaded() {
      return loadedAt > 0;
    },
  };
}

/** Per-id gate for N+1-prone lists (e.g. schedules by screen). */
export type KeyedResourceGate = {
  missing(ids: readonly string[], force?: boolean): string[];
  markLoaded(ids: readonly string[]): void;
  invalidate(id?: string): void;
};

export function createKeyedResourceGate(): KeyedResourceGate {
  const loaded = new Set<string>();
  return {
    missing(ids, force = false) {
      if (force) return [...ids];
      return ids.filter((id) => !loaded.has(id));
    },
    markLoaded(ids) {
      for (const id of ids) loaded.add(id);
    },
    invalidate(id) {
      if (id === undefined) loaded.clear();
      else loaded.delete(id);
    },
  };
}

/**
 * Shares one pending fetch: callers that arrive meanwhile await the same promise.
 * A forced call starts a fresh fetch and becomes the latest; the older fetch's
 * result is superseded and must not be applied by the caller.
 */
export type InFlightFetch<T> = {
  run(fetcher: () => Promise<T>, options?: { force?: boolean }): Promise<T>;
  /** Empties the slot (sign-out / user change); a pending fetch's result is no longer shared. */
  reset(): void;
};

export function createInFlightFetch<T>(): InFlightFetch<T> {
  let pending: Promise<T> | null = null;
  let latest = 0;
  return {
    run(fetcher, options) {
      if (pending && !options?.force) return pending;
      latest += 1;
      const generation = latest;
      const current: Promise<T> = fetcher().finally(() => {
        // Only the newest fetch may clear the shared slot.
        if (generation === latest) pending = null;
      });
      pending = current;
      return current;
    },
    reset() {
      // Bumping `latest` stops the old fetch from clearing a slot a later call may own.
      latest += 1;
      pending = null;
    },
  };
}
