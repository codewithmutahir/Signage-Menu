"use client";

import { useEffect, useState, type RefObject } from "react";

/**
 * Turns true once the element has been near the viewport, then stays true.
 * Keeps heavy previews out of the first paint; keeping them mounted avoids re-measuring on scroll back.
 */
export function useHasBeenInView(ref: RefObject<HTMLElement | null>): boolean {
  // Browsers without IntersectionObserver show the content right away instead of never showing it.
  const [hasBeenInView, setHasBeenInView] = useState(
    () => typeof window !== "undefined" && typeof IntersectionObserver === "undefined",
  );
  useEffect(() => {
    const node = ref.current;
    if (hasBeenInView || !node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setHasBeenInView(true);
        observer.disconnect();
      },
      { rootMargin: "300px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, hasBeenInView]);
  return hasBeenInView;
}
