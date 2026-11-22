# Setup
1. Android Studio (Ladybug+), JDK 17. Open `CRESCENT-CAFE-ANDROID/`. Let it create the Gradle wrapper.
2. `gradle.properties`: set `CC_FRONTEND_URL` and `CC_API_URL` (https, no trailing slash). The build fails while blank, on purpose.
3. Backend CORS: your API's `CORS_ORIGINS` must contain the frontend URL (the app calls the API with the page's bearer token; native calls are not subject to CORS).
3b. Google sign-in (optional): set `CC_GOOGLE_WEB_CLIENT_ID` in `gradle.properties` (the WEB client ID) and create an Android OAuth client for the package + SHA-1. See ../../GOOGLE-SETUP.md.
4. Firebase: console -> add FOUR-to-SIX Android apps: `com.crescentcafe.app`, `com.crescentcafe.app.admin`, `com.crescentcafe.app.rider` (and the same three with `.debug` on the end for debug builds) -> download `google-services.json` -> `app/google-services.json`. Service-account JSON goes ONLY in the backend env `FIREBASE_CREDENTIALS_JSON`; never in the app.
5. Backend env: `FIREBASE_CREDENTIALS_JSON`, `FCM_DRY_RUN=false`, `FCM_ANDROID_CHANNEL_NEW_ORDER=new_orders`, `FCM_ANDROID_CHANNEL_DEFAULT=general` (+ 4 optional channel vars, defaults already match the app).
6. Deploy the patched frontend (session.ts change) and backend before testing.
7. Build: `./build-all-apks.sh` (or `.ps1` on Windows) builds all three apps into `dist/`; or `./gradlew assembleDebug` -> `app/build/outputs/apk/<customer|admin|rider>/debug/`. Release: copy `keystore.properties.example` to `keystore.properties`, fill in, `./gradlew assembleRelease bundleRelease`. Never commit the keystore.
8. Admin phone advice: allow notifications, set battery usage to Unrestricted, keep sound on. Alarms follow the phone's volume and Do Not Disturb settings and cannot override them.

## Test the alarm
Create two orders; both must ring. Accept one: only that notification disappears, the other keeps alerting. Kill the app, create an order: alert must still arrive (not guaranteed after Force Stop or with notifications disabled).
