"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { fetchItems } from "@/lib/api/browser";
import type { MenuItem } from "@/lib/menu/types";

const SEARCH_DEBOUNCE_MS = 350;
const LOAD_ERROR_FALLBACK = "Could not load menu items.";

type LoadStatus = "idle" | "loading" | "ready" | "error";

export type ItemsLibrary = {
  items: MenuItem[];
  /** Search text as typed. Updates on every keystroke; the fetch is debounced. */
  query: string;
  status: LoadStatus;
  isLoadingMore: boolean;
  /** Set when the first page or the next page failed. Shown with Retry. */
  error: string | null;
  hasMore: boolean;
  /** Server count for the current search. Kept in step with saves and removes on loaded rows. */
  total: number;
  ensureLoaded: () => void;
  setQuery: (text: string) => void;
  loadMore: () => void;
  retry: () => void;
  /** Apply rows the server just saved. Adds, replaces or drops each row without refetching. */
  applyItems: (changed: MenuItem[]) => void;
  removeItem: (id: string) => void;
};

function mergeById(current: MenuItem[], next: MenuItem[]): MenuItem[] {
  const seen = new Set(current.map((item) => item.id));
  return [...current, ...next.filter((item) => !seen.has(item.id))];
}

/** Same order the server uses: category, then name. */
export function compareItems(a: MenuItem, b: MenuItem): number {
  return a.category.localeCompare(b.category) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

/**
 * Put one row in its sorted place, replacing any older copy. When more pages exist and the row
 * sorts after the last loaded row, drop it here: the next page brings it in order.
 */
export function placeItem(list: MenuItem[], item: MenuItem, hasMore: boolean): MenuItem[] {
  const rest = list.filter((row) => row.id !== item.id);
  const last = rest[rest.length - 1];
  if (hasMore && last && compareItems(item, last) > 0) return rest;
  const at = rest.findIndex((row) => compareItems(item, row) < 0);
  return at === -1 ? [...rest, item] : [...rest.slice(0, at), item, ...rest.slice(at)];
}

/** Same rule as the server search: case-insensitive match on name or category. */
export function matchesItemQuery(item: MenuItem, lowerQuery: string): boolean {
  if (!lowerQuery) return true;
  return item.name.toLowerCase().includes(lowerQuery) || item.category.toLowerCase().includes(lowerQuery);
}

function messageFor(error: unknown): string {
  return error instanceof Error && error.message ? error.message : LOAD_ERROR_FALLBACK;
}

/**
 * Paged item list for the Items screen. Pickers elsewhere keep the full list from the dashboard.
 * A generation counter drops responses from an older query or reload (latest-wins).
 */
export function useItemsLibrary(): ItemsLibrary {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [query, setQueryDraft] = useState("");
  const [status, setStatus] = useState<LoadStatus>("idle");
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generationRef = useRef(0);
  const statusRef = useRef<LoadStatus>("idle");
  const queryRef = useRef("");
  const cursorRef = useRef<string | null>(null);
  const loadingMoreRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Mirrors the loaded rows so applyItems/removeItem can tell new rows from edits without a side effect in a state updater.
  const itemsRef = useRef<MenuItem[]>([]);

  const updateStatus = useCallback((next: LoadStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const loadFirst = useCallback(
    async (text: string) => {
      const generation = ++generationRef.current;
      queryRef.current = text;
      loadingMoreRef.current = false;
      setIsLoadingMore(false);
      setMoreFailed(false);
      setError(null);
      updateStatus("loading");
      try {
        const page = await fetchItems({ query: text });
        if (generation !== generationRef.current) return;
        cursorRef.current = page.nextCursor;
        setItems(page.items);
        setNextCursor(page.nextCursor);
        setTotal(page.total);
        updateStatus("ready");
      } catch (caught) {
        if (generation !== generationRef.current) return;
        setError(messageFor(caught));
        updateStatus("error");
      }
    },
    [updateStatus],
  );

  const ensureLoaded = useCallback(() => {
    if (statusRef.current !== "idle" && statusRef.current !== "error") return;
    void loadFirst(queryRef.current);
  }, [loadFirst]);

  const setQuery = useCallback(
    (text: string) => {
      setQueryDraft(text);
      if (timerRef.current) clearTimeout(timerRef.current);
      const trimmed = text.trim();
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        if (trimmed === queryRef.current) return;
        void loadFirst(trimmed);
      }, SEARCH_DEBOUNCE_MS);
    },
    [loadFirst],
  );

  const loadMore = useCallback(async () => {
    const cursor = cursorRef.current;
    if (!cursor || loadingMoreRef.current || statusRef.current !== "ready") return;
    const generation = generationRef.current;
    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    setMoreFailed(false);
    setError(null);
    try {
      const page = await fetchItems({ query: queryRef.current, cursor });
      if (generation !== generationRef.current) return;
      cursorRef.current = page.nextCursor;
      setItems((current) => mergeById(current, page.items));
      setNextCursor(page.nextCursor);
      loadingMoreRef.current = false;
      setIsLoadingMore(false);
    } catch (caught) {
      if (generation !== generationRef.current) return;
      loadingMoreRef.current = false;
      setIsLoadingMore(false);
      setMoreFailed(true);
      setError(messageFor(caught));
    }
  }, []);

  const retry = useCallback(() => {
    if (moreFailed) {
      void loadMore();
      return;
    }
    void loadFirst(queryRef.current);
  }, [loadFirst, loadMore, moreFailed]);

  const applyItems = useCallback((changed: MenuItem[]) => {
    if (statusRef.current === "idle") return;
    const lowerQuery = queryRef.current.toLowerCase();
    const hasMore = cursorRef.current !== null;
    const known = new Set(itemsRef.current.map((item) => item.id));
    // Only a brand-new row changes the count; edits to visible rows do not.
    const added = changed.filter((item) => !known.has(item.id) && matchesItemQuery(item, lowerQuery)).length;
    if (added > 0) setTotal((current) => current + added);
    setItems((current) =>
      changed.reduce(
        (list, item) => (matchesItemQuery(item, lowerQuery) ? placeItem(list, item, hasMore) : list.filter((row) => row.id !== item.id)),
        current,
      ),
    );
  }, []);

  const removeItem = useCallback((id: string) => {
    if (itemsRef.current.some((item) => item.id === id)) setTotal((current) => Math.max(0, current - 1));
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return useMemo(
    () => ({
      items,
      query,
      status,
      isLoadingMore,
      error,
      hasMore: nextCursor !== null,
      total,
      ensureLoaded,
      setQuery,
      loadMore: () => void loadMore(),
      retry,
      applyItems,
      removeItem,
    }),
    [items, query, status, isLoadingMore, error, nextCursor, total, ensureLoaded, setQuery, loadMore, retry, applyItems, removeItem],
  );
}
