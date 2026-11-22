# Changelog

## 1.7.1 - Razorpay in the Android app
- `lib/razorpay.ts`: redirect mode (callback_url + cancel_url) inside the app, popup in browsers. Order page reads `?payment=...`, shows the reason, syncs, and has a **Pay now** button. Guest token is also kept in localStorage in the app. 3 new tests.

## 1.6.1 - v6 design merged with Google sign-in and the Android WebView app
- Base is the v6 design (sticky chips, skeletons, simpler admin). Added on top: native Google sign-in for the Android app (`lib/native.ts`, login button, 6 tests), the Android-only localStorage session (`lib/session.ts`), and `allowedDevOrigins` for Cloudflare tunnels.
- Backend: Android notification channel mapping (`push.py`, 4 channel settings, `tests/test_android_channels.py`), `tzdata`, SQLAlchemy < 2.1. Everything else matches v6.
- New `CRESCENT-CAFE-ANDROID` project (WebView shell, FCM, admin alarm, native Google). See its `docs/` and `STATUS.md`.
- WebView fixes found while merging: see `docs/WEBVIEW_COMPATIBILITY.md`.

## 1.6.0 - design phase, simpler admin, cleanup (frontend only)
Design rules came from the supplied design repos and are written down in `DESIGN.md`.

**Customer**
- Sticky category chips on Home and Menu. The menu is grouped by category and a chip scrolls to its section; all categories are reachable.
- "Deliver to" header with the chosen address and an "about 35-45 min" estimate (`lib/eta.ts`). Checkout starts from the chosen address.
- Skeleton loading for the menu, orders, order page and profile (shown only after 200 ms, no layout jump).
- Images: logo 230 KB to 8 KB, hero 76 KB to 35 KB, banner 23 KB to 8 KB (WebP). Items without a photo now show a lettered tile instead of a guessed photo of another dish.
- Forms show a "There is a problem" summary with links when two or more fields need attention.
- Password reset: masked email, "Open my email app", wrong-code message keeps the typed password.
- Taste fixes: flat page ground, no pulsing dot, sentence case, nothing under 13 px, darker muted text for contrast, hover lift and photo zoom only on devices with a pointer.

**Admin**
- Menu: one card per item with a Sold out switch, one editor sheet for details, photo, sizes and extras, categories can be reordered. Photos are resized in the browser before upload.
- Offers: cards, a short form that shows only the matching discount field, live preview sentence.
- Settings: grouped, friendly labels, sticky "unsaved changes" bar, payments shown as On / Off / Not set up, devices moved to My account.
- Reports: period chips, four headline numbers with trend, details folded away, tap a bar to read it, one Download button.
- Payments: Needs attention first, filters, one main action per card, risky actions under More, real order numbers on refunds, reasons shown when an action is not available.
- Dashboard: Needs attention list and three numbers.

**Cleanup**
- Removed empty folders, about 45 unused CSS rules and 11 duplicate rules; added `START_HERE.md` and a "Minimum to go live" table in the backend README.
- Firebase and the QR scanner were already loaded only when used (checked).

**Tests added:** eta, deliver-to, image-resize, offers, report-range, payment-actions, settings meta, maskEmail.

## 1.5.0 - remove complexity first (frontend only, no backend change)
**Why:** customers found the mobile app complex: one 15-field checkout, required-field errors that never showed, developer text on screens, raw status names, a hidden delivery OTP, and an admin bottom bar with 15 tabs on a phone.

**Customer**
- Checkout is 3 steps (Details, Payment, Review) inside a real form. Every missing field shows its own message next to the field, the first one is scrolled to and focused, and a sticky bar always shows the total and the next button. Name and phone are summarised for signed-in customers. Coupon "Apply" now says whether it worked.
- Sign up / sign in: inline errors, show/hide password, and the password rules shown live while typing. Developer notices removed.
- Forgot password: 2 screens instead of 3 (email, then code + new password). Countdown for resend and code expiry, "check spam" hint, a clear message when the code has expired.
- Order page: one big status line plus a short tracker (5 steps for delivery, 4 for pickup and dine-in) from the new `lib/order-status.ts`. Fixes the cash-order off-by-one, rider steps shown on pickup orders, and 5 statuses (cancelled, rejected, payment pending, refund pending, refunded) that highlighted nothing.
- Delivery code is a card on the page (not `alert()`), kept for its validity time, with an explanation that a new code replaces the old one.
- Home and Menu: sticky cart bar on both, ADD button that becomes a - 1 + stepper, all categories reachable (only the first 5 were), fake filter button removed.
- Header and navigation: Admin and Rider links removed from the customer menu (staff use /admin/login and /rider/login), bell replaced by a Help icon, Scan tab shown as "Dine in" only when the cafe offers dine-in.
- Profile: phone save explains what is wrong; addresses, notifications and device sessions are folded away.

