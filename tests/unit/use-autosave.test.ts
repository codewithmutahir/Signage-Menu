import { describe, expect, it } from "vitest";

import { autosaveReducer, type AutosaveState } from "@/hooks/use-autosave";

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
