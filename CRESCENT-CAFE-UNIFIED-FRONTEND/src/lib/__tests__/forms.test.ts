import { describe, expect, it } from "vitest";
import { maskEmail, checkoutStepOf, emailProblem, formatCountdown, nameProblem, passwordIsStrong, passwordProblem, passwordRules, phoneProblem, validateCheckout } from "@/lib/forms";

const base = { orderType: "delivery" as const, name: "Asha", phone: "98765 43210", email: "", line1: "12 MG Road", postal: "560001", hasTableSession: false, signedIn: true, guestCheckoutAllowed: true, paymentChosen: true, paymentAvailable: true, cartEmpty: false };

describe("password rules", () => {
  it("matches the server policy", () => {
    expect(passwordIsStrong("Abcdefgh12")).toBe(true);
    expect(passwordIsStrong("abcdefgh12")).toBe(false);
    expect(passwordIsStrong("Abcdefghij")).toBe(false);
    expect(passwordIsStrong("Abc1")).toBe(false);
    expect(passwordRules("Abc").map((r) => r.ok)).toEqual([false, true, false]);
  });
  it("explains the first unmet rule", () => {
    expect(passwordProblem("")).toBe("Choose a password.");
    expect(passwordProblem("short1A")).toMatch(/10 characters/);
    expect(passwordProblem("alllowercase1")).toMatch(/upper and lower/);
    expect(passwordProblem("NoDigitsHereAtAll")).toMatch(/number/);
    expect(passwordProblem("GoodPassw0rd")).toBe("");
  });
});

describe("simple field rules", () => {
  it("validates name, email and phone", () => {
    expect(nameProblem("A")).not.toBe(""); expect(nameProblem("Asha")).toBe("");
    expect(emailProblem("")).not.toBe(""); expect(emailProblem("", false)).toBe(""); expect(emailProblem("a@b")).not.toBe(""); expect(emailProblem("a@b.co")).toBe("");
    expect(phoneProblem("")).not.toBe(""); expect(phoneProblem("12345")).not.toBe(""); expect(phoneProblem("+91 98765 43210")).toBe("");
  });
  it("formats countdowns", () => {
    expect(formatCountdown(75)).toBe("1:15"); expect(formatCountdown(5)).toBe("0:05"); expect(formatCountdown(-3)).toBe("0:00");
  });
});

describe("validateCheckout", () => {
  it("accepts a complete delivery order", () => { expect(validateCheckout(base)).toEqual({}); });
  it("reports every missing field at once, not one at a time", () => {
    const e = validateCheckout({ ...base, name: "", phone: "", line1: "", postal: "" });
    expect(Object.keys(e).sort()).toEqual(["line1", "name", "phone", "postal"]);
  });
  it("does not ask pickup customers for an address", () => { expect(validateCheckout({ ...base, orderType: "pickup", line1: "", postal: "" })).toEqual({}); });
  it("needs a table QR for dine-in", () => { expect(validateCheckout({ ...base, orderType: "dine_in" }).table).toBeTruthy(); });
  it("asks guests to sign in when the cafe requires it", () => { expect(validateCheckout({ ...base, signedIn: false, guestCheckoutAllowed: false }).signin).toBeTruthy(); });
  it("explains a missing payment choice", () => {
    expect(validateCheckout({ ...base, paymentChosen: false }).payment).toMatch(/Choose/);
    expect(validateCheckout({ ...base, paymentAvailable: false }).payment).toMatch(/No payment/);
  });
  it("places fields on the right step", () => { expect(checkoutStepOf("phone")).toBe(0); expect(checkoutStepOf("payment")).toBe(1); });
});

describe("maskEmail", () => {
  it("hides most of the name but keeps the domain", () => {
    expect(maskEmail("asha@gmail.com")).toBe("a***@gmail.com");
    expect(maskEmail("  a@b.co ")).toBe("a***@b.co");
  });
  it("leaves things that are not emails alone", () => { expect(maskEmail("nope")).toBe("nope"); expect(maskEmail("@x.com")).toBe("@x.com"); });
});
