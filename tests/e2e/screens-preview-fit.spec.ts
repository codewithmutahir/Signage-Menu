import { expect, test, type Page } from "@playwright/test";

const HARNESS_URL = "/e2e/screens-harness";
const THUMB_FIT = ".screen-thumb .fitbox > .fitin";

type FitSnapshot = Record<string, { fontSize: string; over: boolean }>;

// Reads the inline font size and overflow flag of every mounted preview, keyed by screen name.
async function readFits(page: Page): Promise<FitSnapshot> {
  return page.evaluate(() => {
    const snapshot: Record<string, { fontSize: string; over: boolean }> = {};
    document.querySelectorAll<HTMLElement>(".screen-row").forEach((row) => {
      const name = row.querySelector<HTMLInputElement>(".screen-name")?.value ?? "";
      const inner = row.querySelector<HTMLElement>(".screen-thumb .fitbox > .fitin");
      const box = row.querySelector<HTMLElement>(".screen-thumb .fitbox");
      if (!name || !inner || !box) return;
      snapshot[name] = { fontSize: inner.style.fontSize, over: box.dataset.over === "1" };
    });
    return snapshot;
  });
}

async function waitForFontsIdle(page: Page) {
  await page.waitForFunction(() => document.fonts.status === "loaded", undefined, { timeout: 30_000 });
  // Give the loadingdone re-fit a frame to run.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 200))));
}

test.describe("Screens page preview fit", () => {
  test("font downloaded late gives the same fit as a fresh load", async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on("pageerror", (error) => pageErrors.push(error));

    // Hold back every font file so previews are measured with fallback metrics first.
    let releaseFonts!: () => void;
    const fontsGate = new Promise<void>((resolve) => {
      releaseFonts = resolve;
    });
    await page.route("**/_next/static/media/**", async (route) => {
      await fontsGate;
      await route.continue();
    });

    await page.goto(HARNESS_URL, { waitUntil: "commit" });
    await page.locator(THUMB_FIT).first().waitFor();
    // The bug scenario needs fonts still downloading while previews are fitted.
    expect(await page.evaluate(() => document.fonts.status)).toBe("loading");

    releaseFonts();
    await waitForFontsIdle(page);
    const afterLateFonts = await readFits(page);

    await page.unroute("**/_next/static/media/**");
    await page.goto(HARNESS_URL, { waitUntil: "commit" });
    await page.locator(THUMB_FIT).first().waitFor();
    await waitForFontsIdle(page);
    const freshLoad = await readFits(page);

    const names = Object.keys(freshLoad);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      expect(afterLateFonts[name], name).toEqual(freshLoad[name]);
    }
    expect(pageErrors).toEqual([]);
  });

  test("resizing the viewport does not change fitted sizes", async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on("pageerror", (error) => pageErrors.push(error));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(HARNESS_URL, { waitUntil: "commit" });
    await page.locator(THUMB_FIT).first().waitFor();
    await waitForFontsIdle(page);
    const wide = await readFits(page);

    await page.setViewportSize({ width: 800, height: 600 });
    await waitForFontsIdle(page);
    const narrow = await readFits(page);

    await page.setViewportSize({ width: 1920, height: 1080 });
    await waitForFontsIdle(page);
    const hd = await readFits(page);

    // Fit runs in canvas units, so viewport size must not change any font size.
    const shared = Object.keys(wide).filter((name) => name in narrow && name in hd);
    expect(shared.length).toBeGreaterThan(0);
    for (const name of shared) {
      expect(narrow[name], name).toEqual(wide[name]);
      expect(hd[name], name).toEqual(wide[name]);
    }
    expect(pageErrors).toEqual([]);
  });

  test("profiles main-thread cost of viewport resizes", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(HARNESS_URL, { waitUntil: "commit" });
    await page.locator(THUMB_FIT).first().waitFor();
    await waitForFontsIdle(page);

    // Scroll the whole list so every preview mounts: this is the "hundreds of screens" case.
    for (let step = 0; step < 40; step += 1) {
      await page.evaluate(() => window.scrollBy(0, window.innerHeight));
      await page.waitForTimeout(50);
    }
    await page.waitForTimeout(300);
    await waitForFontsIdle(page);

    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Performance.enable");
    const metric = async (name: string) => {
      const { metrics } = await cdp.send("Performance.getMetrics");
      return metrics.find((entry) => entry.name === name)?.value ?? 0;
    };

    // Long tasks (>50 ms) show where a resize blocks the main thread; CDP totals alone can read 0.
    await page.evaluate(() => {
      const w = window as unknown as { __longTaskMs: number };
      w.__longTaskMs = 0;
      new PerformanceObserver((list) => {
        list.getEntries().forEach((entry) => {
          w.__longTaskMs += entry.duration;
        });
      }).observe({ type: "longtask", buffered: false });
    });

    const RESIZES = 10;
    const sizes = [
      { width: 1280, height: 800 },
      { width: 1440, height: 900 },
    ];
    const before = {
      script: await metric("ScriptDuration"),
      layout: await metric("LayoutDuration"),
      recalcStyle: await metric("RecalcStyleDuration"),
    };
    const started = Date.now();
    for (let index = 0; index < RESIZES; index += 1) {
      await page.setViewportSize(sizes[index % sizes.length]!);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(null))));
    }
    const wallMs = Date.now() - started;
    await waitForFontsIdle(page);
    const after = {
      script: await metric("ScriptDuration"),
      layout: await metric("LayoutDuration"),
      recalcStyle: await metric("RecalcStyleDuration"),
    };

    const longTaskMs = await page.evaluate(() => Math.round((window as unknown as { __longTaskMs: number }).__longTaskMs));
    const report = {
      resizes: RESIZES,
      previewsMounted: Object.keys(await readFits(page)).length,
      wallMs,
      longTaskMs,
      scriptMs: Math.round((after.script - before.script) * 1000),
      layoutMs: Math.round((after.layout - before.layout) * 1000),
      recalcStyleMs: Math.round((after.recalcStyle - before.recalcStyle) * 1000),
    };
    testInfo.annotations.push({ type: "resize-profile", description: JSON.stringify(report) });
    console.log("resize-profile", JSON.stringify(report));

    // Sanity only: a resize loop that takes seconds of script time means each frame is re-fitting.
    expect(report.scriptMs).toBeLessThan(5_000);
  });
});
