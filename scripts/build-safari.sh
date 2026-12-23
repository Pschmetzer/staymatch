#!/bin/sh
# Baut aus extension/ ein Xcode-Projekt für Safari (macOS und iOS) unter dist/safari (nicht im Repo).
# Braucht macOS mit Xcode. Grundlage ist das Release-ZIP (ohne localhost).
# Aufruf: sh scripts/build-safari.sh [--sim]   (--sim baut zusätzlich die iOS-App für den Simulator, ohne Signatur)
set -e
cd "$(dirname "$0")/.."

if ! xcrun --find safari-web-extension-converter >/dev/null 2>&1; then
  echo "Fehler: safari-web-extension-converter fehlt. Xcode aus dem App Store installieren." >&2
  exit 1
fi

OUT="$PWD/dist/safari"
rm -rf "$OUT"
mkdir -p "$OUT/ext"
./scripts/build-plugin-zip.sh "$OUT/staymatch.zip"
unzip -q "$OUT/staymatch.zip" -d "$OUT/ext"
xcrun safari-web-extension-converter "$OUT/ext" --project-location "$OUT" --app-name StayMatch \
  --bundle-identifier pro.staymatch.safari --swift --copy-resources --no-open --no-prompt --force

if [ "${1:-}" = "--sim" ]; then
  xcodebuild -project "$OUT/StayMatch/StayMatch.xcodeproj" -scheme "StayMatch (iOS)" \
    -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
    -derivedDataPath "$OUT/build" CODE_SIGNING_ALLOWED=NO -quiet build
  echo "App: $OUT/build/Build/Products/Debug-iphonesimulator/StayMatch.app"
fi
