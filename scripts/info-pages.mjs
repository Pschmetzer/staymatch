// Inhalte der statischen Info-Seiten (DE und EN). Gerendert von build-city-pages.mjs, das auch die Sitemap schreibt.
// body ist vertrauenswürdiges HTML aus dieser Datei (keine Fremddaten).
import { createRequire } from 'node:module';
import { COUNTRY, holidaysOf } from './holidays.mjs';

const require = createRequire(import.meta.url);
require('../extension/extras.js');
const { climateNeed } = globalThis.StayMatchExtras;

export const INFO_PAGES = [];

// R7-736: Werkzeugvergleich. Nur, was die Projekte selbst schreiben; Zitate wörtlich, Stand RETRIEVED.
const RETRIEVED = '2026-12-26';
const gh = p => `https://github.com/${p}`;
// [Name, Quelle, Kann (de), Kann (en), Zitat zu Daten oder null]
const TOOLS = [
  ['Enhanced Airbnb', 'ravenkls/enhanced-airbnb', 'Preise je Nacht, je Person und gesamt', 'Prices per night, per person and in total', 'No account, backend, analytics, or tracking. The extension reads prices locally and only stores your on/off preference and price display mode.'],
  ['airbnb-hider', 'mayurjobanputra/airbnb-hider-chrome-extension', 'Inserate ausblenden, Liste exportieren', 'Hide listings, export the list', 'Hidden listing IDs and title/price mappings are stored in chrome.storage.local'],
  ['airbnb-sorter', 'POF10/airbnb-sorter', 'Ganze Suche nach Preis oder Bewertung sortieren', 'Sort a whole search by price or rating', null],
  ['PawCheck', 'curdriceaurora/pawcheck', 'Hunderegeln auf Airbnb, Vrbo und Expedia', 'Dog policies on Airbnb, Vrbo and Expedia', 'It does not send browsing activity, personal data, or analytics to the developer.'],
  ['listing-hider', 'EirikMarquez/listing-hider', 'Inserate ausblenden und wiederherstellen', 'Hide and restore listings', 'Listing IDs are saved in Chrome\'s sync storage.'],
  ['Airbnb Price Per Person', 'ONDAAA/Airbnb-Price-Per-Person-Extension', 'Preis je Person in Suche und Karte', 'Price per person in search and on the map', 'The repository does not include any backend, analytics pipeline, or external data collection service.'],
  ['easy-rental-search', 'griffincockfoster56/easy-rental-search', 'Bildersuche, KI-Suche mit eigenem API-Schlüssel', 'Reverse image search, AI search with your own API key', 'Listing data only leaves your browser when you click a search link or run AI Deep Search'],
  ['StayTrue Total', 'yunitop/staytrue-total', 'Gesamtpreis und versteckte Gebühren (Airbnb, Agoda)', 'Real total and hidden fees (Airbnb, Agoda)', 'no stay data is ever sent to a server.'],
  ['AirWish-Ranker', 'ajspaghetti/AirWish-Ranker', 'Wunschliste bewerten und teilen', 'Rank and share a wishlist', 'The only other requests go to OpenStreetMap services (coordinates only) and Airbnb\'s photo server (for the page file).'],
];
const attr = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const toolRows = de => TOOLS.map(([name, repo, kannDe, kannEn, quote]) => `<tr><th scope="row"><a href="${gh(repo)}" rel="noopener">${name}</a></th><td>${de ? kannDe : kannEn}</td><td>${quote ? `<q lang="en">${attr(quote)}</q>` : (de ? 'In der README keine Aussage gefunden.' : 'No statement found in the README.')}</td></tr>`).join('\n');
const toolTable = de => `<div class="tw" tabindex="0" role="region" aria-label="${de ? 'Vergleichstabelle' : 'Comparison table'}"><table>
<tr><th scope="col">${de ? 'Erweiterung' : 'Extension'}</th><th scope="col">${de ? 'Was sie kann (laut Projekt)' : 'What it does (per the project)'}</th><th scope="col">${de ? 'Was sie laut eigener Angabe mit Daten macht' : 'What it says it does with data'}</th></tr>
<tr><th scope="row">StayMatch (${de ? 'von uns' : 'ours'})</th><td>${de ? 'Airbnb-Suche nach Budget, Wünschen und Bewertungen ordnen; Viertel-Finder' : 'Rank Airbnb searches by budget, wishes and ratings; neighborhood finder'}</td><td>${de ? 'Speichert lokal. „Nichts davon wird an uns oder Dritte gesendet“ (Plugin). Vorschaubilder lädt der Browser von Airbnb; der Viertel-Finder fragt Kartendienste von OpenStreetMap. <a href="/datenschutz">Datenschutz</a>' : 'Stores locally. The extension sends none of it to us or third parties. Preview images are loaded from Airbnb; the neighborhood finder queries OpenStreetMap services. <a href="/en/privacy">Privacy</a>'}</td></tr>
${toolRows(de)}
</table></div>`;
INFO_PAGES.push({
  de: { slug: 'werkzeugvergleich', title: 'Airbnb-Erweiterungen im Vergleich: Funktionen und Daten · StayMatch', h1: 'Erweiterungen für die Unterkunftssuche im Vergleich',
    desc: 'Quelloffene Browser-Erweiterungen für Airbnb und Co.: was sie können und was sie laut eigener Angabe mit Daten machen, mit Quellen.',
    body: `<p>Wir sind nicht neutral: StayMatch ist unser Projekt. Darum steht hier nur, was die Projekte selbst auf GitHub schreiben, mit Link. Wir haben weder ihren Code noch ihr Verhalten geprüft.</p>
<p class="stand">Stand: ${RETRIEVED.split('-').reverse().join('.')}. Die Auswahl sind quelloffene Projekte mit öffentlicher README, keine Rangfolge und nicht vollständig. Erweiterungen ohne öffentlichen Quelltext fehlen.</p>
${toolTable(true)}
<p>„Keine Aussage gefunden“ heißt nicht, dass Daten gesendet werden. Etwas falsch oder veraltet? <a href="https://github.com/Pschmetzer/staymatch/issues" rel="noopener">Sag es uns auf GitHub</a>.</p>` },
  en: { slug: 'compare-tools', title: 'Airbnb extensions compared: features and data · StayMatch', h1: 'Browser extensions for finding a place to stay, compared',
    desc: 'Open-source browser extensions for Airbnb and friends: what they do and what they say they do with data, with sources.',
    body: `<p>We are not neutral: StayMatch is our project. So this page only shows what the projects say themselves on GitHub, with a link. We have not audited their code or behaviour.</p>
<p class="stand">As of ${RETRIEVED}. The selection is open-source projects with a public README; it is not a ranking and not complete. Extensions without public source code are missing.</p>
${toolTable(false)}
<p>“No statement found” does not mean data is sent. Something wrong or outdated? <a href="https://github.com/Pschmetzer/staymatch/issues" rel="noopener">Tell us on GitHub</a>.</p>` },
});

