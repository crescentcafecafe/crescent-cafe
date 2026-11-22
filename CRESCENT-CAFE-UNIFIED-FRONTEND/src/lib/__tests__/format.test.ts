import { describe, expect, it } from "vitest";
import { bpsToPercent, cleanPhone, daysBetween, formatDate, humanize, isoDate, money, paiseToRupees, percentToBps, rupeesToPaise } from "@/lib/format";

describe("rupeesToPaise", () => {
  it("converts whole and decimal rupees exactly", () => {
    expect(rupeesToPaise("149")).toBe(14900);
    expect(rupeesToPaise("149.5")).toBe(14950);
    expect(rupeesToPaise("1,499.00")).toBe(149900);
    expect(rupeesToPaise("0.1")).toBe(10);
    expect(rupeesToPaise("19.99")).toBe(1999);
    expect(rupeesToPaise(20)).toBe(2000);
  });
  it("rejects anything that is not a plain non-negative amount", () => {
    for (const bad of ["", " ", "abc", "-5", "1.005", "1e3", "₹10", null, undefined]) expect(rupeesToPaise(bad as never)).toBeNull();
  });
});

describe("paiseToRupees / money", () => {
  it("round-trips", () => {
    expect(paiseToRupees(14900)).toBe("149");
    expect(paiseToRupees(14950)).toBe("149.50");
    expect(rupeesToPaise(paiseToRupees(1999))).toBe(1999);
  });
  it("formats INR without decimals and treats missing as zero", () => {
    expect(money(14900).replace(/\s/g, "")).toBe("₹149");
    expect(money(undefined).replace(/\s/g, "")).toBe("₹0");
  });
});

describe("percent helpers", () => {
  it("converts percent to basis points within a maximum", () => {
    expect(percentToBps("20")).toBe(2000);
    expect(percentToBps("5.25")).toBe(525);
    expect(percentToBps("100")).toBe(10000);
    expect(percentToBps("100.01")).toBeNull();
    expect(percentToBps("-1")).toBeNull();
    expect(percentToBps("abc")).toBeNull();
    expect(percentToBps("150", 200)).toBe(15000);
  });
  it("formats basis points back to percent", () => {
    expect(bpsToPercent(1800)).toBe("18");
    expect(bpsToPercent(525)).toBe("5.25");
  });
});

describe("dates and text", () => {
  it("builds local ISO dates with offsets", () => {
    const from = new Date(2026, 10, 18);
    expect(isoDate(0, from)).toBe("2026-11-18");
    expect(isoDate(-29, from)).toBe("2026-10-20");
    expect(isoDate(14, from)).toBe("2026-12-02");
  });
  it("counts days between dates", () => {
    expect(daysBetween("2026-01-01", "2026-01-01")).toBe(0);
    expect(daysBetween("2026-01-01", "2027-02-05")).toBe(400);
  });
  it("handles bad dates and humanizes snake_case", () => {
    expect(formatDate(undefined)).toBe("—");
    expect(formatDate("not a date")).toBe("—");
    expect(humanize("out_for_delivery")).toBe("out for delivery");
  });
  it("cleans phone numbers", () => {
    expect(cleanPhone(" +91 98765-43210 ")).toBe("+919876543210");
    expect(cleanPhone("098765 43210")).toBe("09876543210");
  });
});
