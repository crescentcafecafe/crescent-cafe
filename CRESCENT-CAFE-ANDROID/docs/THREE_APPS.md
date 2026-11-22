# Three apps from one project: customer, admin, rider

Before v7.1 the project built **one** APK (`com.crescentcafe.app`). Admin and rider were only logins inside that one app, so you got one customer-looking app. Now Gradle product flavors build three separate apps.

| App | Name on the phone | Package (release) | Debug package | Starts at | May open |
|---|---|---|---|---|---|
| Customer | Crescent Cafe | `com.crescentcafe.app` | `com.crescentcafe.app.debug` | `/` | everything except `/admin` and `/rider` |
| Admin | Crescent Admin | `com.crescentcafe.app.admin` | `com.crescentcafe.app.admin.debug` | `/admin` | `/admin`, `/kiosk` |
| Rider | Crescent Rider | `com.crescentcafe.app.rider` | `com.crescentcafe.app.rider.debug` | `/rider` | `/rider` |

A link into another app's area sends the user back to the app's own home page. The rule lives in `core/UrlPolicy.kt` and is covered by 15 checks in `tools/core-checks`.
All three can be installed on the same phone. Each has its own icon colour (customer dark brown, admin green, rider blue).

## Build all three
- Android Studio: Build Variants panel, pick `customerDebug`, `adminDebug` or `riderDebug`. Or Build > Generate App Bundles or APKs.
- Command line (APKs end up in `dist/`):
  - Windows: `powershell -ExecutionPolicy Bypass -File .\build-all-apks.ps1`
  - Mac/Linux: `./build-all-apks.sh`
  - Release: add `release` (needs `keystore.properties`).
- One flavor only: `gradlew assembleAdminDebug` (or `assembleRiderDebug`, `assembleCustomerDebug`).

## What you must set up for three apps
1. **Firebase:** add three Android apps to the same Firebase project (package names from the table, plus the `.debug` ones for testing). Download **one** `google-services.json` that contains all of them and put it in `app/`. Without a matching package, that app gets no push notifications and the build says "No matching client found".
2. **Google sign-in:** only the customer app uses it. Create the Android OAuth client for `com.crescentcafe.app` (and `.debug`) as in `GOOGLE_SETUP.md`. The admin and rider apps need nothing.
3. **Signing:** the same release keystore signs all three.
4. **Play Store:** three separate listings (three packages). Or hand the admin and rider APKs directly to staff.
5. Backend and website: no change. Staff accounts are made in the admin panel as before.
