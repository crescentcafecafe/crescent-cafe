import { describe, expect, it } from "vitest";
import { buildFields, buildPatch, countChanges, labelFor } from "@/lib/settings-form";
import { CAFE_META, DELIVERY_META } from "@/lib/settings-meta";

const settings = {
  id: "x", branch_id: "y", updated_at: "2026-01-01", name: "Crescent Cafe", delivery_enabled: true, prep_minutes: 20,
  min_order_paise: 15000, free_delivery_above_paise: null, service_charge_bps: 500, opening_hours: { mon: ["09:00", "22:00"] }, notes: null,
};

describe("settings form", () => {
  it("hides ids and timestamps and picks an input kind per value", () => {
    const f = Object.fromEntries(buildFields(settings).map((x) => [x.key, x]));
    expect(f.id).toBeUndefined(); expect(f.updated_at).toBeUndefined();
    expect(f.name.kind).toBe("text"); expect(f.delivery_enabled.kind).toBe("boolean"); expect(f.prep_minutes.kind).toBe("number");
    expect(f.min_order_paise).toMatchObject({ kind: "money", initial: "150" });
    expect(f.free_delivery_above_paise).toMatchObject({ kind: "money", initial: "" });
    expect(f.service_charge_bps).toMatchObject({ kind: "percent", initial: "5" });
    expect(f.opening_hours.kind).toBe("json"); expect(f.notes.kind).toBe("json");
  });
  it("lists plain fields before advanced JSON ones", () => {
    const kinds = buildFields(settings).map((f) => f.kind);
    expect(kinds.lastIndexOf("text")).toBeLessThan(kinds.indexOf("json"));
  });
  it("sends only changed fields, converted to the backend's units", () => {
    const fields = buildFields(settings);
    expect(buildPatch(fields, {}).patch).toEqual({});
    const { patch, errors } = buildPatch(fields, { delivery_enabled: false, min_order_paise: "199.50", service_charge_bps: "7.5", free_delivery_above_paise: "", prep_minutes: "25" });
    expect(errors).toEqual({});
    expect(patch).toEqual({ delivery_enabled: false, min_order_paise: 19950, service_charge_bps: 750, prep_minutes: 25 });
  });
  it("allows clearing an optional amount and setting a previously empty one", () => {
    const fields = buildFields(settings);
    expect(buildPatch(fields, { min_order_paise: "" }).patch).toEqual({ min_order_paise: null });
    expect(buildPatch(fields, { free_delivery_above_paise: "500" }).patch).toEqual({ free_delivery_above_paise: 50000 });
  });
  it("reports invalid numbers, amounts, percentages and JSON instead of sending them", () => {
    const { patch, errors } = buildPatch(buildFields(settings), { prep_minutes: "abc", min_order_paise: "1.234", service_charge_bps: "120", opening_hours: "{bad" });
    expect(patch).toEqual({}); expect(Object.keys(errors).sort()).toEqual(["min_order_paise", "opening_hours", "prep_minutes", "service_charge_bps"]);
  });
  it("accepts edited JSON", () => {
    expect(buildPatch(buildFields(settings), { opening_hours: '{"mon":["10:00","20:00"]}' }).patch).toEqual({ opening_hours: { mon: ["10:00", "20:00"] } });
  });
  it("makes readable labels with units", () => {
    expect(labelFor("min_order_paise")).toBe("Min order (₹)"); expect(labelFor("service_charge_bps")).toBe("Service charge (%)"); expect(labelFor("delivery_enabled")).toBe("Delivery enabled");
  });
  it("uses friendly labels, help and groups when meta is given, and hides payment switches", () => {
    const f = Object.fromEntries(buildFields({ name: "Crescent", razorpay_enabled: true, otp_ttl_minutes: 10, mystery_key: 5 }, CAFE_META).map((x) => [x.key, x]));
    expect(f.name).toMatchObject({ label: "Cafe name", group: "profile" });
    expect(f.otp_ttl_minutes).toMatchObject({ label: "Delivery code valid for (minutes)", group: "advanced" });
    expect(f.razorpay_enabled).toBeUndefined();
    expect(f.mystery_key.group).toBe("advanced"); expect(f.mystery_key.label).toBe("Mystery key");
  });
  it("edits a list as comma-separated text and sends an array", () => {
    const fields = buildFields({ allowed_postal_codes: ["560001", "560002"] }, DELIVERY_META);
    expect(fields[0]).toMatchObject({ kind: "list", initial: "560001, 560002" });
    expect(buildPatch(fields, { allowed_postal_codes: "560001, 560003 ," }).patch).toEqual({ allowed_postal_codes: ["560001", "560003"] });
    expect(buildPatch(fields, { allowed_postal_codes: "" }).patch).toEqual({ allowed_postal_codes: [] });
  });
  it("counts unsaved changes", () => {
    const fields = buildFields(settings);
    expect(countChanges(fields, {})).toBe(0);
    expect(countChanges(fields, { name: "New", delivery_enabled: false, prep_minutes: "20" })).toBe(2);
  });
});
