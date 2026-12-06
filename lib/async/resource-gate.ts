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
