# Crescent Cafe v7: start here

v7.3 = your **v6 design** (simpler customer and admin screens) + **Google sign-in** + the **Android WebView app**.

Folders
- `CRESCENT-CAFE-BACKEND`  the API (FastAPI, PostgreSQL). Its README has **Minimum to go live**.
- `CRESCENT-CAFE-UNIFIED-FRONTEND`  the website for customers, riders and admin (Next.js). Design rules in `DESIGN.md`.
- `CRESCENT-CAFE-ANDROID`  builds **three apps**: customer, admin, rider (`docs/THREE_APPS.md`, `build-all-apks.ps1`).

Files in this folder
- `README-START-HERE.md`  how to start the servers, tunnels, Razorpay and build the APK (written for v6.1; still correct).
- `GOOGLE-SETUP.md`  Google sign-in for the website and the app.
- `STATUS-READ-FIRST.md`  honest status of the Android part.
- `START-SERVERS.ps1` / `STOP-SERVERS.ps1`  Windows helpers.

What was checked in v7
- Website: type check clean, 109 unit tests pass, production build succeeds.
- Backend: test suite passes.
- Android: NOT compiled and NOT run on a phone (no Android SDK here). Build it in Android Studio and expect a few small errors.

Where people sign in: customers on the home page; admin at `/admin/login`; riders at `/rider/login`.
Password reset is by email code only (set `RESEND_API_KEY` and `EMAIL_FROM` on the backend). There is no phone or SMS OTP.

## v7.2 (notifications + chat)
See docs/NOTIFICATIONS.md. Run `alembic upgrade head` (migration 0003). Frontend 1.7.0.

## v7.3 (Razorpay in the app)
See CRESCENT-CAFE-ANDROID/docs/RAZORPAY_APP.md. New backend setting `FRONTEND_URL`. No database migration. `NEXT_PUBLIC_RAZORPAY_KEY_ID` is not used and can stay empty.
