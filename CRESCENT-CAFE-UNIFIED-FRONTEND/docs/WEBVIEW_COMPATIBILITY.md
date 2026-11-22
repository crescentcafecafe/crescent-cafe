# Android WebView (CRESCENT-CAFE-ANDROID)

The Android app is a thin shell around this website. The website detects it from the user agent (`CrescentCafeApp/<version>`, see `src/lib/native.ts`).

## What the website does differently inside the app
| Area | Behaviour in the app | Where |
|---|---|---|
| Google sign-in | Google blocks its own page in a WebView, so the button navigates to `crescentcafe://google-signin`; the app shows Android's account picker and calls `window.__crescentGoogle.ok(idToken)` | `AccessExperience.tsx`, `lib/native.ts` |
| Session | Stored in `localStorage` (not `sessionStorage`) so staff stay signed in after Android kills the app | `lib/session.ts` |
| File downloads (invoice PDF, report CSV) | `blob:` links cannot be downloaded by a WebView, so `downloadBlob` sends the bytes to the app (`window.CrescentFiles`), which saves them in Downloads/Crescent Cafe | `lib/api.ts`, `lib/native.ts`, `FileSaver.kt` |
| Back button | Closes an open sheet or menu first (`.sheet-backdrop`, `.dialog-backdrop`), then goes back a page | `MainActivity.kt` |
| Screen edges | The app keeps the page clear of the status bar, navigation bar and keyboard, so the sticky cart bar, checkout bar and bottom navigation stay visible | `MainActivity.kt` |

## Rules
- The page can call the app through exactly two things: the `crescentcafe://google-signin` URL and the `CrescentFiles` message channel. The channel exists only for the cafe's own https origin, accepts a short list of file types up to 15 MB, and writes only to Downloads/Crescent Cafe. There is no `addJavascriptInterface`.
- Do not enable file access, mixed content or arbitrary navigation. Other websites open in the phone's browser.
- Keep sheets and menus using the `.sheet-backdrop` / `.dialog-backdrop` classes, or the Back button will not close them.

## Known gaps (not done)
- Printing table QR stickers (`window.print()`) does nothing in a WebView. Print them from a browser on a PC.
- Browser web push is not used; the app uses native FCM.
- Everything here still needs a real-device test (payments, camera QR, rider GPS, uploads, downloads).
