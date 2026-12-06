"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

import { ItemPhoto } from "@/components/board/item-photo";
import { SlideShow } from "@/components/board/slide-show";
import { resolveMenuZone } from "@/lib/menu/categories";
import { BOARD_SIZE, zoneColors } from "@/lib/menu/design";
import { fontStacks } from "@/lib/menu/fonts";
import { fitTextBox, scaleCanvas } from "@/lib/menu/fit-text";
import { formatPrice } from "@/lib/menu/format";
import type { MenuItem, Orientation, Zone, ZoneRect } from "@/lib/menu/types";

type MenuBoardProps = {
  className?: string;
  orientation: Orientation;
  zones: Zone[];
  items: MenuItem[];
  selectedIndex?: number;
  onSelect?: (index: number) => void;
  onOverflowChange?: (isOverflowing: boolean) => void;
  /** Thumbnails skip the 1 s clock timer; one paint is enough for a static preview. */
  isPreview?: boolean;
};

function displayedRect(rect: ZoneRect, isPortrait: boolean): ZoneRect {
  return isPortrait ? [rect[1], rect[0], rect[3], rect[2]] : rect;
}

function paintClock(root: ParentNode) {
  const now = new Date();
  const time = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const date = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
  root.querySelectorAll(".mlclk").forEach((element) => {
    element.textContent = time;
  });
  root.querySelectorAll(".mldt").forEach((element) => {
    element.textContent = date;
  });
}

type FitResult = { fontSize: string; over: boolean };

// Fitting runs many forced layouts per text box. Its result depends only on content, so a board
// that remounts (back to Screens, scrolling) reuses it. Results are stored only after fonts load,
// because text measured with fallback fonts gives wrong sizes.
const FIT_CACHE_LIMIT = 200;
const fitCache = new Map<string, FitResult[]>();
let fontsSettled = false;

function applyFit(box: HTMLElement, entry: FitResult) {
  const inner = box.firstElementChild;
  if (inner instanceof HTMLElement) inner.style.fontSize = entry.fontSize;
  if (entry.over) box.dataset.over = "1";
  else delete box.dataset.over;
}

function fitBoxes(canvas: HTMLElement, cacheKey: string | null): boolean {
  const boxes = Array.from(canvas.querySelectorAll<HTMLElement>(".fitbox"));
  const cached = cacheKey ? fitCache.get(cacheKey) : undefined;
  if (cached && cached.length === boxes.length) {
    boxes.forEach((box, index) => applyFit(box, cached[index]));
    return cached.some((entry) => entry.over);
  }
  const results = boxes.map((box): FitResult => {
    const over = fitTextBox(box);
    const inner = box.firstElementChild;
    return { fontSize: inner instanceof HTMLElement ? inner.style.fontSize : "", over };
  });
  if (cacheKey) {
    if (fitCache.size >= FIT_CACHE_LIMIT) {
      const oldest = fitCache.keys().next();
      if (!oldest.done) fitCache.delete(oldest.value);
    }
    fitCache.set(cacheKey, results);
  }
  return results.some((entry) => entry.over);
}

export function MenuBoard({ className, orientation, zones, items, selectedIndex, onSelect, onOverflowChange, isPreview = false }: MenuBoardProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const onOverflowChangeRef = useRef(onOverflowChange);
  const isPortrait = orientation === "portrait";
  const size = isPortrait ? BOARD_SIZE.portrait : BOARD_SIZE.landscape;

  useLayoutEffect(() => {
    onOverflowChangeRef.current = onOverflowChange;
  });

  useLayoutEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    let cancelled = false;
    const measure = () => {
      // Hidden boards report 0 size; fitting them would cache wrong font sizes.
      if (root.clientWidth === 0 || root.clientHeight === 0) return;
      scaleCanvas(root, canvas, size.width, size.height);
      const cacheKey = fontsSettled ? JSON.stringify([isPortrait, zones, items]) : null;
      const isOverflowing = fitBoxes(canvas, cacheKey);
      paintClock(root);
      onOverflowChangeRef.current?.(isOverflowing);
    };
    measure();
    const observer = new ResizeObserver(() => measure());
    observer.observe(root);
    const timer = isPreview ? null : window.setInterval(() => paintClock(root), 1000);
    void (document.fonts?.ready ?? Promise.resolve()).then(() => {
      fontsSettled = true;
      if (!cancelled && root.contains(canvas)) measure();
    });
    return () => {
      cancelled = true;
      observer.disconnect();
      if (timer !== null) window.clearInterval(timer);
    };
  }, [isPortrait, isPreview, items, selectedIndex, size.height, size.width, zones]);

  return (
    <div ref={rootRef} className={["mlroot", className].filter(Boolean).join(" ")}>
      <div ref={canvasRef} className="mlcanvas" style={{ width: size.width, height: size.height }}>
        {zones.map((zone, index) => (
          <ZoneFrame
            key={zone.id}
            zone={zone}
            index={index}
            isPortrait={isPortrait}
            isSelected={selectedIndex === index}
            onSelect={onSelect}
          >
            <ZoneBody zone={zone} items={items} />
          </ZoneFrame>
        ))}
      </div>
    </div>
  );
}

