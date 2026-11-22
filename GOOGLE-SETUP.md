# Google sign-in: website, WebView and APK

How it works
- **Website in a browser (PC / phone Chrome):** Google's own button is shown. It needs the **Web** client ID and your website address listed as an *Authorized JavaScript origin*.
- **Inside the Android app (WebView):** Google blocks its own login page inside WebViews. So the login page shows **Continue with Google**, the app opens Android's native account picker (Credential Manager), and only the signed Google ID token goes back to the page. The page then calls the same backend endpoint as the browser (`POST /auth/customer/google`). No JavaScript bridge is exposed to the web page.
- The **same Web client ID** is used in three places: backend `GOOGLE_CLIENT_IDS`, website `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, Android `CC_GOOGLE_WEB_CLIENT_ID`. `START-SERVERS.ps1 -GoogleClientId <id>` writes all three for you.

## Step 1. Google Cloud project and consent screen
1. https://console.cloud.google.com -> create (or pick) a project.
2. **APIs & Services -> OAuth consent screen** (Google Auth Platform): User type **External**, app name, support email.
3. While the app is in **Testing**, only the Gmail addresses under **Test users** can sign in. Add yours. Publish the app later so every customer can sign in (the basic scopes openid / email / profile need no Google verification).

## Step 2. WEB client (browser + backend + the APK's server client ID)
1. **Credentials -> Create credentials -> OAuth client ID -> Web application**.
2. **Authorized JavaScript origins** (exact addresses, no wildcards, no trailing slash):
   - `http://localhost:3000`
   - your website https address, e.g. `https://app.yourdomain.com` (a quick tunnel link works too, but it changes every run, so it must be added again each time)
3. No redirect URI is needed. Copy the **Client ID** (`1234567890-xxxx.apps.googleusercontent.com`). The client *secret* is not used anywhere.

## Step 3. ANDROID client (needed for the APK, same project as Step 2)
Native sign-in only works when Google can match the app to its signing key.
1. Get the SHA-1 of the key that signs your APK.
   - Debug build (what Android Studio's Run button produces):
     `keytool -list -v -keystore "%USERPROFILE%\.android\debug.keystore" -alias androiddebugkey -storepass android -keypass android`
     (or Android Studio: Gradle panel -> app -> Tasks -> android -> signingReport)
   - Release build: the SHA-1 of your own `crescent-release.jks` (`keytool -list -v -keystore crescent-release.jks -alias crescent`). If you publish through Play App Signing, also add the SHA-1 shown in Play Console -> App integrity.
2. **Credentials -> Create credentials -> OAuth client ID -> Android**:
   - Debug: package `com.crescentcafe.app.debug` + the debug SHA-1
   - Release: package `com.crescentcafe.app` + the release SHA-1
   (create one Android client per package / key pair)
3. Wait a few minutes for Google to pick it up. You do **not** put the Android client ID anywhere in the code. Only the Web client ID is used.

## Step 4. Put the Web client ID in place
Easiest: `powershell -ExecutionPolicy Bypass -File .\START-SERVERS.ps1 -GoogleClientId 1234567890-xxxx.apps.googleusercontent.com`
By hand:
- `CRESCENT-CAFE-BACKEND\.env`  ->  `GOOGLE_CLIENT_IDS=1234567890-xxxx.apps.googleusercontent.com`
- `CRESCENT-CAFE-UNIFIED-FRONTEND\.env.local`  ->  `NEXT_PUBLIC_GOOGLE_CLIENT_ID=1234567890-xxxx.apps.googleusercontent.com`
- `CRESCENT-CAFE-ANDROID\gradle.properties`  ->  `CC_GOOGLE_WEB_CLIENT_ID=1234567890-xxxx.apps.googleusercontent.com`
Restart both servers; rebuild the APK after changing gradle.properties.

## Step 5. Test
1. Phone or PC browser: open the website, Sign in -> Google button -> choose an account.
2. APK: open the app -> Sign in -> **Continue with Google** -> Android account picker -> you land signed in.
3. A brand-new Google customer may be sent to Profile to add a phone number (existing behaviour).

## If it fails
| What you see | Cause / fix |
|---|---|
| Google button missing in the browser | `NEXT_PUBLIC_GOOGLE_CLIENT_ID` empty; restart `npm run dev` after editing `.env.local` |
| "origin not allowed" / origin_mismatch in the browser | The exact website address is not in the Web client's Authorized JavaScript origins |
| "Access blocked" / app not verified | Consent screen is in Testing: add the Gmail as a Test user (or publish) |
| In the APK: "Google sign-in is not set up in this app build" | `CC_GOOGLE_WEB_CLIENT_ID` was blank when the APK was built; set it and rebuild |
| In the APK: "Google sign-in failed" right after picking an account | Android client missing or wrong package / SHA-1 (often shown as "Developer console is not set up correctly"). Re-check Step 3, wait a few minutes, rebuild with the same key |
| In the APK: "No Google account was found" | Add a Google account in the phone's Settings -> Accounts |
| Backend answers 401 after the Google step | Client ID in `GOOGLE_CLIENT_IDS` is not the Web client ID the token was issued for. They must be identical |
| Button works in Chrome but you built the APK against a quick tunnel | Tunnel links change; the APK keeps the old one. Use a stable domain for a real APK |
