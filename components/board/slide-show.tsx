"use client";

import { useEffect, useState } from "react";

import type { SignageSlide, SlideFit } from "@/lib/menu/types";

type SlideShowProps = {
  slides: SignageSlide[];
  duration: number;
  fit: SlideFit;
};

export function SlideShow({ slides, duration, fit }: SlideShowProps) {
  const [index, setIndex] = useState(0);
  const count = slides.length;
  const current = count === 0 ? 0 : index % count;
  const slide = slides[current];

  useEffect(() => {
    if (count < 2) return;
    const timer = window.setTimeout(() => {
      setIndex((value) => (value + 1) % count);
    }, duration * 1000);
    return () => window.clearTimeout(timer);
  }, [count, current, duration]);

  useEffect(() => {
    if (count < 2) return;
    const upcoming = slides[(current + 1) % count];
    if (!upcoming) return;
    const image = new Image();
    image.src = upcoming.src;
  }, [count, current, slides]);

  useEffect(() => {
    if (count < 2) return;
    function onKey(event: KeyboardEvent) {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea, select")) return;
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 1 : -1;
      setIndex((value) => (value + step + count) % count);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [count]);

  if (!slide) return <p className="slide-empty">No images yet</p>;

  return (
    <div className="slide-stage">
      {/* Plain img on purpose: next/image srcset would decode extra copies, and older Fire TV Silk runs out of memory. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={slide.src} alt="" style={{ objectFit: fit }} />
    </div>
  );
}