**Rider**
- Duty card instead of four stat boxes. Each delivery shows one "next step" line and one big action button, big Navigate / Call buttons, and a large code box.

**Admin**
- Mobile bottom bar shows 4 main sections plus a "More" sheet with every section. Tables turn into one card per row on phones. Orders needing a decision are listed first.

**Tests:** new `order-status.test.ts` and `forms.test.ts`.

## 1.4.0 - exact "Use my current location" (Swiggy / Zomato / Zepto style), frontend + backend
**Why:** the app never asked the customer for their location. Checkout and the address book sent typed text only, so every address was saved with no coordinates (`location_source = manual`). That made the rider's "Open navigation" a text search, and the "rider is nearby" alert could never fire (it needs the customer's pin).

**Added (customer)**
- **Use my current location** button at checkout and in the address book. The browser asks permission, the app keeps listening with high accuracy and takes the *best* GPS fix (stops at 25 m or better, or after 15 s), refuses fixes worse than 500 m, shows the accuracy (e.g. "Exact location, 8 m"), fills the address from it, and shows an OpenStreetMap preview with the pin to confirm. Clear help text when permission is blocked.
- **Search your address** fallback for desktops / poor GPS (saved as a "pin").
- Coordinates, accuracy and `location_source` (`gps` / `pin` / `manual`) now travel with the quote, the order and the saved address. Saved addresses show whether they have an exact pin.
- Address book now uses a proper editor (with the location picker) instead of the plain form dialog.

**Added (rider / admin)**
- Rider "Navigate to exact pin" opens turn-by-turn directions to the customer's coordinates (falls back to the typed address, with a "no map pin, confirm by phone" warning).
- Admin order detail shows the exact pin link and its accuracy; the customer's order page opens their pinned location.
- Rider live sharing now starts from the best fix (not a cached one) and never reuses an old position.

**Backend**
- New `GET /api/v1/geo/reverse` (GPS point -> street address) and `GET /api/v1/geo/search` (address search). Any Nominatim-compatible geocoder (`GEOCODER_*` settings, default OpenStreetMap), cached and rate-limited. A geocoder outage never blocks an order: the pin still works.
- Delivery addresses validate that latitude and longitude come together, reject (0, 0), and keep `accuracy_m` and `location_source`; a "gps" label without coordinates is stored as "manual".
- `ARRIVAL_NOTIFY_DISTANCE_M` default raised from **10 m to 100 m** (phone GPS is routinely 5-30 m off, so 10 m almost never triggered "rider is nearby").
- Tests: `tests/test_geo.py` (backend), `src/lib/__tests__/geo.test.ts` (frontend).

