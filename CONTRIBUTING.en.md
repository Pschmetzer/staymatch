# Contributing to StayMatch

🇬🇧 English · 🇩🇪 [Deutsch](CONTRIBUTING.md)

Glad you want to help! Upcoming work is in [ROADMAP.md](ROADMAP.md); please report bugs and ideas as an [issue](https://github.com/Pschmetzer/staymatch/issues). The concept is described in [KONZEPT.md](KONZEPT.md) (German). Please follow the [code of conduct](CODE_OF_CONDUCT.md). Issues and pull requests in English or German are welcome. Code comments and tests are written in German.

## Run it locally

You only need Node 22 or newer. For the extension DOM tests run `npm ci --prefix tests` once (installs jsdom only); no other `npm install` is needed.

```bash
npm test          # tests (node --test tests/*.test.js)
npm run check     # syntax, shared/ copies, HTML, manifest domains, sizes, city data, links, ZIP content
npm run build     # extension ZIP into web/staymatch-plugin.zip
npm run dev       # web app on http://localhost:8765 (sets the headers from web/vercel.json)
```

## Try the extension

1. Open `chrome://extensions` and turn on "Developer mode".
2. "Load unpacked" → select the `extension/` folder.
3. Open an Airbnb search page. Do **not** commit saved Airbnb pages (copyright, personal data).

## Commit address

Author addresses in a public repository stay visible forever. `git config core.hooksPath .githooks` enables a hook that stops commits without a noreply address (`git config user.email '<id>+<name>@users.noreply.github.com'`). To override on purpose: `ALLOW_PERSONAL_EMAIL=1 git commit …`.

## Pull requests

- Small pull requests, one topic each. Name the issue or roadmap point.
- No new dependencies without a good reason. New third-party hosts only together with changes to the CSP in `web/vercel.json` and to `PRIVACY.md`.
- No personal data in code, tests or descriptions.
- Merging publishes nothing: a maintainer deploys the website by hand.
- Run `npm test && npm run check` first.

## Glossary

- **Neighbourhood** ("Viertel"): a district the app scores by the places nearby (cafés, stops, parks …).
- **Type** ("Typ"): the kind of trip, i.e. how places are weighted (e.g. quiet, nightlife).
- **Direct mode** ("Direkt-Modus"): the extension scores Airbnb pages from budget and wish chips alone, without the neighbourhood finder.
- **Pool**: the listings from the search pages you open one after another; they are ranked together (`extension/pool.js`).

## Data flow

```
web app (web/app.js)
   │  trip and wishes
   ▼
extension/bridge.js      runs only on the StayMatch site
   │
   ▼
chrome.storage.local
   │
   ▼
extension/rank.js        scores the listings on the Airbnb page
```

There is no server in between.

## Project layout and rules

| Folder | Content |
|---|---|
| `shared/` | **Only source** of shared code: `core.js` (copied to web and extension) and `i18n.js` (translation engine, copied to the extension only; its dictionaries are in `extension/strings.js`, the website has its own `web/i18n.js`). |
| `web/` | Static web app (only this folder is uploaded to Vercel). `scoring.js` scores neighbourhoods, `app.js` is the neighbourhood finder. |
| `extension/` | Chrome extension (MV3, loadable unpacked). |
| `scripts/` | City data, city pages, build, dev server, ZIP, deploy. |
| `tests/` | `node --test tests/*.test.js` |

1. **Change the core in `shared/` only.** `web/core.js`, `extension/core.js` and `extension/i18n.js` are generated copies.
2. **Then run `node scripts/sync-core.mjs`** and commit the copies. CI checks this with `--check`.
3. **Classic scripts, order matters.** See `web/app.html` and `extension/manifest.json`. All scripts share one global scope.
4. Keep **domains** in `shared/core.js` and `extension/manifest.json` identical; a test checks this.

## For maintainers

Updating city data and making releases is described in [CONTRIBUTING.md](CONTRIBUTING.md) (German).
