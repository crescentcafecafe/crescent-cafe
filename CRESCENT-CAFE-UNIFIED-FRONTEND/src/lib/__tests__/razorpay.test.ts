import { describe, expect, it } from "vitest";
import { buildCheckoutOptions, razorpayCancelUrl } from "@/lib/razorpay";

const payload = { key_id: "rzp_test_x", order_id: "order_1", amount: 5000, currency: "INR", name: "Crescent Cafe" };
const base = { origin: "https://cafe.example.com", apiBase: "https://api.example.com" };

describe("buildCheckoutOptions", () => {
  it("uses redirect mode with a backend callback inside the Android app", () => {
    const o = buildCheckoutOptions(payload, "o-123", { ...base, inApp: true });
    expect(o.redirect).toBe(true);
    expect(o.callback_url).toBe("https://api.example.com/api/v1/payments/razorpay/callback/o-123");
    expect(o.cancel_url).toBe("https://cafe.example.com/orders/o-123?payment=cancelled");
    expect(o.handler).toBeUndefined();            // redirect mode must not depend on a JS handler
    expect(o.order_id).toBe("order_1");           // the gateway payload is kept
  });
  it("keeps the normal popup (handler + modal) in a browser", () => {
    const onDone = () => undefined; const onDismiss = () => undefined;
    const o = buildCheckoutOptions(payload, "o-123", { ...base, inApp: false, onDone, onDismiss });
    expect(o.redirect).toBeUndefined();
    expect(o.callback_url).toBeUndefined();
    expect(o.handler).toBe(onDone);
    expect((o.modal as { ondismiss: unknown }).ondismiss).toBe(onDismiss);
  });
  it("builds the cancel URL on the website origin", () => { expect(razorpayCancelUrl("x", "https://a.b")).toBe("https://a.b/orders/x?payment=cancelled"); });
});
