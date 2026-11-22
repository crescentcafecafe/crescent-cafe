#!/usr/bin/env bash
# Builds the customer, admin and rider apps and copies them to ./dist
#   ./build-all-apks.sh            debug APKs (install by USB or copy to the phone)
#   ./build-all-apks.sh release    signed release APKs + AABs (needs keystore.properties)
set -e; cd "$(dirname "$0")"
G=./gradlew; [ -x "$G" ] || G=gradle
mode="${1:-debug}"; rm -rf dist; mkdir -p dist
if [ "$mode" = "release" ]; then $G assembleRelease bundleRelease; else $G assembleDebug; fi
for app in customer admin rider; do
  find app/build/outputs \( -name "*.apk" -o -name "*.aab" \) -path "*${app}*" | while read -r f; do
    cp "$f" "dist/crescent-${app}-${mode}-$(basename "$f")"
  done
done
ls -la dist
