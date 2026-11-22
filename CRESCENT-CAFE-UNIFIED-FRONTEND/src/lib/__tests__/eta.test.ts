import { describe, expect, it } from "vitest";
import { estimateEta, longestPrep, travelMinutesFrom } from "@/lib/eta";

describe("estimateEta", () => {
  it("uses the longest prep time plus travel for delivery", () => {
    expect(estimateEta([{ prep_minutes: 10 }, { prep_minutes: 15 }], "delivery", 20)).toEqual({ low: 35, high: 45, label: "35–45 min" });
  });
  it("leaves out travel for pickup", () => {
    expect(estimateEta([{ prep_minutes: 12 }], "pickup", 20)?.label).toBe("10–20 min");
  });
  it("returns null when no item has a prep time", () => {
    expect(estimateEta([{}, { prep_minutes: null }, { prep_minutes: 0 }], "delivery")).toBeNull();
    expect(estimateEta([], "pickup")).toBeNull();
  });
  it("never goes below 5 minutes and ignores bad numbers", () => {
    expect(longestPrep([{ prep_minutes: Number.NaN }, { prep_minutes: 3 }])).toBe(3);
    expect(estimateEta([{ prep_minutes: 1 }], "pickup")?.low).toBe(5);
  });
  it("reads the travel allowance safely", () => {
    expect(travelMinutesFrom("25")).toBe(25);
    expect(travelMinutesFrom("abc")).toBe(20);
    expect(travelMinutesFrom(undefined)).toBe(20);
    expect(travelMinutesFrom("500")).toBe(20);
  });
});
