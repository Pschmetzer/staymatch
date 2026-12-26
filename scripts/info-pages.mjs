// Inhalte der statischen Info-Seiten (DE und EN). Gerendert von build-city-pages.mjs, das auch die Sitemap schreibt.
// body ist vertrauenswürdiges HTML aus dieser Datei (keine Fremddaten).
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
