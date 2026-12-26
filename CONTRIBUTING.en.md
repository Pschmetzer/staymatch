# Contributing to StayMatch

🇬🇧 English · 🇩🇪 [Deutsch](CONTRIBUTING.md)

Thanks for helping! Issues and pull requests are welcome in English or German. What matters next is in [ROADMAP.md](ROADMAP.md), the concept in [KONZEPT.md](KONZEPT.md) (both German). Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

The German [CONTRIBUTING.md](CONTRIBUTING.md) is the full version; it also covers refreshing city data and releases (maintainer tasks).

## Glossary

The code, UI and docs use German terms:

| Term | Meaning |
|---|---|
| Viertel (neighbourhood) | A district the app scores by the places around it (cafés, stops, parks …). |
| Typ (trip type) | Kind of trip, which decides how places are weighted (e.g. quiet, nightlife). |
| Direkt-Modus (direct mode) | The extension scores Airbnb pages from budget and wish chips alone, without the neighbourhood finder. |
| Pool | The stays from all search pages you open one after another; they are ranked together (`extension/pool.js`). |

## Data flow

```
web app (web/app.js)
   │  writes the trip in the page
   ▼
extension/bridge.js      (runs only on the StayMatch site, keeps allowed fields only)
   │
   ▼
chrome.storage.local     (stays in your browser)
   │
   ▼
extension/rank.js        (scores the stays on Airbnb pages)
```

There is no server in between.

## Run it locally

You need Node 22 or newer (or open the folder in the dev container, `.devcontainer/`).

```bash
npm ci --prefix tests --ignore-scripts   # once: jsdom, esbuild, axe-core
npm test                                  # tests
npm run check                             # syntax, shared/ copies, HTML, sizes, city data, links, ZIP
npm run dev                               # web app on http://localhost:8765
```

To try the extension: open `chrome://extensions`, turn on **Developer mode**, **Load unpacked** → `extension/`. Never commit saved Airbnb pages (copyright, personal data).

## Rules

1. Change shared code only in `shared/`, then run `node scripts/sync-core.mjs` and commit the copies too. The copies are marked as generated.
2. Scripts are classic (no ES modules) and share one global scope; load order matters (`web/app.html`, `extension/manifest.json`).
3. No new dependencies without a good reason. A new third-party host also needs the CSP in `web/vercel.json` and `PRIVACY.md` updated.
4. New visible text needs German and English.
5. No personal data in code, tests or descriptions. `npm run setup` enables a hook that stops commits without a GitHub noreply address.

## Pull requests

Keep them small and on one topic. Refer to ideas with the file prefix (e.g. `R6-448`, see [the list](CONTRIBUTING.md#ideen-dateien)). Merging does not publish anything: the site is deployed by hand by the maintainer.

Licence: code MIT, map data ODbL ([THIRD_PARTY.md](THIRD_PARTY.md)).
