"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { fetchMedia } from "@/lib/api/browser";
import type { MediaAssetRecord, MediaStorageUsage } from "@/lib/menu/types";

const SEARCH_DEBOUNCE_MS = 350;
const LOAD_ERROR_FALLBACK = "Could not load the media library.";

type LoadStatus = "idle" | "loading" | "ready" | "error";

export type MediaLibrary = {
  items: MediaAssetRecord[];
  storage: MediaStorageUsage | null;
  /** Search text as typed. Updates on every keystroke; the fetch is debounced. */
  query: string;
  status: LoadStatus;
  isLoadingMore: boolean;
  /** Set when the first page or the next page failed. Shown with Retry. */
  error: string | null;
  hasMore: boolean;
  ensureLoaded: () => void;
  setQuery: (text: string) => void;
  loadMore: () => void;
  retry: () => void;
  applyStorage: (storage: MediaStorageUsage) => void;
  prependUploaded: (asset: MediaAssetRecord) => void;
  removeIds: (ids: string[]) => void;
  reset: () => void;
};

function mergeById(current: MediaAssetRecord[], next: MediaAssetRecord[]): MediaAssetRecord[] {
  const seen = new Set(current.map((asset) => asset.id));
  return [...current, ...next.filter((asset) => !seen.has(asset.id))];
}

function messageFor(error: unknown): string {
  return error instanceof Error && error.message ? error.message : LOAD_ERROR_FALLBACK;
}

/**
 * Paged media library state for the dashboard, MediaView and the picker.
 * A generation counter drops responses from an older query or reset (latest-wins).
 */
export function useMediaLibrary(): MediaLibrary {
  const [items, setItems] = useState<MediaAssetRecord[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [storage, setStorage] = useState<MediaStorageUsage | null>(null);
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
        const page = await fetchMedia({ query: text });
        if (generation !== generationRef.current) return;
        cursorRef.current = page.nextCursor;
        setItems(page.items);
        setNextCursor(page.nextCursor);
        setStorage(page.storage);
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
      const page = await fetchMedia({ query: queryRef.current, cursor });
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

  const applyStorage = useCallback((next: MediaStorageUsage) => {
    setStorage(next);
  }, []);

  const prependUploaded = useCallback((asset: MediaAssetRecord) => {
    // While a search is active the new image may not match it, so leave the list alone.
    if (queryRef.current !== "") return;
    setItems((current) => (current.some((item) => item.id === asset.id) ? current : [asset, ...current]));
  }, []);

  const removeIds = useCallback((ids: string[]) => {
    const removed = new Set(ids);
    setItems((current) => current.filter((asset) => !removed.has(asset.id)));
  }, []);

  const reset = useCallback(() => {
    generationRef.current += 1;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    queryRef.current = "";
    cursorRef.current = null;
    loadingMoreRef.current = false;
    setItems([]);
    setNextCursor(null);
    setStorage(null);
    setQueryDraft("");
    setIsLoadingMore(false);
    setMoreFailed(false);
    setError(null);
    updateStatus("idle");
  }, [updateStatus]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return useMemo(
    () => ({
      items,
      storage,
      query,
      status,
      isLoadingMore,
      error,
      hasMore: nextCursor !== null,
      ensureLoaded,
      setQuery,
      loadMore: () => void loadMore(),
      retry,
      applyStorage,
      prependUploaded,
      removeIds,
      reset,
    }),
    [
      items,
      storage,
      query,
      status,
      isLoadingMore,
      error,
      nextCursor,
      ensureLoaded,
      setQuery,
      loadMore,
      retry,
      applyStorage,
      prependUploaded,
      removeIds,
      reset,
    ],
  );
}