// R7-737: Arbeitsblatt Maximin. Die Punktzahlen sind ausgedachte Übungszahlen. Die 60/40-Mischung entspricht dem Standard im Viertel-Finder.
const worksheet = de => {
  const names = de ? ['Altstadt', 'Hafenviertel', 'Univiertel', 'Parkviertel'] : ['Old town', 'Harbour', 'University quarter', 'Park quarter'];
  const pts = [[95, 90, 85, 20], [70, 65, 60, 55], [80, 75, 50, 45], [60, 85, 90, 35]];
  const head = `<tr><th scope="col">${de ? 'Viertel' : 'Area'}</th>${['Ali', 'Bea', 'Cem', 'Dana'].map(n => `<th scope="col">${n}</th>`).join('')}<th scope="col">${de ? 'Schnitt' : 'Mean'}</th><th scope="col">Minimum</th><th scope="col">Fairness</th></tr>`;
  const rows = names.map((n, i) => `<tr><th scope="row">${n}</th>${pts[i].map(v => `<td>${v}</td>`).join('')}<td></td><td></td><td></td></tr>`).join('');
  return `<div class="tw" tabindex="0" role="region" aria-label="${de ? 'Punktetabelle' : 'Score table'}"><table>${head}${rows}</table></div>`;
};
const lines = '<span class="write"></span><span class="write"></span>';
INFO_PAGES.push({
  de: { slug: 'arbeitsblatt-fairness', title: 'Arbeitsblatt Mathematik: Maximin am Beispiel Klassenfahrt · StayMatch', h1: 'Arbeitsblatt: Wohin auf Klassenfahrt?',
    desc: 'Kostenloses Arbeitsblatt für den Matheunterricht: Mittelwert, Minimum und Maximin am Beispiel Klassenfahrt, mit Lösungen.',
    body: `<p>Für etwa Klasse 7 bis 10, eine Stunde. Zum Ausdrucken (Strg+P bzw. ⌘P).</p>
<p>Name: <span class="write"></span></p>
<p>Vier aus eurer Klasse bewerten vier Stadtviertel für die Unterkunft, von 0 (schrecklich) bis 100 (perfekt). Die Zahlen sind ausgedacht.</p>
${worksheet(true)}
<h2>Aufgaben</h2>
<ol>
<li>Berechne für jedes Viertel den <b>Mittelwert</b>. Welches Viertel gewinnt?${lines}</li>
<li>Schreibe für jedes Viertel das <b>Minimum</b> auf: die Punkte der unzufriedensten Person. Wähle das Viertel mit dem größten Minimum (Regel <b>Maximin</b>). Welches ist es?${lines}</li>
<li>Die <b>Fairness-Wertung</b> mischt beides: F = 0,6 · Minimum + 0,4 · Mittelwert. Berechne F.${lines}</li>
<li>Die Mischung sei F = g · Minimum + (1 − g) · Mittelwert. Für welches g sind Altstadt und Hafenviertel gleich gut?${lines}</li>
<li>Diskutiert: Wann ist Maximin gerecht, wann nicht? Was passiert, wenn eine Person absichtlich überall 0 Punkte gibt?${lines}</li>
</ol>
<details><summary>Lösungen für Lehrkräfte</summary>
<ol>
<li>Altstadt 72,5 · Hafenviertel 62,5 · Univiertel 62,5 · Parkviertel 67,5. Es gewinnt die Altstadt.</li>
<li>Minima 20, 55, 45, 35. Maximin wählt das Hafenviertel.</li>
<li>F: Altstadt 41, Hafenviertel 58, Univiertel 52, Parkviertel 48. Hafenviertel.</li>
<li>72,5 − 52,5 g = 62,5 − 7,5 g, also g = 2/9 ≈ 0,22.</li>
<li>Maximin schützt die Schwächsten, gibt aber einer einzigen Person viel Macht. Wer überall 0 gibt, macht alle Minima gleich, dann entscheidet bei der Mischung nur noch der Mittelwert.</li>
</ol></details>
<p class="noprint">Selbst ausprobieren: Im <a href="/app">Viertel-Finder</a> könnt ihr eine Gruppe mit eigenen Wünschen anlegen und den Fairness-Regler verschieben.</p>` },
  en: { slug: 'worksheet-fairness', title: 'Maths worksheet: maximin with a class trip · StayMatch', h1: 'Worksheet: where should the class trip stay?',
    desc: 'Free maths worksheet: mean, minimum and maximin explained with a class trip, with solutions.',
    body: `<p>For ages of about 12 to 16, one lesson. Print it with Ctrl+P or ⌘P.</p>
<p>Name: <span class="write"></span></p>
<p>Four classmates rate four neighborhoods for your stay, from 0 (awful) to 100 (perfect). The numbers are made up.</p>
${worksheet(false)}
<h2>Tasks</h2>
<ol>
<li>Work out the <b>mean</b> for each area. Which area wins?${lines}</li>
<li>Write down the <b>minimum</b> for each area: the score of the least happy person. Pick the area with the largest minimum (the <b>maximin</b> rule). Which is it?${lines}</li>
<li>The <b>fairness score</b> mixes both: F = 0.6 · minimum + 0.4 · mean. Work out F.${lines}</li>
<li>Let F = g · minimum + (1 − g) · mean. For which g do the old town and the harbour score the same?${lines}</li>
<li>Discuss: when is maximin fair and when not? What happens if one person deliberately gives 0 everywhere?${lines}</li>
</ol>
<details><summary>Answers for teachers</summary>
<ol>
<li>Old town 72.5 · harbour 62.5 · university quarter 62.5 · park quarter 67.5. The old town wins.</li>
<li>Minima 20, 55, 45, 35. Maximin picks the harbour.</li>
<li>F: old town 41, harbour 58, university quarter 52, park quarter 48. Harbour.</li>
<li>72.5 − 52.5 g = 62.5 − 7.5 g, so g = 2/9 ≈ 0.22.</li>
<li>Maximin protects the worst off but gives a single person a lot of power. Someone giving 0 everywhere makes all minima equal, so in the mixed score only the mean decides.</li>
</ol></details>
<p class="noprint">Try it yourself: in the <a href="/en/app">neighborhood finder</a> you can set up a group with its own wishes and move the fairness slider.</p>` },
});

