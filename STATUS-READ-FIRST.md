# v7.1: three apps (customer, admin, rider)
The project now has three Gradle flavors, each its own installable app (see `CRESCENT-CAFE-ANDROID/docs/THREE_APPS.md`). Core Kotlin checks: 86/86 pass. Gradle, Firebase and the Android code are still **uncompiled**.

# v7 update (read this first)
Merged the v6 website design with the v6.1-GOOGLE package. New in the Android app for the v6 design (all **uncompiled**): `FileSaver.kt` (saves invoice/report downloads), system-bar and keyboard spacing in `MainActivity.kt` + `activity_main.xml`, and Back closing open sheets. Website: type check clean, 109 tests pass, build succeeds. The older sections below describe v6.1 and are still accurate except the test counts.

# v6.1-GOOGLE: what changed and what was verified

**Added:** native Google sign-in for the Android app, `START-SERVERS.ps1` / `STOP-SERVERS.ps1`, `GOOGLE-SETUP.md`, `README-START-HERE.md`, and your earlier fixes (Razorpay `key`, `tzdata`, SQLAlchemy < 2.1, `allowedDevOrigins`).

| Area | Result in the sandbox |
|---|---|
| Android pure-Kotlin core (URL policy incl. new `crescentcafe://google-signin`, JWT injection guard, old checks) | compiled with kotlinc 2.1.20: **71/71 checks pass** |
| Android Gradle + `GoogleSignInHelper.kt` + `MainActivity.kt` + `CafeWebViewClient.kt` changes | **NOT compiled** (Google Maven is unreachable). New dependencies: androidx.credentials 1.5.0, credentials-play-services-auth 1.5.0, googleid 1.1.1, lifecycle-runtime-ktx 2.9.0. Expect to check versions / fix small errors in Android Studio |
| Native Google flow on a real phone | **NOT run** |
| Website | `tsc` clean, **74 tests pass** (6 new), `next build` succeeds |
| Backend | **218 passed, 4 skipped** on SQLAlchemy 2.0.58 + tzdata (no backend code changed) |
| `START-SERVERS.ps1` / `STOP-SERVERS.ps1` | syntax-parsed with PowerShell 7.5; the settings-editing helpers pass 15 checks on Linux. **Not run on Windows** (Get-NetTCPConnection / Start-Process / cloudflared untested here) |

---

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

## v7.2 (notifications + chat)
See docs/NOTIFICATIONS.md. Run `alembic upgrade head` (migration 0003). Frontend 1.7.0.
