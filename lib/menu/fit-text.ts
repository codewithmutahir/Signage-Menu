function isMeasurableElement(value: Element | null): value is HTMLElement {
  return value !== null && "style" in value && "scrollHeight" in value && "scrollWidth" in value;
}

/** Largest font size at which the zone still fits. Returns true when even the minimum overflows. */
export function fitTextBox(box: HTMLElement): boolean {
  const inner = box.firstElementChild;
  if (!isMeasurableElement(inner)) return false;
  const highStart = Number(box.dataset.max) || 52;
  let high = highStart;
  let low = 14;
  const fits = (size: number) => {
    inner.style.fontSize = `${size}px`;
    return inner.scrollHeight <= box.clientHeight + 1 && inner.scrollWidth <= box.clientWidth + 1;
  };
  delete box.dataset.over;
  if (fits(high)) return false;
  if (!fits(low)) {
    box.dataset.over = "1";
    return true;
  }
  while (high - low > 0.5) {
    const mid = (low + high) / 2;
    if (fits(mid)) low = mid;
    else high = mid;
  }
  inner.style.fontSize = `${low}px`;
  return false;
}

export function scaleCanvas(viewport: HTMLElement, canvas: HTMLElement, width: number, height: number): void {
  const scale = Math.min(viewport.clientWidth / width, viewport.clientHeight / height);
  const x = (viewport.clientWidth - width * scale) / 2;
  const y = (viewport.clientHeight - height * scale) / 2;
  canvas.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
}
