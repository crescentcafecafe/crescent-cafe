import { describe, expect, it } from "vitest";
import { averageOrderValue, granularityFor, presetRange, previousRange, trendPercent } from "@/lib/report-range";

const wed = new Date(2026, 10, 18); // 18 Nov 2026

describe("report ranges", () => {
  it("builds each preset", () => {
    expect(presetRange("today", wed)).toEqual({ start: "2026-11-18", end: "2026-11-18" });
    expect(presetRange("yesterday", wed)).toEqual({ start: "2026-11-17", end: "2026-11-17" });
    expect(presetRange("7d", wed)).toEqual({ start: "2026-11-12", end: "2026-11-18" });
    expect(presetRange("30d", wed)).toEqual({ start: "2026-10-20", end: "2026-11-18" });
    expect(presetRange("month", wed)).toEqual({ start: "2026-11-01", end: "2026-11-18" });
  });
  it("finds the previous period of the same length", () => {
    expect(previousRange({ start: "2026-11-12", end: "2026-11-18" })).toEqual({ start: "2026-11-05", end: "2026-11-11" });
    expect(previousRange({ start: "2026-11-18", end: "2026-11-18" })).toEqual({ start: "2026-11-17", end: "2026-11-17" });
  });
  it("groups long ranges by month", () => {
    expect(granularityFor({ start: "2026-11-01", end: "2026-11-30" })).toBe("day");
    expect(granularityFor({ start: "2026-01-01", end: "2026-11-18" })).toBe("month");
  });
  it("calculates average order value and trend", () => {
    expect(averageOrderValue(100000, 8)).toBe(12500);
    expect(averageOrderValue(100000, 0)).toBeNull();
    expect(trendPercent(112, 100)).toBe(12);
    expect(trendPercent(80, 100)).toBe(-20);
    expect(trendPercent(50, 0)).toBeNull();
  });
});
