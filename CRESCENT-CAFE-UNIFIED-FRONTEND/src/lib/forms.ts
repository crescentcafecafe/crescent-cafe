/**
 * Form rules shared by sign-up, password reset and checkout.
 * Pure functions: each returns a plain-English message or an empty value, so screens can show
 * the message right next to the field instead of one error at the top of the page.
 */
import { isValidPhone } from "@/lib/validate";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type PasswordRule = { id: string; label: string; ok: boolean };

/** Same policy as the server (10+ characters, upper and lower case, a digit). Shown live while the person types. */
export function passwordRules(password: string): PasswordRule[] {
  return [
    { id: "length", label: "At least 10 characters", ok: password.length >= 10 },
    { id: "case", label: "Upper and lower case letters", ok: /[a-z]/.test(password) && /[A-Z]/.test(password) },
    { id: "digit", label: "At least one number", ok: /\d/.test(password) },
  ];
}

export function passwordIsStrong(password: string): boolean {
  return passwordRules(password).every((r) => r.ok);
}

/** First unmet rule as a sentence, or "" when the password is fine. */
export function passwordProblem(password: string): string {
  if (!password) return "Choose a password.";
  if (password.length < 10) return "Use at least 10 characters.";
  if (!(/[a-z]/.test(password) && /[A-Z]/.test(password))) return "Mix upper and lower case letters.";
  if (!/\d/.test(password)) return "Add at least one number.";
  return "";
}

export function nameProblem(value: string): string {
  return value.trim().length < 2 ? "Enter your name." : "";
}

export function emailProblem(value: string, required = true): string {
  const v = value.trim();
  if (!v) return required ? "Enter your email address." : "";
  return EMAIL.test(v) ? "" : "That email address does not look right.";
}

export function phoneProblem(value: string): string {
  const v = value.trim();
  if (!v) return "Enter your mobile number.";
  return isValidPhone(v) ? "" : "Enter a valid mobile number (10 digits).";
}

export type CheckoutField = "signin" | "name" | "phone" | "email" | "line1" | "postal" | "table" | "payment";
export type CheckoutErrors = Partial<Record<CheckoutField, string>>;

export type CheckoutInput = {
  orderType: "delivery" | "pickup" | "dine_in";
  name: string; phone: string; email: string; line1: string; postal: string;
  hasTableSession: boolean;
  /** Signed in as a customer. */
  signedIn: boolean;
  guestCheckoutAllowed: boolean;
  paymentChosen: boolean;
  paymentAvailable: boolean;
  cartEmpty: boolean;
};

/** Checkout screen each field lives on: 0 = details, 1 = payment. */
export function checkoutStepOf(field: CheckoutField): 0 | 1 {
  return field === "payment" ? 1 : 0;
}

/** Every problem on the checkout form at once, keyed by field. An empty object means the order can be placed. */
export function validateCheckout(i: CheckoutInput): CheckoutErrors {
  const e: CheckoutErrors = {};
  if (!i.signedIn && !i.guestCheckoutAllowed) e.signin = "Please sign in to place your order.";
  const name = nameProblem(i.name); if (name) e.name = name;
  const phone = phoneProblem(i.phone); if (phone) e.phone = phone;
  const email = emailProblem(i.email, false); if (email) e.email = email;
  if (i.orderType === "delivery") {
    if (i.line1.trim().length < 3) e.line1 = "Enter your house or flat number and street.";
    if (i.postal.trim().length < 3) e.postal = "Enter your PIN code.";
  }
  if (i.orderType === "dine_in" && !i.hasTableSession) e.table = "Scan the QR code on your table to order for dine-in.";
  if (!i.paymentAvailable) e.payment = "No payment option is available right now. Please try again in a moment.";
  else if (!i.paymentChosen) e.payment = "Choose how you would like to pay.";
  return e;
}

/** 75 -> "1:15". Used for resend and expiry countdowns. */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** "asha@gmail.com" -> "a***@gmail.com". Shows where the code went without printing the whole address. */
export function maskEmail(email: string): string {
  const v = email.trim(); const at = v.lastIndexOf("@");
  if (at < 1) return v;
  return `${v[0]}***${v.slice(at)}`;
}