**Deploy notes**
- Location only works on **https** (or localhost). Render and Vercel are https already.
- Set `GEOCODER_USER_AGENT` to your contact email (OpenStreetMap's usage policy requires it). For heavy traffic, point `GEOCODER_URL` / `GEOCODER_API_KEY` at LocationIQ or a self-hosted Nominatim.
- No database migration needed.

## 1.3.0 - closes every gap found in the frontend/backend parity check (backend v2 unchanged)
**Fixed**
- **Table QR links now work.** The backend prints `{QR_SITE_URL}/t/{token}`; the frontend had no `/t/...` page and the in-app scanner sent the whole URL as the token (backend answered `qr_invalid`). Added the `/t/[token]` landing page (opens the table session, asks for the PIN if needed, goes to the menu) and a shared `extractQrToken` used by every scanner. Verified end to end against the real backend.
- Checkout now defaults to **Dine in** once a table session exists.
- Admin could not mark dine-in / pickup / walk-in orders served: added **Served / collected** (ready -> completed).

**Added (admin)**
- **Tables & QR** (`/admin/tables`): add/edit/archive tables, PINs, create or replace a QR (shown once; download PNG or print sticker), revoke, create & print all stickers, open table sessions (view orders, move party, close).
- **New-order alarm**: banner + repeating sound + flashing tab title while orders wait for a decision, Silence button, and `alarm/ack` sent to the server. A 20 s poll backs up the live connection.
- **Walk-in orders** from the orders screen (sizes, extras, table, coupon, notes) and an **order detail** dialog (items, totals, payments, rider, full history, cancel with reason, resend delivery OTP).
- **Payments**: refunds list with retry and confirm-cash-returned, "Check with provider" (sync), reverse a mistaken cash confirmation.
- **Riders**: reset password; deliveries list (active / finished) with cancel assignment.
- **Offers**: edit rules and limits, add / enable / disable coupon codes, see redemptions.
- **Menu**: edit, pause, archive and restore existing sizes and extras.
- **System & audit** (`/admin/system`): audit log with filters, background jobs (retry failed), payment webhook events.
- **Chat**: admin can start a conversation with a rider or customer, close a conversation, and sees participant names and unread counts.
- **Signed-in devices** panel (customer profile and admin settings): sign out one device or everywhere.

**Added (cafe)**
- **`/kiosk`**: counter / table scanner. The camera scans table QR codes automatically, shows the live menu (sold-out items disabled, refreshed every 20 s), sends the order to the admin dashboard (pay at the counter) and resets for the next guest. See `docs/KIOSK_AND_ADMIN_GUIDE.md` for what "offline" can and cannot mean.

**Tooling**
- New dependency `qrcode` (QR images are generated in the browser). Version bumped to 1.3.0.
- New unit tests for QR parsing and the alarm rules (40 tests total).

## 1.2.0 - matches backend v2
- Forgot password: `/forgot-password` (e-mail, OTP, new password) with resend cooldown taken from the server; link on customer sign-in.
- Registration: mobile number is now required and validated (backend v2 rejects registration without it).
- Saved addresses: address book on the profile page (add, edit, default, delete, max 10); checkout pre-fills the default address, lets the customer pick another, and can save a new one after the order is placed.
- Rider payment at the door: cash entry with change due, UPI QR with server-side polling, amount due and paid state; `payment_not_collected` is shown as returned by the server.
- Admin customers: real directory (search, paging, customer detail with recent orders, activate/deactivate).
- Admin Rider cash page: cash held per rider, daily collected, append-only ledger, record handover.
- Order page: "Your rider is nearby" banner from the `delivery.rider_nearby` event.
- Money in cash flows shows paise (`moneyExact`) so change is never rounded.
- Fixed a type error in the offers card that failed `tsc`/`next build`; `react-hooks/set-state-in-effect` is now a warning so `npm run lint` passes.
- New tests for phone validation, cooldown helper and exact money formatting.

## 1.1.0 - quality pass
- Split the 290-line `PortalExperience` into per-page typed components under `src/features` with a shared `PortalShell`.
- Added `useApi` / `useAction` data layer, typed API models, and removed `any` and `Record<string, any>` from portal code.
- Replaced every `window.prompt`/`confirm` with accessible validated dialogs (`useDialogs`).
- Reports: date range picker, quick ranges, totals, chart, tables and CSV export types (was a raw JSON dump with prompt-based dates).
- Settings: real form fields (toggles, rupee and percent inputs) that send only changed fields (was a JSON textarea).
- Orders: stage filters and search; assign-rider and reject through dialogs.
- API client: single-flight token refresh (fixes parallel-401 logout), request timeouts, readable network errors, shared download helper.
- Tokens centralised in `lib/session.ts`; cached API data cleared on sign-in/out.
- Security headers and a report-only CSP; removed wildcard image host allow-list.
- `next/image` for bundled assets, accessible `Modal` for the product sheet, skip link, focus styles, aria labels, reduced-motion support.
- Added error and not-found pages, Vitest unit tests, CI workflow, architecture docs.
