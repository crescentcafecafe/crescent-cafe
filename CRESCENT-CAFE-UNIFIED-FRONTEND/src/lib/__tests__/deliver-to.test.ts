import { describe, expect, it } from "vitest";
import { fromSaved, parseDeliverTo, shortLabel } from "@/lib/deliver-to";

describe("deliver-to", () => {
  it("round-trips a valid address", () => {
    const raw = JSON.stringify({ label: "Home", line1: "12 MG Road", postal_code: "560001", latitude: 12.9, longitude: 77.6, source: "gps" });
    expect(parseDeliverTo(raw)).toEqual({ id: undefined, label: "Home", line1: "12 MG Road", line2: undefined, landmark: undefined, city: undefined, postal_code: "560001", latitude: 12.9, longitude: 77.6, source: "gps" });
  });
  it("rejects missing, broken or incomplete values", () => {
    expect(parseDeliverTo(null)).toBeNull();
    expect(parseDeliverTo("not json")).toBeNull();
    expect(parseDeliverTo(JSON.stringify({ line1: "x" }))).toBeNull();
    expect(parseDeliverTo(JSON.stringify({ line1: " ", postal_code: "560001" }))).toBeNull();
  });
  it("builds the short header label", () => {
    expect(shortLabel({ label: "Home", line1: "12 MG Road", postal_code: "560001" })).toBe("Home · 12 MG Road");
    expect(shortLabel({ label: "Delivery address", line1: "12 MG Road", postal_code: "560001" })).toBe("12 MG Road");
  });
  it("converts a saved address", () => {
    const d = fromSaved({ id: "a1", label: "work", line1: "5 Park St", postal_code: "560002", is_default: true, latitude: null, longitude: null });
    expect(d.label).toBe("Work"); expect(d.source).toBe("manual"); expect(d.latitude).toBeUndefined();
  });
});
