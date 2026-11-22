import { describe, expect, it } from "vitest";
import { fitWithin, formatBytes } from "@/lib/image-resize";

describe("fitWithin", () => {
  it("shrinks the long side to the limit and keeps proportions", () => {
    expect(fitWithin(4000, 3000, 1000)).toEqual({ width: 1000, height: 750 });
    expect(fitWithin(3000, 4000, 1000)).toEqual({ width: 750, height: 1000 });
  });
  it("never enlarges a small picture", () => { expect(fitWithin(500, 400, 1000)).toEqual({ width: 500, height: 400 }); });
  it("handles bad sizes", () => { expect(fitWithin(0, 100)).toEqual({ width: 0, height: 0 }); expect(fitWithin(Number.NaN, 100)).toEqual({ width: 0, height: 0 }); });
});
describe("formatBytes", () => {
  it("is readable", () => { expect(formatBytes(1536000)).toBe("1.5 MB"); expect(formatBytes(90000)).toBe("88 KB"); expect(formatBytes(10)).toBe("1 KB"); });
});
