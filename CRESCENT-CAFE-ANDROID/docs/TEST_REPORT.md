# Test report (what was actually run)
| Check | Command | Result |
|---|---|---|
| Android core logic (JVM) | `tools/run-core-checks.sh` (kotlinc 2.1.20) | 54 passed, 0 failed |
| Compile error caught by compiler | nested `/**` inside a KDoc comment in DeepLink.kt | fixed |
| Android framework type-check (API 34 android.jar) | kotlinc on files without androidx/Firebase deps | 0 errors. Files using androidx/Firebase not type-checked (libraries unreachable offline) |
| Finding from type-check | `Service.onTimeout` signature differs on API 34 vs 35 | both overrides added |
| Backend | `pytest tests` (SQLite) | 218 passed, 4 skipped |
| Frontend | `vitest run` + `tsc --noEmit` | 68 passed, tsc clean |
| NOT run | Gradle build, APK, emulator/device, FCM delivery, payments, Google sign-in, tablets, Android 8-16 matrix | pending |
