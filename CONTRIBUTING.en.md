# Contributing to StayMatch

🇬🇧 English · 🇩🇪 [Deutsch](CONTRIBUTING.md)

Glad you want to help. Issues and pull requests in English or German are welcome. Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). Code comments and most project documents are in German.

What comes next is listed in [ROADMAP.md](ROADMAP.md). The `IDEEN*.md` files are an unfiltered backlog; their numbers repeat between files, so cite them with the file prefix (see the [table](CONTRIBUTING.md#ideen-dateien)), e.g. `R6-448`.

## Terms and data flow

| Term (in code and UI) | Meaning |
|---|---|
| **Viertel** (neighbourhood, `area`) | Part of a city that the app scores by the places nearby (cafés, stops, parks …). |
| **Typ** (trip type) | Kind of trip, i.e. a set of weights for those places (e.g. quiet, nightlife). |
| **Direkt-Modus** (direct mode) | The extension scores Airbnb pages from budget and wish chips alone, without the neighbourhood finder. |
| **Pool** | Listings from the result pages you open one after the other; they are ranked together (`extension/pool.js`). |

```
web app (web/app.js)        writes localStorage "sm_trip" on the StayMatch site
  → extension/bridge.js     runs on the StayMatch site only, keeps known fields
  → chrome.storage.local    key "trip"
  → extension/rank.js       scores the listings on the Airbnb page
```

There is no server in between.

## Run it locally

You need Node 22 or newer (or the dev container in `.devcontainer/`). For the DOM tests run `npm ci --prefix tests` once (test tools only); there is nothing else to install.

```bash
npm test          # tests
npm run check     # syntax, shared/ copies, HTML, domains, sizes, city data, links, ZIP
npm run build     # extension ZIP at web/staymatch-plugin.zip
npm run dev       # web app at http://localhost:8765, same headers as web/vercel.json
```

To try the extension: open `chrome://extensions`, turn on developer mode, choose "Load unpacked" and select `extension/`, then open an Airbnb search. Never commit saved Airbnb pages (copyright, personal data).

## Rules

1. Edit shared code only in `shared/`, then run `node scripts/sync-core.mjs` and commit the generated copies.
2. Scripts are classic scripts and load order matters (`web/app.html`, `extension/manifest.json`).
3. No new dependencies without a good reason. A new third-party host also needs the CSP in `web/vercel.json` and `PRIVACY.md`.
4. No personal data in code, tests or descriptions.
5. New visible texts go into German and English.

## Commit address

Author addresses in a public repository stay visible forever. `npm run setup` enables a hook that rejects commits without a GitHub noreply address (`git config user.email '<id>+<name>@users.noreply.github.com'`).

## Pull requests

- Keep them small, one topic each, and run `npm test && npm run check` first.
- Merging publishes nothing: the website is deployed by hand by the maintainer.

City data updates and releases are maintainer tasks, described in [CONTRIBUTING.md](CONTRIBUTING.md).
