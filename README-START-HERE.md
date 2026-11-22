# Crescent Cafe (backend + website + Android app): servers and APK steps

> v7 note: the website inside this package is the new v6 design. Everything below still applies. Read `START_HERE.md` first.

What is new in v6.1 compared with v6-ANDROID
1. **Native Google sign-in for the Android app** (Credential Manager), wired to the existing backend endpoint. See `GOOGLE-SETUP.md`.
2. **`START-SERVERS.ps1`**: starts backend + website, optional Cloudflare tunnels, and writes the URLs, **CORS origins** and **Google client ID** into the backend `.env`, the website `.env.local` and the Android `gradle.properties`. `STOP-SERVERS.ps1` stops them.
3. Fixes you hit earlier are now in the source: Razorpay popup "Authentication key was missing" (`CheckoutExperience.tsx`), `tzdata` for Windows (`requirements.txt`), SQLAlchemy kept on 2.0.x (2.1 ships a file that Windows App Control blocked), and `allowedDevOrigins` so the dev website opens through `*.trycloudflare.com`.

## Start the servers
Extract the zip, open PowerShell in this folder:
```
powershell -ExecutionPolicy Bypass -File .\START-SERVERS.ps1                       # PC only
powershell -ExecutionPolicy Bypass -File .\START-SERVERS.ps1 -Tunnel               # + phone testing (links change each run)
powershell -ExecutionPolicy Bypass -File .\START-SERVERS.ps1 -Tunnel -GoogleClientId 1234567890-xxxx.apps.googleusercontent.com
powershell -ExecutionPolicy Bypass -File .\START-SERVERS.ps1 -NamedTunnel crescent -FrontendUrl https://app.yourdomain.com -BackendUrl https://api.yourdomain.com
powershell -ExecutionPolicy Bypass -File .\STOP-SERVERS.ps1
```
First run: it copies your `.env` / `.env.local` from `C:\Crescent\v6`, `C:\Crescent\v4` or `C:\Crescent\CRESCENT-CAFE-BACKEND` if they exist; otherwise it creates `.env` from the example and opens it (fill `DATABASE_URL` = Supabase Session pooler 5432, `JWT_SECRET`, `ADMIN_BOOTSTRAP_*`).
Two windows open (backend, website). Keep them open.

## Where each URL lives (the script sets the first three)
| File / place | Setting |
|---|---|
| backend `.env` | `PUBLIC_BASE_URL`, `QR_SITE_URL`, `CORS_ORIGINS`, `CASHFREE_RETURN_URL`, `GOOGLE_CLIENT_IDS` |
| website `.env.local` | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID` |
| Android `gradle.properties` | `CC_FRONTEND_URL`, `CC_API_URL`, `CC_GOOGLE_WEB_CLIENT_ID` (https only) |
| Razorpay Dashboard (Test) -> Webhooks | `<backend url>/api/v1/webhooks/razorpay` (secret = `RAZORPAY_WEBHOOK_SECRET`) |
| Google Cloud -> Web client | Authorized JavaScript origins = website url |

## Razorpay (test)
Backend `.env`: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. Website `.env.local`: nothing for Razorpay (`NEXT_PUBLIC_RAZORPAY_KEY_ID` is not used). In the app Razorpay uses redirect mode: also set backend `FRONTEND_URL` (see CRESCENT-CAFE-ANDROID/docs/RAZORPAY_APP.md). SQL once: `UPDATE cafe_settings SET razorpay_enabled = true;`. Pay with UPI `success@razorpay`. The rider UPI QR needs the Razorpay QR Codes product (live mode); use cash for riders while testing.

## Build the APK
1. Install Android Studio (JDK 17 is bundled). Open `CRESCENT-CAFE-ANDROID`, let Gradle sync (it creates the wrapper).
2. `gradle.properties` needs **https** `CC_FRONTEND_URL` / `CC_API_URL` (the build fails while blank on purpose). Use a **stable** address: a quick-tunnel link is baked into the APK and dies when the tunnel restarts.
3. Google: do Steps 1-3 of `GOOGLE-SETUP.md` (Web client + Android client with your SHA-1).
4. Push notifications (optional for a first test): Firebase console -> add Android app `com.crescentcafe.app.debug` -> put `google-services.json` in `CRESCENT-CAFE-ANDROID\app\`. Backend: `FIREBASE_CREDENTIALS_FILE` (or `FIREBASE_CREDENTIALS_JSON`), `FCM_DRY_RUN=false`.
5. **Three apps:** run `CRESCENT-CAFE-ANDROID\build-all-apks.ps1` (or `.sh`). It builds the customer, admin and rider apps and puts them in `CRESCENT-CAFE-ANDROID\dist\`. In Android Studio pick the variant `customerDebug`, `adminDebug` or `riderDebug`. Details and Firebase package names: `docs/THREE_APPS.md`.
6. Release: `keytool -genkey -v -keystore crescent-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias crescent`, copy `keystore.properties.example` to `keystore.properties`, fill it, `gradlew assembleRelease bundleRelease`. Never lose or share the .jks.

## Honest status
See `STATUS-READ-FIRST.md`. The Android code is still **not compiled here**; expect a few compile errors on the first build.

## Troubleshooting
- Port 8000 or 3000 busy: `STOP-SERVERS.ps1`, close old windows, run `docker ps` and `docker stop` any old crescent container.
- "Application Control policy has blocked this file": the script reuses `C:\Crescent\CRESCENT-CAFE-BACKEND\.venv` when it exists; otherwise run `.\.venv\Scripts\python.exe -m pip install "sqlalchemy[asyncio]<2.1"` in the backend folder.
- Website shows `ERR_CONNECTION_REFUSED`: the backend window is not running.
