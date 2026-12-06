import { describe, expect, it } from "vitest";

import { parseColor, parseZone, zoneColors, themeAt } from "@/lib/menu/design";

describe("parseColor", () => {
  it("accepts a 6-digit hex and uppercases it", () => {
    expect(parseColor("#1a2b3c")).toBe("#1A2B3C");
  });

  it("drops anything that is not a 6-digit hex", () => {
    expect(parseColor("red")).toBeUndefined();
    expect(parseColor("#123")).toBeUndefined();
    expect(parseColor("url(javascript:alert(1))")).toBeUndefined();
    expect(parseColor(42)).toBeUndefined();
  });
});

describe("parseZone colour", () => {
  it("keeps a valid custom colour on a menu zone", () => {
    const zone = parseZone({ id: "z", t: "menu", r: [0, 0, 100, 100], theme: 1, color: "#112233" });
    expect(zone?.t === "menu" && zone.color).toBe("#112233");
  });

  it("drops an invalid custom colour and falls back to the preset", () => {
    const zone = parseZone({ id: "z", t: "clock", r: [0, 0, 100, 100], theme: 1, color: "bad" });
    expect(zone?.color).toBeUndefined();
    expect(zone && zoneColors(zone).background).toBe(themeAt(1).background);
  });
});

describe("zoneColors", () => {
  it("uses white text on a dark custom background", () => {
    const colors = zoneColors({ id: "z", t: "clock", r: [0, 0, 100, 100], theme: 0, color: "#101010" });
    expect(colors.background).toBe("#101010");
    expect(colors.foreground).toBe("#F2EFE6");
  });

  it("uses dark text on a light custom background", () => {
    const colors = zoneColors({ id: "z", t: "clock", r: [0, 0, 100, 100], theme: 0, color: "#F0F0F0" });
    expect(colors.foreground).toBe("#2A2418");
  });
});
