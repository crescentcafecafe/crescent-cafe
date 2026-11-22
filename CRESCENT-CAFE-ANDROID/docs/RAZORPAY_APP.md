# Razorpay inside the Android app (v7.3)

## What was wrong
Razorpay worked in the browser but failed in the WebView app. Three causes, all fixed in v7.3:

1. **Popups were switched off.** Razorpay opens wallet / bank windows with `window.open`. The WebView had `setSupportMultipleWindows(false)`, so the window never opened and checkout hung or reported "payment failed".
2. **Bank pages were thrown out to Chrome.** Card OTP / net-banking pages are on the bank's own domain. `UrlPolicy` sent every unknown https site to the phone browser, which has no login and no way back to the app.
3. **There was no way to pay again.** After a failed or cancelled attempt the order page only had "Check payment". It now has **Pay now**.

## How it works now
| Where | Behaviour |
|---|---|
| Browser | Unchanged: Razorpay popup + JS handler. |
| Android app | **Redirect mode.** Razorpay takes over the page (no popups needed). When the customer finishes, Razorpay POSTs the result to `POST {API}/api/v1/payments/razorpay/callback/{order_id}`. The backend checks the signature, re-fetches the status from Razorpay, then redirects (303) to `{FRONTEND_URL}/orders/{id}?payment=paid|pending|failed|cancelled|error`. |
| Order page | Reads `?payment=`, shows the reason, syncs with Razorpay, then shows the real status. |
| WebView | While the customer is on a Razorpay page, bank pages (https only) stay inside the app. UPI apps (`upi:` / `intent:`) still open the phone's UPI app. Popups are allowed only from the cafe site or a Razorpay page and show in a full-screen dialog. `PaymentFlow` ends when the customer is back on the cafe site or after 20 minutes. |
| Backup | The Razorpay webhook still marks the order paid if the customer closes the app mid-payment. |

## What you must configure
**Backend `.env`**
```
RAZORPAY_KEY_ID=rzp_test_xxxx
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...            # the secret you type when creating the webhook
PUBLIC_BASE_URL=https://your-api.com   # the address the phone can reach
FRONTEND_URL=https://your-website.com  # NEW: where the callback sends the customer back (empty = QR_SITE_URL)
CORS_ORIGINS=https://your-website.com
```
**Database, once:** `UPDATE cafe_settings SET razorpay_enabled = true;`

**Razorpay dashboard (test mode first)**
- Webhook URL: `https://your-api.com/api/v1/webhooks/razorpay`, events `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`.
- Test keys with test mode, live keys with live mode. Never mix them.

**Website `.env.local`**: `NEXT_PUBLIC_API_URL=https://your-api.com` (the phone must reach it). `NEXT_PUBLIC_RAZORPAY_KEY_ID` is **not used**; the key comes from the backend.

**Android `gradle.properties`**: `CC_FRONTEND_URL` and `CC_API_URL` as permanent https addresses. A tunnel address (trycloudflare etc.) that restarted breaks the APK **and** the callback, because Razorpay must be able to reach the API URL from the bank page.

## Test in test mode
- UPI: type `success@razorpay` (pass) or `failure@razorpay` (fail). Real UPI apps do not work in test mode.
- Cards: Razorpay test cards, any future expiry, any CVV, OTP `1234` on the mock bank page.
- Run a pass, a failure, and press Back / Cancel. Each must return to the order page with the right message.

## If it still shows "failed payment"
| You see | Cause |
|---|---|
| "Payment failed: ..." with a reason | Razorpay's own reason (declined card, `failure@razorpay`, wrong OTP). Tap **Pay now** to retry. |
| Page never returns to the app after the bank | `PUBLIC_BASE_URL` / `CC_API_URL` not reachable from the phone (tunnel down, http, or `localhost`). Open `https://your-api.com/health` on the phone. |
| "We could not verify this payment" | Key mismatch: `RAZORPAY_KEY_SECRET` is from a different account or mode than `RAZORPAY_KEY_ID`. |
| "Your bank has not confirmed the payment yet" | Normal for slow banks. Tap **Check payment**; the webhook also fixes it. If it never does, the webhook URL/secret is wrong. |
| "Authentication key was missing" | `RAZORPAY_KEY_ID` is empty on the backend. |
| Payment method missing at checkout | `razorpay_enabled` is false (SQL above) or keys are empty. |

## Not tested here
Android SDK was not available, so the WebView popup code (`CafeWebChromeClient.onCreateWindow`) is uncompiled and untested on a phone. The URL / payment-flow rules (119 checks), the backend callback (5 new tests) and the website helper (3 new tests) are tested.
