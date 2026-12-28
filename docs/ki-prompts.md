# Was StayMatch Chromes KI fragt

Alle Prompts liegen offen in [`extension/prompts/`](../extension/prompts/). `extension/ai.js` führt sie aus und enthält selbst keinen Prompt-Text. Die Modelle laufen in Chrome auf dem Gerät.

| Datei | Wo | Schnittstelle | Eingabe | Was mit der Antwort geschieht |
|---|---|---|---|---|
| `pros-cons.js` | Vergleichstabelle | Prompt API (`LanguageModel`) | Zeilen der Tabelle für zwei Unterkünfte | Punkte ohne passende Zeile oder mit anderen Zahlen fallen weg |
| `reason-sentence.js` | Karte im Suchpanel | `Summarizer` | Gründe der Wertung | Antwort mit neuen Zahlen wird verworfen |
| `description-points.js` | Unterkunftsseite | `Summarizer` | Beschreibung (höchstens 6.000 Zeichen) | höchstens 3 Zeilen, Zahlen nur aus dem Text |
| `review-summary.js` | Unterkunftsseite | `Summarizer` | ab 3 gelesenen Bewertungen (höchstens 8.000 Zeichen) | höchstens 8 Zeilen, Zahlen nur aus den Bewertungen |
| `note-tags.js` | unter der Notiz | Prompt API | deine Notiz | Etikett erst nach deinem Klick |
| `warn-words.js` | Unterkunftsseite | Prompt API | gelesene Bewertungen (höchstens 6.000 Zeichen) | nur Wörter, die dort stehen und noch keinen Hinweis haben |
| `house-rules.js` | Unterkunftsseite | Prompt API | Hausregel-Text (höchstens 4.000 Zeichen) | Felder nur mit wörtlichem Zitat, als „KI-Vermutung“, ohne Einfluss auf die Punkte |
| `contradictions.js` | Unterkunftsseite | Prompt API | bis 20 gelesene Bewertungen (je 400 Zeichen) | Paare nur mit wörtlichen Zitaten aus zwei Bewertungen; keine Punkte |
| `ask-listing.js` | Unterkunftsseite | Prompt API | deine Frage und der Seitentext (Beschreibung, Hausregeln, Ausstattung, höchstens 8.000 Zeichen) | Antwort nur mit wörtlichem Zitat, sonst „steht nicht drin“ |
| `photo-check.js` | Unterkunftsseite | Prompt API (Bild-Eingabe) | höchstens 6 Fotos, eines je Anfrage | nur „auf Fotos gesehen“, nie „fehlt“ |
| `alt-text.js` | Suchpanel | Prompt API (Bild-Eingabe) | Titelbild der Top 3, eines je Anfrage | Alt-Text und Liste, gekennzeichnet als „automatisch erzeugt“, nicht gespeichert |

Auch die Website fragt das Modell: „Interessen in eigenen Worten“ (`interestPrompt` in [`web/scoring.js`](../web/scoring.js)) ordnet deinen Text den festen Kategorien zu.

`common.js` enthält Sprache, Modell-Optionen und die Prüfungen. Die Prüfungen fangen erfundene Zahlen ab, nicht jede falsche Aussage: darum steht unter jeder Antwort „kann Fehler enthalten“.

Tests mit Beispieltexten: [`tests/r7-ki-prompts.test.js`](../tests/r7-ki-prompts.test.js). Sie prüfen, was gefragt wird und wie Antworten gefiltert werden, nicht die Qualität eines echten Modells.
