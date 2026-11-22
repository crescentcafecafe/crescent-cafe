# Table QR, kiosk and admin guide (v1.3)

## 1. Set up table QR ordering (once)
1. Backend `.env`: set `QR_SITE_URL` to the public address of this web app (for example `https://order.yourcafe.com`). Printed QR codes encode `{QR_SITE_URL}/t/{token}`.
2. Admin -> **Tables & QR** -> **+ Add table** for each table (optional PIN).
3. **Generate QR** per table, or **Create & print all QR codes** for every table. Download the PNG or print the stickers.
4. A QR is shown **only once**; the server stores just a fingerprint. Lost or damaged sticker: press **New QR** on that table (the old one stops working immediately).
5. Guests scan with the normal phone camera, land on `/t/{token}`, and are taken to the menu with Dine in pre-selected.

## 2. The kiosk (`/kiosk`)
Open `https://your-site/kiosk` on a tablet kept in the cafe (Admin -> Tables & QR -> *Open kiosk screen*).
- The camera starts by itself and keeps scanning. Allow camera access once.
- After a table QR is read, the guest sees the **live menu**; sold-out items are disabled and the menu refreshes every 20 seconds.
- The guest enters a name and mobile number and places the order. It appears in **Admin -> Orders** with the new-order alarm; payment is cash at the counter (confirm it in Payments -> Counter payments).
- After the order, or 5 minutes without touching the screen, the kiosk resets for the next guest.
- Tip: use a browser profile that is **not signed in** as admin or customer, and put the tablet in kiosk / guided-access mode.

### What "offline" can and cannot mean
The web app talks to your cloud backend, so **an order cannot be sent without internet**. The kiosk copes with a weak connection: it keeps showing the last menu it downloaded, warns that availability may be out of date, and blocks "Place order" until the connection returns (nothing is lost; the guest keeps the cart). If the client needs ordering to work with the internet fully down, the backend must run on a computer inside the cafe (same code, local database) and the kiosk should point at it. That is a deployment decision, not a code change.

## 3. New-order alarm
Admin screens show a banner and ring while any order waits for accept / reject. Browsers only allow sound after a click, so press **Turn on alarm sound** once per session (any click on the page also unlocks it). **Silence** stops the sound for the orders already waiting; a newer order rings again. Keep one admin tab open on the cafe computer.

## 4. Other admin additions
Walk-in orders and order detail (Orders), refunds and provider sync (Payments), rider password reset and deliveries (Riders), coupon codes and usage (Offers), sizes and extras editing (Menu), audit log / jobs / webhooks (System & audit), starting and closing chats (Chat inbox), signed-in devices (Cafe settings, customer Profile).

## 5. Verified vs not verified
Verified in this build: backend test suite (all passing, SQLite), frontend type-check, lint (0 errors), 40 unit tests, production build (39 pages), the backend sticker URL parsed by the real frontend code and accepted by `/qr/resolve`, and a browser run of every new screen against a mocked API with no runtime errors.
**Not verified (needs your environment):** a live PostgreSQL deployment, real Razorpay / Cashfree sandbox payments and webhooks, a physical camera scanning a printed sticker, sound on the cafe's actual device, and printing on your printer.
