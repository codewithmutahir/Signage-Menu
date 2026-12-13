import { createElement } from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { type Autosave, autosaveReducer, type AutosaveState, useAutosave } from "@/hooks/use-autosave";

type Draft = { name: string; items: string[] };

const start: AutosaveState<Draft> = {
  draft: { name: "Lunch", items: ["a"] },
  status: { name: "idle", items: "idle" },
};

describe("autosaveReducer", () => {
  it("moves a field from dirty to saving on edit and send", () => {
    const edited = autosaveReducer(start, { type: "edit", field: "name", value: "Dinner" });
    expect(edited.status.name).toBe("dirty");
    expect(edited.draft.name).toBe("Dinner");

    const sending = autosaveReducer(edited, { type: "saving", field: "name" });
    expect(sending.status.name).toBe("saving");
  });

  it("returns a field to idle when the save succeeds with no newer edit", () => {
    const saving = autosaveReducer(
      autosaveReducer(start, { type: "edit", field: "name", value: "Dinner" }),
      { type: "saving", field: "name" },
    );
    const saved = autosaveReducer(saving, { type: "saved", field: "name", dirty: false });
    expect(saved.status.name).toBe("idle");
    expect(saved.draft.name).toBe("Dinner");
  });

  it("keeps the field dirty when a newer edit landed during the save (latest-wins)", () => {
    const saving = autosaveReducer(
      autosaveReducer(start, { type: "edit", field: "items", value: ["a", "b"] }),
      { type: "saving", field: "items" },
    );
    // Older request succeeds while the user already changed the list again.
    const newer = autosaveReducer(saving, { type: "edit", field: "items", value: ["c"] });
    const olderResult = autosaveReducer(newer, { type: "saved", field: "items", dirty: true });

    expect(olderResult.status.items).toBe("dirty");
    expect(olderResult.draft.items).toEqual(["c"]);
  });

  it("marks the field error after failure but keeps the user's value in the draft", () => {
    const edited = autosaveReducer(start, { type: "edit", field: "name", value: "Dinner" });
    const failed = autosaveReducer(edited, { type: "failed", field: "name" });

    expect(failed.status.name).toBe("error");
    expect(failed.draft.name).toBe("Dinner");
    expect(failed.status.items).toBe("idle");
  });

  it("resets the draft and all statuses", () => {
    const failed = autosaveReducer(start, { type: "failed", field: "name" });
    const reset = autosaveReducer(failed, {
      type: "reset",
      draft: { name: "Breakfast", items: [] },
    });

    expect(reset.draft).toEqual({ name: "Breakfast", items: [] });
    expect(reset.status).toEqual({ name: "idle", items: "idle" });
  });
});

describe("useAutosave unmount flush", () => {
  it("sends a pending debounced edit once when the editor unmounts before the delay", async () => {
    // Node test env has no DOM: a bare window (timers only) lets React render a null component.
    const globals = globalThis as unknown as Record<string, unknown>;
    const previousWindow = globals.window;
    globals.window = {
      setTimeout: (...args: Parameters<typeof setTimeout>) => globalThis.setTimeout(...args),
      clearTimeout: (id: ReturnType<typeof setTimeout> | undefined) => globalThis.clearTimeout(id),
    };
    globals.IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    try {
      const save = vi.fn(async () => {});
      let api: Autosave<Draft> | null = null;
      function Harness() {
        api = useAutosave<Draft>({ name: "", items: [] }, save);
        return null;
      }
      // React reads these DOM hooks during commit; they are inert stubs here.
      const fakeDocument = {
        activeElement: null,
        addEventListener() {},
        removeEventListener() {},
        defaultView: { HTMLIFrameElement: class {}, document: null as unknown },
      };
      fakeDocument.defaultView.document = fakeDocument;
      const container = {
        nodeType: 1,
        tagName: "DIV",
        ownerDocument: fakeDocument,
        firstChild: null,
        addEventListener() {},
        removeEventListener() {},
        appendChild() {},
        removeChild() {},
        insertBefore() {},
      };
      const root = createRoot(container as unknown as Element);
      await act(async () => root.render(createElement(Harness)));

      act(() => {
        api!.setField("name", "Lunch");
        api!.saveField("name", 400);
      });
      expect(save).not.toHaveBeenCalled();

      act(() => root.unmount());
      expect(save).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledWith("name", "Lunch");

      await act(async () => {
        await vi.runAllTimersAsync();
      });
      expect(save).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
      globals.window = previousWindow;
      delete globals.IS_REACT_ACT_ENVIRONMENT;
    }
  });
});