function ZoneFrame({
  zone,
  index,
  isPortrait,
  isSelected,
  onSelect,
  children,
}: {
  zone: Zone;
  index: number;
  isPortrait: boolean;
  isSelected: boolean;
  onSelect?: (index: number) => void;
  children: ReactNode;
}) {
  const theme = zoneColors(zone);
  const stacks = fontStacks(zone.font);
  const rect = displayedRect(zone.r, isPortrait);
  const className = ["mz", zone.t === "slides" ? "mz-slides" : "", isSelected ? "sel" : ""].filter(Boolean).join(" ");
  const style = {
    left: `${rect[0]}%`,
    top: `${rect[1]}%`,
    width: `${rect[2]}%`,
    height: `${rect[3]}%`,
    background: theme.background,
    color: theme.foreground,
    ["--ac" as string]: theme.accent,
    ...(stacks
      ? {
          fontFamily: stacks.body,
          ["--hd" as string]: stacks.heading,
          ["--body" as string]: stacks.body,
        }
      : {}),
  };
  if (!onSelect) return <div className={className} style={style}>{children}</div>;
  return (
    <button
      type="button"
      className={className}
      style={style}
      aria-pressed={isSelected}
      aria-label={`Zone ${index + 1}`}
      onClick={() => onSelect(index)}
    >
      {children}
    </button>
  );
}

function ZoneBody({ zone, items }: { zone: Zone; items: MenuItem[] }) {
  if (zone.t === "slides") return <SlideShow slides={zone.slides} duration={zone.duration} fit={zone.fit} />;
  if (zone.t === "menu") return <MenuZoneBody zone={zone} items={items} />;
  if (zone.t === "promo") {
    return (
      <div className="fitbox mid" data-max="150">
        <div className="fitin">
          <div className="ph">{zone.h}</div>
          <div className="ps">{zone.s}</div>
        </div>
      </div>
    );
  }
  return (
    <div className="clkbox">
      <div className="mlclk" />
      <div className="mldt" />
    </div>
  );
}

function MenuZoneBody({ zone, items }: { zone: Extract<Zone, { t: "menu" }>; items: MenuItem[] }) {
  const content = resolveMenuZone(zone, items);
  const hasItems = content.sections.some((section) => section.items.length > 0);
  return (
    <>
      {content.title ? <h2 className="zt">{content.title}</h2> : null}
      <div className="fitbox" data-max="52">
        <div className="fitin col" style={{ columns: zone.cols || 1 }}>
          {hasItems ? content.sections.flatMap((section) => [
            section.heading ? <div key={`${section.heading}-heading`} className="cg">{section.heading}</div> : null,
            ...section.items.map((item) => (
              <div key={item.id} className={item.available ? "it" : "it out"}>
                {item.image ? <ItemPhoto image={item.image} alt="" variant="board" /> : null}
                <span className="it-name">{item.name}</span>
                <i aria-hidden="true" />
                {item.available ? (zone.prices ? <b>{formatPrice(item.price)}</b> : null) : <b>Sold out</b>}
              </div>
            )),
          ]) : <div className="mutz">No items yet</div>}
        </div>
      </div>
    </>
  );
}
