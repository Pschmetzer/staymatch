#!/bin/sh
# Baut das Firefox-Paket aus derselben Codebasis (WebExtensions). Grundlage ist das Release-ZIP (ohne localhost),
# geändert wird nur das Manifest. Edge nimmt das Chrome-ZIP unverändert, Safari: scripts/build-safari.sh.
# Aufruf: sh scripts/build-firefox.sh [Zieldatei]   (Standard: dist/staymatch-firefox.zip; braucht "zip" und "unzip")
set -e
cd "$(dirname "$0")/.."

OUT="${1:-dist/staymatch-firefox.zip}"
case "$OUT" in /*) ABS="$OUT" ;; *) ABS="$PWD/$OUT" ;; esac
mkdir -p "$(dirname "$ABS")"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
./scripts/build-plugin-zip.sh "$TMP/chrome.zip" >/dev/null
mkdir "$TMP/ext"
unzip -q "$TMP/chrome.zip" -d "$TMP/ext"
node -e '
  const fs = require("fs"), dir = process.argv[1], f = dir + "/manifest.json", m = JSON.parse(fs.readFileSync(f, "utf8"));
  // Firefox (MV3) hat keinen Service Worker: dieselben Dateien wie in importScripts() als Hintergrund-Skripte
  const bg = fs.readFileSync(dir + "/background.js", "utf8").match(/importScripts\(([^)]*)\)/)[1];
  m.background = { scripts: [...bg.matchAll(/\x27([^\x27]+)\x27/g)].map(x => x[1]).concat("background.js") };
  delete m.minimum_chrome_version;
  // „alarms“ ist in Firefox nicht optional erlaubt; die Berechtigung zeigt dort keine Warnung
  m.optional_permissions = m.optional_permissions.filter(p => p !== "alarms");
  m.permissions = [...m.permissions, "alarms"];
  // Firefox hat keine sidePanel-API: Berechtigung und Eintrag weg, das Popup blendet den Knopf dort selbst aus
  m.permissions = m.permissions.filter(p => p !== "sidePanel");
  delete m.side_panel;
  m.browser_specific_settings = { gecko: { id: "staymatch@staymatch.pro", strict_min_version: "140.0", data_collection_permissions: { required: ["none"] } },
    gecko_android: { strict_min_version: "142.0" } };
  fs.writeFileSync(f, JSON.stringify(m, null, 2) + "\n");
  // Firefox kennt nur, was optional ist, in permissions.request(): „alarms“ dort weglassen
  const o = dir + "/options.js";
  fs.writeFileSync(o, fs.readFileSync(o, "utf8").replaceAll("permissions: [\x27alarms\x27, \x27notifications\x27]", "permissions: [\x27notifications\x27]"));
' "$TMP/ext"
rm -f "$ABS"
(cd "$TMP/ext" && find . -type f | sed 's|^\./||' | LC_ALL=C sort | TZ=UTC zip -q -X "$ABS" -@)
echo "$OUT ($(wc -c < "$ABS") Bytes)"
