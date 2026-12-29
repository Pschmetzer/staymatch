# Contributing to StayMatch

🇬🇧 English · 🇩🇪 [Deutsch](CONTRIBUTING.md)

Great that you want to help! What matters next is in [ROADMAP.md](ROADMAP.md), the concept in [KONZEPT.md](KONZEPT.md) (both German). New ideas and bugs go into [issues](https://github.com/Pschmetzer/staymatch/issues). Please follow the [code of conduct](CODE_OF_CONDUCT.md). Contributions in German or English are welcome.

## Status per idea

A finished or rejected item is not ticked in the idea files. It gets its own small file in [docs/ideen-stand/](docs/ideen-stand/README.md), so two branches never clash.

## Generated files and merges

[.gitattributes](.gitattributes) lists the generated files. Git puts no conflict markers there (`merge=union`), but the intermediate result is unusable. So **after every merge or rebase** run `npm run neu` and commit the result. Merging in the browser on GitHub may not know this rule: merge locally then.

## Idea files

These files are the archive of the earlier backlog. Existing numbers stay, nothing is renumbered. The numbers repeat between files, so quote them with a prefix, e.g. `R6-448`.

| File | Prefix |
|---|---|
| [IDEEN.md](IDEEN.md) | `I-` |
| [IDEEN-runde4-viertel-finder.md](IDEEN-runde4-viertel-finder.md) | `R4-` |
| [IDEEN-runde5.md](IDEEN-runde5.md) | `R5-` |
| [IDEEN-runde6.md](IDEEN-runde6.md) | `R6-` |
| [IDEEN-runde7.md](IDEEN-runde7.md) | `R7-` |
| [IDEEN-runde8.md](IDEEN-runde8.md) | `R8-` (e.g. `R8-A1`) |
| [IDEEN-startseite.md](IDEEN-startseite.md) | `S-` |

## Testing locally

You only need Node 22 or newer (or open the folder in the dev container, `.devcontainer/`). For the DOM tests run `npm ci --prefix tests` once (installs only the test tools: jsdom, esbuild, axe-core, typescript, eslint). No other `npm install` is needed.

```bash
npm test          # tests (node --test tests/*.test.js)
npm run lint      # syntax and ESLint (error rules only, eslint.config.mjs; no style, no Prettier)
npm run check     # syntax, shared/ copies, HTML, manifest domains, sizes, city data, links, ZIP content
npm run build     # extension ZIP to web/staymatch-plugin.zip
npm run dev       # web app on http://localhost:8765 (Node server, sets the headers from web/vercel.json)
```

More scripts from `package.json`: `npm run check:pages` (city pages, overviews and sitemap are up to date), `npm run check:feed` and `npm run feed` (Atom feed from the CHANGELOG), `npm run build:web` and `npm run check:build` (minified `dist/`), `npm run data:reprocess` (rebuild city data without fetching), `npm run check:size` (size budgets, `.github/scripts/check-size.mjs`).

Tests are in `tests/*.test.js`, named after the module (`parse…`, `rank…`, `scoring…`, `data…`, `app-…`, `ext-…` for the extension); older files are still named after rounds (`r6-…` to `r16-…`). Put new tests into the file of the module. Important for data and pages: `city-data.test.js` (format and processing), `r10-areas-extra.test.js` (additions, filters, data reduction), `r10-stadtseiten-ausbau.test.js` (city pages, overviews, dataset JSON-LD, type filter), `city-pages.test.js`, `dev-server.test.js` and `infra.test.js` (headers and redirects from `web/vercel.json`).

`npm run check:links` checks local links. `node .github/scripts/check-links.mjs --online` also checks external links (CI does that).

## For outside contributors

Open starter tasks carry the labels [`good first issue`](https://github.com/Pschmetzer/staymatch/labels/good%20first%20issue) and [`help wanted`](https://github.com/Pschmetzer/staymatch/labels/help%20wanted). Guides: [add a country](docs/ADDING-A-COUNTRY.md), [add a portal](docs/ADDING-A-PORTAL.md).

A good larger project is the **Firefox port**: build `extension/` as a Firefox package (its own manifest entries such as `browser_specific_settings`, a sidebar instead of `sidePanel`), try it in a real Firefox and document the differences. Please check the open pull requests first to see whether someone is already on it.

## Trying the extension

1. Open `chrome://extensions` and turn on "Developer mode".
2. "Load unpacked" → select the `extension/` folder.
3. Open an Airbnb search page. Saved Airbnb pages do **not** belong in the repo (copyright, personal data).

Check against a saved page (local only): save a search page as "HTML only" into `tests/saved/` (listed in `.gitignore`), then run `NODE_PATH="$(npm root -g)" npm run e2e:search`. It needs a globally installed Playwright with Chromium. The page runs without network, only numbers are printed.

## Commit address

Author addresses in a public repository stay visible forever. `npm run setup` enables the hook once. It checks syntax, `shared/` copies and city pages, and stops commits without a noreply address (`git config user.email '<id>+<name>@users.noreply.github.com'`). Deliberate exception: `ALLOW_PERSONAL_EMAIL=1 git commit …`.

## Pull requests

- Small pull requests, one topic each. Name the issue or the [ROADMAP.md](ROADMAP.md) point. Old idea numbers with their file prefix ([idea files](#idea-files)).
- No new dependencies without a good reason. New third-party hosts only together with an update of the CSP in `web/vercel.json` and of `PRIVACY.md`.
- No personal data in code, tests or descriptions.
- Merging publishes nothing: the website is not deployed automatically. The project owner does that by hand with `scripts/deploy.sh`. You do not have to do anything for it.

## Changing weights

The weights of the score (`WEIGHTS` in `extension/rank.js`) are never changed in passing:

1. First a public issue with the template "Gewichte ändern (Vorschlag)", with reasons and before/after examples: `node scripts/weights-compare.mjs rating=0.25 price=0.15`.
2. The pull request follows only once the proposal has been open and was accepted. It links the issue, names the change in the [CHANGELOG](CHANGELOG.md) and updates the pinned values in `tests/r7-745-gewichte.test.js` and the formula on the landing page (`web/index.html`, `web/en.html`).

This also applies to the special cases in `weightsFor` (group size, wish "luxury").

## Changing the weights per trip type

The numbers (−1 to 1 per category) are in `shared/weights.json`, including the ones for "quiet". No code needed: change the file, then run `node scripts/sync-core.mjs` (writes them into `shared/core.js` and the copies) and `node scripts/build-city-pages.mjs` (city pages and methodology use them). `npm run check` reports a missing step.

## Protecting `main` (maintainers)

`.github/rulesets/main.json` is the template: pull request required, `check (22)` and `check (24)` green, no force push, no deletion. The file alone protects nothing. Enable it under **Settings → Rules → Rulesets → New ruleset → Import a ruleset**.

Enable it only once CI runs on pull requests again and is green. Without a run every pull request waits forever for the required checks. That also applies to the pull request from the city data refresh: pull requests opened with `GITHUB_TOKEN` do not start CI (close and reopen it by hand).

## Preview before production (maintainers)

Before `scripts/deploy.sh`, check the state as a Vercel preview. Auto-deploy stays off; without `--prod` nothing changes on staymatch.pro.

1. `npm ci --prefix tests --ignore-scripts`, then `npm run build && node scripts/build-web.mjs --check` (ZIP and `dist/`). If a limit is hit, fix that first: `deploy.sh` stops at the same point.
2. `cd dist && deploys vercel deploy` (without `--prod`). The output names the preview address.
3. On that address in a browser (behind Vercel access protection with sign-in): `/`, `/en`, `/app` (search "Rom"), `/en/app`, `/staedte/rom`, `/datenschutz`, `/impressum`, `/staymatch-plugin.zip`; watch the console for CSP violations.
4. All good: back in the repo folder, run `./scripts/deploy.sh`.

## Updating city data (maintainers)

The files in `web/data/` (ODbL, see [NOTICE](web/data/NOTICE.md)) come from OpenStreetMap. Refresh every few weeks at most: the Overpass servers are run by volunteers, and each run grows the Git history by about 2 MB.

1. Dry run without writing: `node scripts/prefetch-cities.mjs --dry-run Rom` (one city, shows the change report with Brotli size and the total against the budget of 7000 KB).
   Every night the workflow "Städtedaten auffrischen" fetches up to three due cities (first the missing ones from `scripts/target-cities.json`, then data older than 60 days) into an open pull request; `scripts/sync-city-texts.mjs` updates the city lists in the texts.
2. Real run: `node scripts/prefetch-cities.mjs` (all cities from `scripts/cities.json`, one after the other with pauses) or single cities as arguments. New cities are added to `scripts/cities.json` automatically. After a timeout, repeat the same command for that city later; `--resume` continues after an abort.
3. New cities are stored without unnamed gardens (field `reduced`, saves Brotli budget); `--no-reduce` turns that off. Existing cities keep their format.
4. Add or remove neighbourhoods: `scripts/areas-extra.json` (`add` with coordinate, `drop`, `maxKm` for suburbs). It applies when fetching, and without fetching with `node scripts/prefetch-cities.mjs --reprocess <city>`. Name only cities that have a file, otherwise the run ends with an error. Then check the new name in the file (the test `r10-areas-extra` does that).
5. Only the format changed (filter, rounding in `scripts/city-data.mjs`)? Then without fetching: `npm run data:reprocess`. If a fetch returns the same content, the file and its fetch time stay unchanged (until the fetch time is 60 days old).
6. `npm run cities` does steps 2 and 6 in one go (single cities: `npm run cities -- Rom`). By hand: regenerate city pages (`web/staedte/`, `web/en/cities/`), overviews (`web/staedte.html`, `web/en/cities.html`) and `web/sitemap.xml` with `node scripts/build-city-pages.mjs`. New city: English name in `EN` (`scripts/build-city-pages.mjs`), tile in `web/index.html` and `web/en.html`, alias in `web/404.html` and, if needed, redirects in `web/vercel.json`.
7. `npm test && npm run check` (includes `check:data`: schema, neighbourhood types, age, Brotli size, and `check:pages`: pages are up to date).
8. Open a pull request with the change report from step 2 in the description.

## City patronage (maintainers)

When an issue for a city patronage comes in with consent, add the entry to `scripts/city-patrons.json` (key = file name in `web/data`), e.g. `{ "lissabon": { "name": "Alex", "since": "2027-01" } }`, then run `node scripts/build-city-pages.mjs`. When someone ends the patronage, delete the entry and regenerate.

## Releases (maintainers)

`node scripts/bump-version.mjs 0.5.1` sets the version in `package.json`, `extension/manifest.json`, `web/index.html` and `web/en.html`, and turns "Unveröffentlicht" in [CHANGELOG.md](CHANGELOG.md) into the new version (including `web/feed.xml`). Check the CHANGELOG section, commit, then tag (`git tag v0.5.1 && git push origin v0.5.1`). The release workflow builds the ZIP and creates a release as a **draft**; publish it by hand on GitHub. Builds between two releases carry `version_name` with the short commit SHA in the manifest. The tag must match the manifest version.

## Terms and data flow

- **Neighbourhood** (German "Viertel"): part of a city that the app scores by the places nearby (cafés, stops, parks …).
- **Type** ("Typ"): kind of trip, i.e. how places are weighted (e.g. quiet, nightlife).
- **Direct mode** ("Direkt-Modus"): the extension scores Airbnb pages from budget and wish chips alone, without the neighbourhood finder.
- **Pool**: listings from the search pages you open one after the other; they are ranked together (`extension/pool.js`).

Data flow: web app → `bridge.js` (only on the StayMatch site) → `chrome.storage.local` → `rank.js` in the extension. There is no server in between.

## Project structure and rules

No framework, no runtime dependencies, no server, no build step for users. Development dependencies only in `tests/`: `jsdom` for DOM tests, `axe-core` for accessibility, `esbuild` for the web build (`npm ci --prefix tests`; without jsdom `npm test` stops, `node --test` alone skips the DOM tests).

| Folder | Content |
|---|---|
| `shared/` | **Single source** for shared code: `core.js` (categories, types, distance, text normalisation, Overpass/Nominatim queries, decoding rows, detecting neighbourhoods, constants, domains), `i18n.js` (translation engine `t(key, vars)`; the German and English texts are in `extension/strings.js`) and `glossary.js` (terms of listings, multilingual). |
| `web/` | Static web app (Vercel uploads only this folder). `scoring.js` = neighbourhood scoring; neighbourhood finder in `app.js`. It has its own translation file `web/i18n.js`. |
| `extension/` | Chrome extension (MV3, loadable unpacked). Content scripts and their order: `extension/manifest.json`. |
| `scripts/` | `sync-core.mjs`, `prefetch-cities.mjs` + `city-data.mjs` + `areas-extra.json` + `check-data.mjs` (city data), `build-city-pages.mjs` (city pages DE/EN, overviews, sitemap), `build-web.mjs` (minified `dist/`), `build-feed.mjs` (Atom feed), `dev-server.mjs`, `vor-push.mjs` (`npm run vor-push`, checks before pushing), ZIP build, deploy. |
| `tests/` | `node --test tests/*.test.js` |

Rules:

1. **Change the core only in `shared/`.** `web/core.js`, `extension/core.js`, `extension/i18n.js` and `extension/glossary.js` are generated copies (header "GENERIERT … nicht bearbeiten"). They are committed because MV3 content scripts cannot use ES modules and Vercel uploads only `web/`.
2. **Then run `node scripts/sync-core.mjs`** and commit the copies. CI checks this with `node scripts/sync-core.mjs --check`.
3. **Classic scripts, order matters.** The order is in `web/app.html` (`core.js` first, `app.js` after it) and in `extension/manifest.json` (`core.js` first, `content-listing.js` last, it starts the router). All scripts share the global scope: declare every global name only once.
4. **Domains** (Airbnb pages, StayMatch origin) must be the same in `shared/core.js` and `extension/manifest.json`; a test checks that.
5. Before the pull request: `npm test && npm run check` (includes syntax, `sync-core --check`, city data and the ZIP build).
6. **Types:** the data shapes (listing, neighbourhood, trip) are in `types/staymatch.d.ts`; `parse.js`, `rank.js` and `bridge.js` refer to them with JSDoc. `npm run check:types` checks this, and so does CI.
