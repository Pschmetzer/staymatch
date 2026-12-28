# Show HN: Entwurf

Noch nicht gepostet: Absenden tut die Inhaberin bzw. der Inhaber selbst, vom eigenen Konto. HN erwartet, dass man die ersten Stunden mitliest und antwortet.

Vorher prüfen: Die Website zeigt den aktuellen Stand, das Impressum ist ausgefüllt, das Plugin wurde auf echten Airbnb-Seiten ausprobiert. Solange es nicht im Chrome Web Store steht, muss der Satz zum Laden aus dem Quelltext stehen bleiben.

## Titel

    Show HN: StayMatch – picking a neighbourhood so the least happy friend still likes it

## URL

    https://staymatch.pro/en/app

Der Viertel-Finder läuft ohne Installation und ohne Konto, darum verlinkt der Beitrag ihn und nicht das Plugin.

## Erster Kommentar

> I built this because planning a group trip kept ending in "three against one" about where to stay.
>
> You enter a city and what each traveller cares about. StayMatch scores the neighbourhoods from OpenStreetMap data and, for a group, does not simply take the average: by default 60% of the score is the least happy person and 40% the mean (from ten people on, the two least happy). Example: scores of 95, 90, 85, 20 have a better mean than 70, 65, 60, 55, but the second area wins. The longer version, including what this rule gets wrong: https://staymatch.pro/en/majority
>
> What it is: a static web app with no account, and an optional Chrome extension that reads the Airbnb search page you already have open and shows a top 3 with reasons. The extension is not in the Chrome Web Store yet, so you have to load it unpacked from the source.
>
> What it does not do: no accounts, no ads, no paid ranking, no crawling of Airbnb. The neighbourhood finder does talk to OpenStreetMap services (Nominatim, Overpass) from your browser.
>
> Known limits: the data is only as good as OpenStreetMap in that city, "quiet" and price level are rough estimates, the extension supports Airbnb only and can break when Airbnb changes its pages.
>
> Code (MIT): https://github.com/Pschmetzer/staymatch
>
> I would love to hear where the scoring gives an obviously wrong answer for a city you know.

## Antworten, die man parat haben sollte

- **Why 60/40?** A choice, not a derivation. It is a slider in the app.
- **Why not pure maximin?** One person could decide everything; see the article.
- **Where does the data come from?** OpenStreetMap (ODbL). Some cities are prefetched, others are queried live.
- **Does the extension send anything?** No data of yours; it loads preview images from Airbnb. Details: https://staymatch.pro/en/privacy
