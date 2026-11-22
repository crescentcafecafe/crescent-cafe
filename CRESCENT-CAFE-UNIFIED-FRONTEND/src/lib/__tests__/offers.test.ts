import { describe, expect, it } from "vitest";
import { conditionsLine, discountLabel, emptyDraft, offerPreview, validateOffer } from "@/lib/offers";

const ok = { ...emptyDraft(), name: "Weekend", value: "20" };

describe("validateOffer", () => {
  it("accepts a simple percent offer", () => { expect(validateOffer(ok, { isNew: true })).toEqual({}); });
  it("only checks the field for the chosen type", () => {
    expect(validateOffer({ ...ok, type: "fixed", value: "" }, { isNew: true }).value).toMatch(/rupee/);
    expect(validateOffer({ ...ok, type: "percent", value: "150" }, { isNew: true }).value).toMatch(/percentage/);
    expect(validateOffer({ ...ok, type: "fixed", value: "50" }, { isNew: true })).toEqual({});
  });
  it("reports every problem at once", () => {
    const e = validateOffer({ ...emptyDraft(), name: "", value: "", code: "a b", total: "0", per: "x" }, { isNew: true });
    expect(Object.keys(e).sort()).toEqual(["code", "name", "per", "total", "value"]);
  });
  it("does not check the code when editing", () => { expect(validateOffer({ ...ok, code: "a b" }, { isNew: false })).toEqual({}); });
});
describe("wording", () => {
  it("previews what customers get", () => {
    const p = offerPreview({ ...ok, min: "299", code: "cres20", cap: "100" });
    expect(p).toContain("20% off"); expect(p).toContain("299"); expect(p).toContain("100"); expect(p).toContain("CRES20");
    expect(offerPreview(ok)).toContain("automatically");
    expect(offerPreview(emptyDraft())).toMatch(/Enter the discount/);
  });
  it("labels an offer card", () => {
    expect(discountLabel({ discount_type: "percent", value: 2000 })).toBe("20% off");
    expect(discountLabel({ discount_type: "fixed", value: 5000 })).toContain("50");
    expect(conditionsLine({ discount_type: "percent", min_order_paise: 29900, max_discount_paise: 10000 })).toContain("299");
    expect(conditionsLine({ discount_type: "fixed" })).toBe("Any order");
  });
});