// R7-739: Reisezeit je Stadt aus der groben Klimatabelle des Plugins (extension/extras.js) und den Feiertagen (holidays.mjs)
export const HOLIDAY_YEAR = 2027;
const esc = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
export function seasonOf([lat, lon]) {
  const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const need = m => climateNeed(lat, lon, m);
  return { mild: all.filter(m => !need(m)), hot: all.filter(m => need(m) === 'ac'), cold: all.filter(m => need(m) === 'heating') };
}
const seasons = de => ({ cities }) => {
  const loc = de ? 'de-DE' : 'en-GB';
  const month = m => new Date(Date.UTC(2000, m - 1, 1)).toLocaleDateString(loc, { month: 'long', timeZone: 'UTC' });
  const day = t => new Date(t).toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const months = l => (l.length ? l.map(month).join(', ') : (de ? 'keine' : 'none'));
  const name = c => (de ? c.name : c.enName);
  const list = cities.slice().sort((a, b) => name(a).localeCompare(name(b), loc));
  const jump = `<ul class="jump noprint">${list.map(c => `<li><a href="#${c.slug}">${esc(name(c))}</a></li>`).join('')}</ul>`;
  return jump + list.map(c => {
    const s = seasonOf(c.center);
    return `<section aria-labelledby="${c.slug}"><h2 id="${c.slug}">${esc(name(c))}</h2>
<dl><dt>${de ? 'Angenehm (weder heiß noch kalt)' : 'Comfortable (neither hot nor cold)'}</dt><dd>${months(s.mild)}</dd>
<dt>${de ? 'Heiß (Klimaanlage wichtig)' : 'Hot (air conditioning matters)'}</dt><dd>${months(s.hot)}</dd>
<dt>${de ? 'Kalt (Heizung wichtig)' : 'Cold (heating matters)'}</dt><dd>${months(s.cold)}</dd>
${COUNTRY[c.slug] ? `<dt>${de ? `Feiertage ${HOLIDAY_YEAR}` : `Public holidays ${HOLIDAY_YEAR}`}</dt><dd>${holidaysOf(COUNTRY[c.slug], HOLIDAY_YEAR).map(day).join(' · ')}</dd>` : ''}</dl>
<p><a href="${de ? `/staedte/${c.slug}` : `/en/cities/${c.enSlug}`}">${de ? `Beste Viertel in ${esc(c.name)}` : `Best neighborhoods in ${esc(c.enName)}`}</a></p></section>`;
  }).join('\n');
};
INFO_PAGES.push({
  de: { slug: 'reisezeit', title: 'Beste Reisezeit je Stadt: Monate und Feiertage · StayMatch', h1: 'Beste Reisezeit je Stadt',
    desc: 'Wann ist es angenehm, heiß oder kalt? Grobe Monatsübersicht und landesweite Feiertage für die StayMatch-Städte.',
    intro: '<p>Grobe Richtwerte, keine Messdaten: heiß heißt Tageshöchstwerte im Mittel ab etwa 28 °C, kalt bis etwa 10 °C. Regen, Preise und Andrang sind nicht berücksichtigt. Die Feiertage sind die landesweiten (in Zürich die üblichen), ohne regionale und städtische; bitte vor der Reise amtlich prüfen. An Feiertagen haben Läden oft geschlossen.</p>',
    body: seasons(true) },
  en: { slug: 'when-to-go', title: 'Best time to visit by city: months and holidays · StayMatch', h1: 'Best time to visit, city by city',
    desc: 'When is it comfortable, hot or cold? A rough month overview and national public holidays for the StayMatch cities.',
    intro: '<p>Rough guide values, not measurements: hot means average daily highs from about 28 °C, cold up to about 10 °C. Rain, prices and crowds are not considered. Holidays are the national ones (in Zurich the usual ones), without regional and local days; please check official sources before you travel. Shops are often closed on holidays.</p>',
    body: seasons(false) },
});

