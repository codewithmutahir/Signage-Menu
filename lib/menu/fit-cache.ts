export type FitResult = { fontSize: string; over: boolean };

export type FitCache = {
  get(key: string): FitResult[] | undefined;
  set(key: string, results: FitResult[]): void;
};

/** Bounded map: once full, the oldest-inserted entry is dropped first. */
export function createFitCache(limit: number): FitCache {
  const entries = new Map<string, FitResult[]>();
  return {
    get: (key) => entries.get(key),
    set(key, results) {
      if (!entries.has(key) && entries.size >= limit) {
        const oldest = entries.keys().next();
        if (!oldest.done) entries.delete(oldest.value);
      }
      entries.set(key, results);
    },
  };
}

/**
 * Text measured while a web font is still downloading uses fallback metrics, so the
 * result is only safe to cache once no font is loading.
 */
export function isFontSetReady(fonts: { status: string } | undefined): boolean {
  return !fonts || fonts.status === "loaded";
}
