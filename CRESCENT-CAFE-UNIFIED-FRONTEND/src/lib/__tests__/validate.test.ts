import { describe, expect, it } from "vitest";
import { validateFields, type FieldSpec } from "@/lib/validate";

const fields: FieldSpec[] = [
  { name: "name", label: "Name", required: true, maxLength: 5 },
  { name: "price", label: "Price", type: "money" },
  { name: "rate", label: "Rate", type: "percent" },
  { name: "qty", label: "Qty", type: "number", min: 1, max: 10 },
  { name: "phone", label: "Phone", type: "tel" },
  { name: "mail", label: "Email", type: "email" },
  { name: "kind", label: "Kind", type: "select", options: [{ value: "a", label: "A" }] },
];

describe("validateFields", () => {
  it("passes valid input and treats optional blanks as valid", () => {
    expect(validateFields(fields, { name: "Tea", price: "49.50", rate: "5", qty: "3", phone: "+91 98765 43210", mail: "a@b.co", kind: "a" })).toEqual({});
    expect(validateFields(fields, { name: "Tea" })).toEqual({});
  });
  it("flags required, length, money, percent, range, phone, email and select problems", () => {
    const errors = validateFields(fields, { name: "", price: "1.005", rate: "101", qty: "0", phone: "123", mail: "nope", kind: "z" });
    expect(Object.keys(errors).sort()).toEqual(["kind", "mail", "name", "phone", "price", "qty", "rate"]);
    expect(validateFields(fields, { name: "toolong" }).name).toMatch(/at most 5/);
    expect(validateFields(fields, { name: "ok", qty: "11" }).qty).toMatch(/at most 10/);
  });
  it("trims whitespace before judging required fields", () => {
    expect(validateFields(fields, { name: "   " }).name).toBeDefined();
  });
});

import { isValidPhone, secondsLeft } from "@/lib/validate";
import { moneyExact } from "@/lib/format";

describe("isValidPhone", () => {
  it("accepts 10-15 digits ignoring spaces, dashes and +", () => {
    expect(isValidPhone("98765 43210")).toBe(true);
    expect(isValidPhone("+91-98765-43210")).toBe(true);
  });
  it("rejects short, long or empty numbers", () => {
    expect(isValidPhone("12345")).toBe(false);
    expect(isValidPhone("1".repeat(16))).toBe(false);
    expect(isValidPhone("")).toBe(false);
  });
});

describe("secondsLeft", () => {
  it("counts down and never goes negative", () => {
    expect(secondsLeft(10_000, 4_500)).toBe(6);
    expect(secondsLeft(10_000, 10_000)).toBe(0);
    expect(secondsLeft(10_000, 99_999)).toBe(0);
  });
});

describe("moneyExact", () => {
  it("keeps paise so cash change is never rounded", () => {
    expect(moneyExact(4950)).toContain("49.50");
    expect(moneyExact(0)).toContain("0.00");
  });
});
