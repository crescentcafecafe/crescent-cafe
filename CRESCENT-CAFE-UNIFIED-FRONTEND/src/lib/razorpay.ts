/**
 * Razorpay checkout helpers.
 *
 * Browser: the normal Razorpay popup (modal) with a JS handler.
 * Android app (WebView): REDIRECT mode. Popups and iframes are unreliable inside a WebView (bank OTP pages, wallet windows), so Razorpay
 * takes over the whole page and, when the customer is done, POSTs the result to our backend callback. The backend verifies it and sends
 * the customer back to /orders/<id>?payment=paid|failed|cancelled|pending.
 */
import { api, apiBaseUrl, messageOf } from "@/lib/api";
import { isAndroidApp } from "@/lib/native";

export type RazorpayPayload = Record<string, unknown>;
type RazorpayCtor = new (options: Record<string, unknown>) => { open: () => void };
declare global { interface Window { Razorpay?: RazorpayCtor } }

const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

export function loadRazorpayScript(): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (window.Razorpay) { resolve(); return; }
    const existing = document.querySelector(`script[src="${SCRIPT}"]`);
    if (existing) { existing.addEventListener("load", () => resolve()); existing.addEventListener("error", () => reject(new Error("Payment could not be opened."))); setTimeout(() => (window.Razorpay ? resolve() : undefined), 0); return; }
    const script = document.createElement("script");
    script.src = SCRIPT; script.async = true; script.onload = () => resolve();
    script.onerror = () => reject(new Error("Payment could not be opened. Check your connection and try again."));
    document.body.appendChild(script);
  });
}

/** Where Razorpay sends the customer's result in redirect mode. Must be a public https address in production. */
export function razorpayCallbackUrl(orderId: string): string { return `${apiBaseUrl()}/api/v1/payments/razorpay/callback/${orderId}`; }

/** Where the customer lands if they cancel inside Razorpay's page. */
export function razorpayCancelUrl(orderId: string, origin: string = typeof window === "undefined" ? "" : window.location.origin): string { return `${origin}/orders/${orderId}?payment=cancelled`; }

/** Pure: the options object given to `new Razorpay(...)`. Exported so it can be unit-tested. */
export function buildCheckoutOptions(payload: RazorpayPayload, orderId: string, opts: { inApp: boolean; origin: string; apiBase: string; onDone?: (r: Record<string, string>) => void; onDismiss?: () => void }): Record<string, unknown> {
  if (opts.inApp) {
    return { ...payload, key: payload.key ?? payload.key_id, redirect: true, callback_url: `${opts.apiBase}/api/v1/payments/razorpay/callback/${orderId}`, cancel_url: razorpayCancelUrl(orderId, opts.origin) };
  }
  return { ...payload, key: payload.key ?? payload.key_id, handler: opts.onDone, modal: { ondismiss: opts.onDismiss } };
}

/** Opens Razorpay for an order that is waiting for payment. In the app this navigates away (redirect mode); in a browser it opens the popup. */
export async function payWithRazorpay(orderId: string, opts: { guestToken?: string; payload?: RazorpayPayload } = {}): Promise<void> {
  const { guestToken } = opts;
  let payload = opts.payload;
  if (!payload) {
    const init = await api<{ client_payload: RazorpayPayload }>(`/payments/orders/${orderId}/initiate`, { method: "POST", body: JSON.stringify({ gateway: "razorpay" }), guestToken });
    payload = init.client_payload || {};
  }
  await loadRazorpayScript();
  if (!window.Razorpay) throw new Error("Online payment is not available here. Your order is saved. Open it from My Orders to pay.");
  const goToOrder = (query = "") => { window.location.href = `/orders/${orderId}${query}`; };
  const options = buildCheckoutOptions(payload, orderId, {
    inApp: isAndroidApp(), origin: window.location.origin, apiBase: apiBaseUrl(),
    onDone: async (response) => {
      try {
        const verified = await api<{ order_payment_status: string }>(`/payments/orders/${orderId}/verify/razorpay`, { method: "POST", body: JSON.stringify({ razorpay_order_id: response.razorpay_order_id, razorpay_payment_id: response.razorpay_payment_id, razorpay_signature: response.razorpay_signature }), guestToken });
        if (verified.order_payment_status !== "paid") await api(`/payments/orders/${orderId}/sync`, { method: "POST", guestToken });
        goToOrder("?payment=paid");
      } catch (e) { try { sessionStorage.setItem("cc_payment_error", messageOf(e)); } catch { /* private mode */ } goToOrder(); }
    },
    onDismiss: () => goToOrder("?payment=cancelled"),
  });
  new window.Razorpay(options).open();
}