// R7-740: Glossar. Bewusst allgemein formuliert (keine Schwellen und Prozentsätze, die Airbnb ändern kann).
// [Anker, Begriff de, Text de, Begriff en, Text en]
export const TERMS = [
  ['gaeste-favorit', 'Gäste-Favorit', 'Plakette von Airbnb für besonders gut bewertete Unterkünfte. Airbnb vergibt sie nach eigenen Kriterien; sie ist keine Prüfung durch Dritte.', 'Guest favourite', 'A badge Airbnb gives to especially well-rated places, by its own criteria. It is not an independent inspection.'],
  ['superhost', 'Superhost', 'Auszeichnung für Gastgeber, nicht für die einzelne Unterkunft. Sie hängt an Kriterien von Airbnb wie Bewertungen, Zahl der Aufenthalte, Antwortverhalten und Stornierungen.', 'Superhost', 'A distinction for the host, not for the single place. It depends on Airbnb’s criteria such as ratings, number of stays, responsiveness and cancellations.'],
  ['sofortbuchung', 'Sofortbuchung', 'Du buchst ohne vorherige Zusage des Gastgebers. Ohne Sofortbuchung stellst du eine Anfrage, die der Gastgeber annehmen oder ablehnen kann.', 'Instant Book', 'You book without the host approving first. Without it you send a request that the host can accept or decline.'],
  ['servicegebuehr', 'Servicegebühr', 'Gebühr, die Airbnb für die Vermittlung erhebt. Je nach Inserat zahlt sie der Gast sichtbar mit, oder sie ist beim Gastgeber abgezogen und steckt im Preis.', 'Service fee', 'The fee Airbnb charges for arranging the booking. Depending on the listing the guest pays it visibly, or it is taken from the host and is part of the price.'],
  ['reinigungsgebuehr', 'Reinigungsgebühr', 'Einmaliger Betrag des Gastgebers je Aufenthalt. Bei kurzen Aufenthalten hebt er den Preis je Nacht deutlich.', 'Cleaning fee', 'A one-off amount the host charges per stay. On short stays it raises the price per night noticeably.'],
  ['gesamtpreis', 'Gesamtpreis', 'Preis für den ganzen Aufenthalt samt Gebühren. Vergleiche Unterkünfte immer damit, nicht mit dem Preis je Nacht. Örtliche Abgaben wie eine Kurtaxe können zusätzlich anfallen.', 'Total price', 'The price for the whole stay including fees. Always compare places by this, not by the nightly price. Local charges such as a tourist tax may come on top.'],
  ['kaution', 'Kaution', 'Betrag zur Absicherung gegen Schäden, falls im Inserat genannt. Prüfe, wann und wie sie verlangt und zurückgegeben wird.', 'Security deposit', 'An amount to cover damage, if the listing mentions one. Check when and how it is charged and returned.'],
  ['stornierung', 'Stornierungsbedingungen', 'Regeln je Inserat, bis wann du wie viel zurückbekommst. Maßgeblich ist, was beim Buchen angezeigt wird.', 'Cancellation policy', 'Rules per listing on how much you get back until when. What is shown at booking is what counts.'],
  ['gewerblich', 'Gewerblicher Gastgeber', 'Airbnb kennzeichnet den Anbieter als Unternehmen oder Profi statt als Privatperson. Die Verbraucherrechte können sich dann unterscheiden.', 'Professional host', 'Airbnb marks the host as a business or professional rather than a private person. Consumer rights can then differ.'],
  ['bayes', 'Bayes-Sterne (StayMatch)', 'Kein Airbnb-Begriff: StayMatch zieht Bewertungen mit wenigen Stimmen Richtung Mittelwert, damit 5,0 bei 3 Bewertungen weniger zählt als 4,9 bei 300.', 'Bayesian stars (StayMatch)', 'Not an Airbnb term: StayMatch pulls ratings with few reviews towards the average, so that 5.0 from 3 reviews counts for less than 4.9 from 300.'],
];
const glossary = de => TERMS.map(([id, tDe, xDe, tEn, xEn]) => `<h2 id="${id}">${de ? tDe : tEn}</h2>\n<p>${de ? xDe : xEn}</p>`).join('\n');
const glossaryLd = (lang, url) => ({ '@context': 'https://schema.org', '@type': 'DefinedTermSet', '@id': url, url, inLanguage: lang,
  name: lang === 'de' ? 'Airbnb-Begriffe erklärt' : 'Airbnb terms explained',
  hasDefinedTerm: TERMS.map(([id, tDe, xDe, tEn, xEn]) => ({ '@type': 'DefinedTerm', '@id': `${url}#${id}`, url: `${url}#${id}`, name: lang === 'de' ? tDe : tEn, description: lang === 'de' ? xDe : xEn })) });
