import { percentToBps, rupeesToPaise } from "@/lib/format";

export type FieldType = "text" | "textarea" | "number" | "money" | "percent" | "tel" | "email" | "password" | "select" | "date";

export type FieldSpec = {
  name: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  defaultValue?: string;
  placeholder?: string;
  help?: string;
  options?: Array<{ value: string; label: string }>;
  min?: number;
  max?: number;
  maxLength?: number;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Returns { fieldName: message } for every invalid field; an empty object means valid. */
export function validateFields(fields: FieldSpec[], values: Record<string, string>): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const raw = (values[f.name] ?? "").trim();
    if (!raw) { if (f.required) errors[f.name] = "This field is required."; continue; }
    if (f.maxLength && raw.length > f.maxLength) { errors[f.name] = `Use at most ${f.maxLength} characters.`; continue; }
    switch (f.type) {
      case "number": {
        const n = Number(raw);
        if (!Number.isFinite(n)) errors[f.name] = "Enter a number.";
        else if (f.min !== undefined && n < f.min) errors[f.name] = `Must be at least ${f.min}.`;
        else if (f.max !== undefined && n > f.max) errors[f.name] = `Must be at most ${f.max}.`;
        break;
      }
      case "money":
        if (rupeesToPaise(raw) === null) errors[f.name] = "Enter an amount in rupees, up to 2 decimals (e.g. 149 or 149.50).";
        break;
      case "percent":
        if (percentToBps(raw, f.max ?? 100) === null) errors[f.name] = `Enter a percentage between 0 and ${f.max ?? 100}.`;
        break;
      case "email":
        if (!EMAIL.test(raw)) errors[f.name] = "Enter a valid email address.";
        break;
      case "tel": {
        const digits = raw.replace(/\D/g, "");
        if (digits.length < 10 || digits.length > 15) errors[f.name] = "Enter a valid mobile number.";
        break;
      }
      case "select":
        if (f.options && !f.options.some((o) => o.value === raw)) errors[f.name] = "Choose one of the options.";
        break;
      default:
    }
  }
  return errors;
}

/** Same rule the "tel" field uses: 10 to 15 digits once spaces, dashes and a leading + are ignored. */
export function isValidPhone(input: string): boolean {
  const digits = input.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15;
}

/** Number of seconds still left on a cooldown that ends at `readyAt` (epoch ms). Never negative. */
export function secondsLeft(readyAt: number, now: number = Date.now()): number {
  return Math.max(0, Math.ceil((readyAt - now) / 1000));
}
