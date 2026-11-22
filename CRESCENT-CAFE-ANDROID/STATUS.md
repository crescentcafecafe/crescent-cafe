**v7.1: the project now builds three apps (customer, admin, rider) with Gradle product flavors. See docs/THREE_APPS.md. Core checks: 86/86 pass. The Gradle/Android part is still not compiled here.**

# Crescent Cafe Android: STATUS (what is done, what is pending)

Honest summary: **all source code for the app is written, but it has NOT been compiled into an APK and NOT run on a device.**
The sandbox that produced it cannot reach Google Maven / Gradle, so no APK could be built. First step for you: open in Android Studio and build.

## Verified here (real runs)
| Area | Result |
|---|---|
| Pure Kotlin core (URL policy, deep links, pending-order registry, dedupe, payload parser, money) | compiled with kotlinc 2.1.20, **54/54 checks pass** (`tools/run-core-checks.sh`). Includes "accept order A, order B keeps ringing", restart persistence, reconcile |
| Android-framework Kotlin (no androidx deps) | type-checked against android.jar API 34: 0 errors. Files that use androidx/Firebase could not be type-checked offline |
| Backend (FastAPI) | full suite **218 passed, 4 skipped** (incl. 17 new channel-mapping tests) |
| Frontend (Next.js) | **68 tests pass**, `tsc --noEmit` clean |

## Done by phase (source written)
| Phase | State | Notes |
|---|---|---|
| 1 Foundation + WebView | Written, unbuilt | https-only, host allow-list, no file access, no JS bridge, debug-only inspection, offline screen, back nav, progress, state kept on rotation, splash |
| 2 Compatibility | Partly | Camera/QR, geolocation, file upload (MIME + 15 MB limit), UPI/intent handling, tel/mail/WhatsApp/maps written. **Not device-tested** |
| 3 FCM | Written, unbuilt | 6 channels + sound/vibration, onMessageReceived/onNewToken, dedupe by event_id, device registration with the existing endpoints |
| 4 Admin alarm | Written, unbuilt | Per-order registry, persisted, reconcile from `/admin/orders/pending`, bounded repeating sound, Silence action |
| 5 Customer/rider notifications | Written, unbuilt | Role gating, deep links to real routes, channel mapping (backend change) |
| 6 Chat | Partly | Notification grouping per conversation, lock-screen privacy, suppressed when chat page is open. No native history screen |
| 7 Hardening/release | Not done | Signing config scaffolding only. No AAB/signed build, no device matrix, no instrumentation tests |

Approximate progress: source ~70% of the full prompt's scope, **verification ~15%** (logic only). Treat Phases 1-6 as "first draft awaiting a real build".

## v6.1 update
Item 3 below is now implemented in source: native Google sign-in (Credential Manager) -> the page's existing `POST /auth/customer/google`. Not compiled or run yet. See ../GOOGLE-SETUP.md.

## Pending (in priority order)
1. **Build in Android Studio**, fix any compile errors (expect a few: androidx code was not compiled).
2. Put your real URLs in `gradle.properties`, create the Firebase project, add `app/google-services.json` (see docs/SETUP.md).
3. **Google Sign-In inside WebView is likely blocked by Google** (popup / disallowed_useragent). Needs a native flow (Credential Manager -> existing `POST /auth/customer/google`). Email/password login works.
4. Real-device test: Razorpay, Cashfree, UPI app hand-off, camera QR, rider GPS, uploads.
5. Invoice/PDF downloads: DownloadManager cannot send the bearer token; if invoices are API-protected they need a native fetch.
6. Catch-up `GET /notifications/events` is not wired (admin relies on the authoritative pending list instead; customers/riders do not get replayed pushes after being offline).
7. `POST /admin/orders/{id}/alarm/ack` is not called yet (backend supports it).
8. Accept/Reject buttons on the notification: deliberately NOT done (needs a token in the background; tap opens the Orders page).
9. If FCM rotates the token while the app is closed, re-registration waits until next app open.
10. Real launcher icon / splash logo (placeholder crescent used), Gradle wrapper (Android Studio creates it), release keystore, AAB, Play listing.
11. Device test matrix (Android 8-16, tablets, battery saver, reboot) and JUnit/instrumentation tests in the project.
12. Backend note (not changed): `GET /notifications/events` fetches 500 rows before filtering by recipient, so it can under-return on a busy system.

## Changes made to your original code (only these)
- Backend: `app/services/push.py` (+`android_channel_for`), `app/core/config.py` (4 channel settings), `.env.example`, `tests/test_android_channels.py` (new). `new_orders`/`general` behaviour is unchanged.
- Frontend: `src/lib/session.ts` (inside the Android app only, session uses localStorage instead of sessionStorage so staff stay signed in after Android kills the app) + 1 test.

## v7.3
Razorpay in the WebView: redirect mode, in-app bank pages (`PaymentFlow`), popup dialog (`onCreateWindow`). The popup code is uncompiled and untested on a phone; the pure URL rules are covered by 119 checks. See docs/RAZORPAY_APP.md.