INFO_PAGES.push({
  de: { slug: 'glossar', title: 'Airbnb-Begriffe erklärt: Gäste-Favorit, Sofortbuchung, Servicegebühr · StayMatch', h1: 'Airbnb-Begriffe erklärt',
    desc: 'Was bedeuten Gäste-Favorit, Superhost, Sofortbuchung, Servicegebühr und Stornierungsbedingungen? Kurz erklärt.',
    intro: `<p>Kurze Erklärungen in eigenen Worten, Stand ${RETRIEVED.split('-').reverse().join('.')}. Airbnb kann Regeln ändern; maßgeblich sind die Airbnb-Hilfe und das, was beim Buchen angezeigt wird.</p>`,
    body: glossary(true) },
  en: { slug: 'glossary', title: 'Airbnb terms explained: guest favourite, Instant Book, service fee · StayMatch', h1: 'Airbnb terms explained',
    desc: 'What do guest favourite, Superhost, Instant Book, service fee and cancellation policy mean? Explained briefly.',
    intro: `<p>Short explanations in our own words, as of ${RETRIEVED}. Airbnb can change its rules; the Airbnb help centre and what is shown at booking are what count.</p>`,
    body: glossary(false) },
  ld: glossaryLd,
});

// R7-741: Checkliste vor der Buchung; die Fragen folgen den Prüfungen des Plugins (extension/extras.js, hints.js)
const QUESTIONS = [
  ['Betten', 'Hat jede Person einen eigenen Schlafplatz? Wie breit sind die Betten, und ist eines davon nur ein Schlafsofa?', 'Beds', 'Does everyone have their own place to sleep? How wide are the beds, and is one of them only a sofa bed?'],
  ['Gesamtpreis', 'Was kostet der Aufenthalt samt Reinigung, Servicegebühr und weiteren Gästen? Kommt vor Ort etwas dazu (Kurtaxe, Strom, Bettwäsche)?', 'Total price', 'What does the stay cost including cleaning, service fee and extra guests? Is anything added on site (tourist tax, power, linen)?'],
  ['Stornierung', 'Bis wann kannst du kostenlos absagen, und was bekommst du danach zurück?', 'Cancellation', 'Until when can you cancel for free, and what do you get back after that?'],
  ['Kaution', 'Wird eine Kaution verlangt? Wie viel, auf welchem Weg, und wann kommt sie zurück?', 'Deposit', 'Is there a deposit? How much, paid how, and when is it returned?'],
  ['Hausregeln', 'Passen Ruhezeiten, Besuch, Rauchen, Haustiere, Mindestalter und Aufgaben beim Auschecken zu euch?', 'House rules', 'Do quiet hours, visitors, smoking, pets, minimum age and check-out chores suit you?'],
  ['An- und Abreise', 'Wann und wie bekommst du den Schlüssel? Klappt das mit deiner Ankunftszeit?', 'Arrival and departure', 'When and how do you get the key? Does that work with your arrival time?'],
  ['Ausstattung', 'Steht alles Nötige ausdrücklich im Inserat: WLAN, Küche, Waschmaschine, Aufzug, Heizung oder Klimaanlage?', 'Amenities', 'Is everything you need stated explicitly: wifi, kitchen, washing machine, lift, heating or air conditioning?'],
  ['Lage und Lärm', 'Wie weit ist es zu Bahn und Zielen? Gibt es Hinweise auf Straße, Bars oder Baustellen?', 'Location and noise', 'How far is it to transit and your destinations? Are there hints of busy streets, bars or building work?'],
  ['Sicherheit', 'Werden Rauchmelder, CO-Melder, Feuerlöscher und Kameras im Außenbereich genannt?', 'Safety', 'Are smoke and CO alarms, a fire extinguisher and outdoor cameras mentioned?'],
  ['Bewertungen', 'Wie viele Bewertungen gibt es, wie neu sind sie, und was wird wiederholt bemängelt?', 'Reviews', 'How many reviews are there, how recent, and which complaints keep coming up?'],
];
const checklist = de => `<ol class="check">\n${QUESTIONS.map(([hd, qd, he, qe]) => `<li><label><input type="checkbox"><span><b>${de ? hd : he}:</b> ${de ? qd : qe}</span></label></li>`).join('\n')}\n</ol>`;
INFO_PAGES.push({
  de: { slug: 'checkliste', title: 'Checkliste vor der Buchung: 10 Fragen zum Ausdrucken · StayMatch', h1: 'Checkliste vor der Buchung',
    desc: 'Zehn Fragen vor der Buchung einer Ferienunterkunft: Betten, Gebühren, Storno, Hausregeln und mehr. Zum Ausdrucken.',
    intro: '<p>Zum Abhaken am Bildschirm oder auf Papier (Strg+P bzw. ⌘P). Die Haken werden nicht gespeichert.</p><p>Unterkunft: <span class="write"></span></p>',
    body: checklist(true) },
  en: { slug: 'checklist', title: 'Before you book: a printable checklist of 10 questions · StayMatch', h1: 'Before you book',
    desc: 'Ten questions before booking a holiday rental: beds, fees, cancellation, house rules and more. Printable.',
    intro: '<p>Tick on screen or on paper (Ctrl+P or ⌘P). Your ticks are not saved.</p><p>Place: <span class="write"></span></p>',
    body: checklist(false) },
});

