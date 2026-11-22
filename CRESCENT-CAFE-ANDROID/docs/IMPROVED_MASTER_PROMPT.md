# Review of the original prompt, and the corrected full prompt

## Problems found in the original prompt (checked against your ZIP)
1. It assumed login uses cookies. It does not: the website uses **Bearer JWTs kept in sessionStorage** (`src/lib/session.ts`). sessionStorage is wiped when Android kills the app, so staff would be logged out. The prompt never mentioned this; it needs a frontend patch.
2. It asked to "evaluate a pending-order reconciliation endpoint" and an "alarm" event. Both already exist: `GET /api/v1/admin/orders/pending`, `POST /api/v1/admin/orders/{id}/alarm/ack`, events `order.new`, `order.reminder`, `order.alarm_stop`.
3. It assumed chat/status pushes use channels `messages`/`order_updates`. The backend sent everything except 3 event types on `general`. Needs a small backend change (done).
4. It asked for notification Accept/Reject buttons. Not possible safely in the background (no token); removed.
5. It asked an AI to build, install, and test on Android 8 to 16 in one chat. A chat sandbox cannot do that. Split into "write + unit-verify" vs "you verify on devices".
6. It asked for `.mp3` sounds; any format works (the project uses generated `.wav`).
7. It did not mention: Google Sign-In is blocked in WebViews, DownloadManager cannot send bearer tokens, Android 14/15 foreground-service type rules and timeouts, Do Not Disturb behaviour.
8. It forbade guessing URLs but gave no mechanism. Now the build fails while URLs are blank.

## Corrected full prompt (paste into Claude Code / Cursor together with the ZIP)
```
ROLE: Senior Android (Kotlin) + FastAPI + Next.js engineer. Work inside the ZIP I attach. Do not rewrite the website or backend.
GOAL: ONE Android APK (package com.crescentcafe.app, minSdk 26, target/compile 36, Kotlin, Gradle KTS, XML + WebView) that wraps the existing
Next.js site for customer, admin and rider, plus native Firebase push and an admin new-order alarm.

URLS (mandatory, never invent): FRONTEND_URL=<paste>  API_URL=<paste>. Read from gradle.properties into BuildConfig; fail the build if blank or not https.

FACTS YOU MUST RESPECT (verified in the code):
- Auth = Bearer JWT; web stores cc_access_token / cc_refresh_token / cc_role in sessionStorage (src/lib/session.ts). In the app the session must be in
  localStorage (detect UA "CrescentCafeApp/"). Native must NOT refresh tokens (rotation would sign the web out); it only reads the current access token via evaluateJavascript.
- Device API (existing): POST /api/v1/notifications/devices, PUT .../devices/{install_id}/token, DELETE .../devices/{install_id}, GET .../devices, GET .../events?after_id=
- Events: order.new, order.reminder, order.alarm_stop (data-only, high priority, all FCM values are strings), order.status_changed, order.created, payment.*, refund.*,
  assignment.*, delivery.*, chat.message, promotion. Admin pending list: GET /api/v1/admin/orders/pending. Alarm ack: POST /api/v1/admin/orders/{id}/alarm/ack.
- Channels: new_orders and general must equal backend env; also order_updates, messages, delivery_updates, promotions.

PHASES (finish, verify, report before the next one):
1 Foundation: project, splash, WebView, https-only, host allow-list, no file access, no JS bridge, offline screen, back, progress, rotation, debug-only inspection.
2 Compatibility: login/logout/refresh, camera+QR, geolocation (first-party origin only), uploads (MIME+size), downloads (bearer-protected invoices need native fetch),
  Razorpay/Cashfree/UPI hand-off, tel/mail/WhatsApp/maps. Google Sign-In: WebView is blocked by Google -> implement native Credential Manager -> POST /auth/customer/google.
3 FCM: channels+sounds, onMessageReceived/onNewToken, dedupe by event_id, device registration bound to the bearer token's account, unregister on logout, account switch.
4 Admin alarm: per-order registry keyed by order_id (accept A must not stop B), persisted, reconcile from /admin/orders/pending on resume/reconnect, call alarm/ack,
  bounded repeating sound (shortService foreground service, <3 min; rely on backend reminders), Silence action, follows phone volume/DND (never claim to bypass).
5 Customer/rider notifications: role-gated, deep links built natively from a route table (never URLs from payloads), correct channel, no duplicates.
6 Chat: group per conversation, lock-screen privacy, suppress when chat is open, native history optional, wire /notifications/events catch-up.
7 Hardening/release: secure logout, no secrets in APK, R8, signing config, AAB, device matrix, JUnit + instrumentation tests, docs.

RULES: no invented endpoints/events; smallest backend/frontend change with tests + migration if DB changes; no unlimited loops; no delivery guarantees under Force Stop.
VERIFY WITH REAL RUNS (build, unit tests) and clearly separate "verified" from "needs a physical device". If you cannot build, say so and list exact next steps.
DELIVER: source, STATUS.md (done/pending), SETUP.md, NOTIFICATION_MAP.md, TEST_REPORT.md, and a ZIP.
```