// IDEEN 815: Erklärartikel zur Maximin-Idee. Beispielzahlen ausgedacht (dieselben wie im Arbeitsblatt); Regel wie groupScore in web/scoring.js.
const fairTable = de => {
  const cols = de ? ['Viertel', 'Ali', 'Bea', 'Cem', 'Dana', 'Schnitt', 'Schwächste Person', 'StayMatch (60/40)'] : ['Area', 'Ali', 'Bea', 'Cem', 'Dana', 'Mean', 'Least happy', 'StayMatch (60/40)'];
  const dec = v => (de ? String(v).replace('.', ',') : String(v));
  const rows = [[de ? 'Altstadt' : 'Old town', [95, 90, 85, 20]], [de ? 'Hafenviertel' : 'Harbour', [70, 65, 60, 55]]].map(([n, p]) => {
    const avg = p.reduce((a, b) => a + b, 0) / p.length, min = Math.min(...p);
    return `<tr><th scope="row">${n}</th>${p.map(v => `<td>${v}</td>`).join('')}<td>${dec(avg)}</td><td>${min}</td><td>${Math.round(0.6 * min + 0.4 * avg)}</td></tr>`;
  });
  return `<div class="tw" tabindex="0" role="region" aria-label="${de ? 'Beispiel mit zwei Vierteln' : 'Example with two areas'}"><table><tr>${cols.map(c => `<th scope="col">${c}</th>`).join('')}</tr>${rows.join('')}</table></div>`;
};
INFO_PAGES.push({
  de: { slug: 'mehrheit', title: 'Warum die Mehrheit nicht gewinnen sollte: Maximin für Gruppenreisen · StayMatch', h1: 'Warum die Mehrheit nicht gewinnen sollte',
    desc: 'Drei sind begeistert, eine Person leidet: Warum StayMatch bei Gruppen die unzufriedenste Person stärker zählt als den Durchschnitt, mit Rechenbeispiel.',
    body: `<p>Vier Leute, eine Unterkunft. Drei wollen ins Ausgehviertel, Dana will schlafen. Stimmt ihr ab, steht das Ergebnis fest, bevor Dana den Mund aufmacht: drei zu eins. Und bei der nächsten Frage wieder drei zu eins.</p>
<p>Beim Essen ist das verschmerzbar, beim Viertel nicht. Man wohnt dort jede Nacht, und wer überstimmt wurde, hat die ganze Reise etwas davon.</p>
<h2>Der Durchschnitt hilft nicht</h2>
<p>Besser als abstimmen klingt: Jede Person gibt jedem Viertel Punkte von 0 bis 100, das höchste Mittel gewinnt. Die Zahlen hier sind ausgedacht:</p>
${fairTable(true)}
<p>Nach dem Mittelwert gewinnt die Altstadt klar, obwohl Dana dort fast nichts hat. Drei hohe Werte gleichen einen sehr niedrigen aus. Der Durchschnitt fragt nicht, wer den Preis zahlt.</p>
<h2>Maximin: auf die schwächste Person schauen</h2>
<p>Die Maximin-Regel dreht die Frage um: Für jedes Viertel zählt zuerst der <em>kleinste</em> Wert, gewählt wird das Viertel, in dem dieser kleinste Wert am größten ist. Hier ist das das Hafenviertel. Niemand ist dort begeistert, aber alle können gut damit leben.</p>
<h2>Warum StayMatch nicht reines Maximin rechnet</h2>
<p>Reines Maximin hat eine Schwäche: Es gibt einer einzigen Person sehr viel Macht. Ob die anderen bei 56 oder bei 95 liegen, spielt keine Rolle mehr. Darum mischt der Viertel-Finder: 60 % zählt die unzufriedenste Person, 40 % der Durchschnitt. Ab zehn Reisenden nimmt er statt der einen das Mittel der zwei Schwächsten, damit nicht ein Ausreißer allein entscheidet. Den Anteil kannst du verschieben: ganz zum Durchschnitt oder ganz zur schwächsten Person.</p>
<h2>Was die Regel nicht kann</h2>
<p>Sie rechnet nur mit dem, was ihr eingebt. Wer alles zur Pflicht erklärt, verschiebt das Ergebnis zu sich. Und Punkte sind keine Gefühle: 55 heißt bei zwei Menschen nicht dasselbe. Die Zahl ersetzt das Gespräch nicht, aber sie zeigt, worüber ihr reden müsst: <em>Für wen wird es hier eng?</em></p>
<p><a href="/app">Mit eurer Gruppe ausprobieren</a> · <a href="/arbeitsblatt-fairness">Das Beispiel als Arbeitsblatt für den Unterricht</a></p>` },
  en: { slug: 'majority', title: 'Why the majority should not win: maximin for group trips · StayMatch', h1: 'Why the majority should not win',
    desc: 'Three are delighted, one suffers: why StayMatch counts the least happy person in a group more than the average, with a worked example.',
    body: `<p>Four people, one place to stay. Three want the nightlife quarter, Dana wants to sleep. Put it to a vote and the result is settled before Dana opens their mouth: three to one. The next question goes three to one as well.</p>
<p>That is bearable for dinner, not for the neighbourhood. You live there every night, and whoever was outvoted feels it for the whole trip.</p>
<h2>The average does not help</h2>
<p>Better than voting, it seems: everyone gives each area 0 to 100 points and the highest mean wins. The numbers here are made up:</p>
${fairTable(false)}
<p>By the mean, the old town wins clearly, although there is next to nothing in it for Dana. Three high values make up for one very low one. An average does not ask who pays the price.</p>
<h2>Maximin: look at the least happy person</h2>
<p>The maximin rule turns the question around: for each area the <em>smallest</em> value counts first, and you pick the area where that smallest value is largest. Here that is the harbour. Nobody is thrilled, but everyone can live with it.</p>
<h2>Why StayMatch does not use pure maximin</h2>
<p>Pure maximin has a weakness: it hands a single person a lot of power. Whether the others are at 56 or at 95 no longer matters. So the neighbourhood finder mixes: the least happy person counts for 60 %, the average for 40 %. From ten travellers on it takes the mean of the two weakest instead of the single one, so that one outlier does not decide alone. You can move that share: all the way to the average, or all the way to the least happy person.</p>
<h2>What the rule cannot do</h2>
<p>It only works with what you enter. Whoever declares everything a must pulls the result their way. And points are not feelings: 55 does not mean the same to two people. The number does not replace the conversation, but it shows what you need to talk about: <em>who gets a raw deal here?</em></p>
<p><a href="/en/app">Try it with your group</a> · <a href="/en/worksheet-fairness">The example as a classroom worksheet</a></p>` },
});
