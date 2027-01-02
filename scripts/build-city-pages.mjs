#!/usr/bin/env node
// Erzeugt aus web/data/*.json statische Stadtseiten web/staedte/<stadt>.html (Top-Viertel je Reisetyp).
// Nutzt web/scoring.js und web/core.js, keine Abhängigkeiten, keine Fremdhosts.
// Aufruf: node scripts/build-city-pages.mjs [--check]   (--check: schreibt nichts, prüft nur, ob die Seiten aktuell sind)
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { INFO_PAGES } from './info-pages.mjs';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'web');
const C = require(path.join(web, 'core.js'));
require(path.join(web, 'scoring.js'));
const SM = globalThis.StayMatch;
// Öffentliche Adresse der Website
const BASE = 'https://staymatch.pro';

// Reisetypen: Schlüssel in core.js PRESETS, Überschrift, Kurzbeschreibung
const TYPES = [
  ['party', 'Party und Nachtleben', 'Viele Bars und Clubs in der Nähe, gute Anbindung.'],
  ['family', 'Familien', 'Ruhig, viel für Kinder, Parks und Einkaufen in Reichweite.'],
  ['chill', 'Ruhe und Erholung', 'Wenig Party, dafür Cafés, Grün und kurze Wege.'],
  ['sights', 'Sightseeing', 'Nah an Sehenswürdigkeiten, Bahn und Restaurants.'],
  ['foodie', 'Essen und Trinken', 'Die dichteste Auswahl an Restaurants und Imbissen (Cafés zählen hier nicht mit).'],
];
const TOP = 5;
// Beispielgruppe für „Beste Viertel für Gruppen“ (I-335): vier verschiedene Wünsche, gerechnet wie in der App
const GROUP = [['party', 'Party', 'Party'], ['chill', 'Ruhe', 'Quiet'], ['sights', 'Sightseeing', 'Sightseeing'], ['foodie', 'Essen', 'Food']];
// „Kurz und einfach“ (R7-742): kurze Sätze, Inhalt nur aus rankCity (Platz 1 je Reisetyp, Anzahl Viertel), nichts erfunden
export function simpleSection(name, r) {
  const items = TYPES.map(([key, label]) => r.top[key][0] ? `<li>Für ${esc(label)}: <b>${esc(r.top[key][0].a.name)}</b>.</li>` : '').filter(Boolean);
  return `<section class="simple" aria-labelledby="kurz"><h2 id="kurz">Kurz und einfach</h2>
<p>Wir haben ${r.areas} Viertel in ${esc(name)} verglichen. Nach unserer Rechnung passen diese am besten:</p>
<ul>
${items.join('\n')}
</ul>
<p>Die Punkte kommen aus Karten-Daten. Sie sagen nichts über Preise oder Unterkünfte.</p>
</section>`;
}
// legal.css wird lange gecacht; die Version im Link ändert sich mit dem Inhalt
const CSS_V = createHash('sha256').update(readFileSync(path.join(web, 'legal.css'))).digest('hex').slice(0, 8);

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slug = file => file.replace(/\.json$/, '');
// Rechenregeln wie in der App (web/app.js compute): Umkreis, Entfernung zum Zentrum, Abstand der Empfehlungen.
// Umkreis = Standard der App (C.RADIUS.area, 800 m), nicht C.autoRadius: die App stellt den Umkreis nicht automatisch um.
const RADIUS = C.RADIUS.area;
const MAX_CENTER_M = 6000; // Filter „Entfernung zum Zentrum“ der App, hier fest 6 km (Randsiedlungen sind keine Empfehlung für Städtereisen)
const MIN_DIST = Math.max(C.RADIUS.diverse, RADIUS * 1.5); // wie die App: keine zwei Empfehlungen als direkte Nachbarn
const fmtKm = m => (m / 1000).toFixed(1).replace('.', ',');
const fmtDate = ms => new Date(ms).toISOString().slice(0, 10);
// Deutsches Datum ausgeschrieben (R6-371), in HTML mit maschinenlesbarem <time datetime>
const DATE_DE = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const fmtDateDe = ms => DATE_DE.format(ms);
const timeDe = ms => `<time datetime="${fmtDate(ms)}">${fmtDateDe(ms)}</time>`;
// Airbnb-Suche für ein Viertel: gleicher Deep-Link wie die App (Kartenausschnitt um das Viertel, Radius wie die Wertung)
const airbnb = (a, city) => SM.airbnbUrl({ lat: a.lat, lon: a.lon, name: a.name, city, radius: RADIUS });

export function rankCity(d) {
  // Gleiche Logik wie die Web-App (shared/core.js, web/scoring.js): nur echte Viertel, Plätze zählen als Orte,
  // Viertel mit zu wenig Orten oder zu weit vom Zentrum fallen heraus, Empfehlungen mit Mindestabstand (pickDiverse)
  const { areas, raw } = C.splitRows(C.fileTags(d), SM.categoriesOf);
  const pois = SM.dedupePois(raw);
  const rows = C.fileTags(d).length, duplicates = raw.length - pois.length;
  SM.scoreAreas(areas, pois, RADIUS);
  SM.annotateCentre(areas, SM.fromFile(d).geo);
  const out = {};
  let eligible = 0;
  for (const [key] of TYPES) {
    const w = C.PRESETS[key].w, ppl = [{ name: key, type: key, w, veto: [] }];
    const { withData } = SM.eligibleAreas(areas, ppl, MAX_CENTER_M);
    eligible = Math.max(eligible, withData.length);
    const sorted = withData.map(a => ({ a, s: SM.personScore(a.norm, w) }))
      .sort((x, y) => y.s - x.s || x.a.name.localeCompare(y.a.name, 'de'));
    const picked = SM.pickDiverse(sorted.map(x => x.a), TOP, MIN_DIST);
    out[key] = picked.map(a => sorted.find(x => x.a === a));
  }
  const ppl = GROUP.map(([type]) => ({ name: type, type, w: C.PRESETS[type].w, veto: [] }));
  const mixed = SM.eligibleAreas(areas, ppl, MAX_CENTER_M).withData.map(a => ({ a, g: SM.groupScore(a.norm, ppl) }))
    .sort((x, y) => y.g.total - x.g.total || x.a.name.localeCompare(y.a.name, 'de'));
  const group = SM.pickDiverse(mixed.map(x => x.a), TOP, MIN_DIST).map(a => { const { g } = mixed.find(x => x.a === a); return { a, s: g.total, scores: g.scores }; });
  const cats = {};
  for (const p of pois) cats[p.cat] = (cats[p.cat] || 0) + 1;
  return { areas: areas.length, eligible, pois: pois.filter(p => p.cat !== 'lux').length, cats, radius: RADIUS, top: out, group, rows, duplicates };
}


// ---- Ausbau der Stadtseiten (R10): alles aus den Daten, nichts erfunden ----
const L10N = {
  de: {
    cat: { party: 'Bars und Pubs', clubs: 'Clubs', food: 'Restaurants und Imbisse', chill: 'Cafés, Parks und Gärten', sights: 'Sehenswürdigkeiten', transit: 'Haltestellen und Bahnhöfe', shop: 'Einkaufsorte', sport: 'Sportorte', kids: 'Spielplätze und Kinderorte', arts: 'Theater und Kinos', photo: 'Aussichtspunkte und Kunstwerke' },
    catUse: ['party', 'clubs', 'food', 'chill', 'sights', 'transit', 'kids'], km: v => fmtKm(v), and: ' und ',
  },
  en: {
    cat: { party: 'bars and pubs', clubs: 'clubs', food: 'restaurants and takeaways', chill: 'cafés, parks and gardens', sights: 'sights', transit: 'stops and stations', shop: 'shopping places', sport: 'sports places', kids: 'playgrounds and kids’ places', arts: 'theatres and cinemas', photo: 'viewpoints and artworks' },
    catUse: ['party', 'clubs', 'food', 'chill', 'sights', 'transit', 'kids'], km: v => fmtKmEn(v), and: ' and ',
  },
};
const EN_CAT = { daily: 'Everyday', clubs: 'Clubs', party: 'Bars', chill: 'Relax', sights: 'Sights', food: 'Food', transit: 'Transit', shop: 'Shopping', sport: 'Sport', kids: 'Kids', arts: 'Culture', photo: 'Photo spots' };
const nf = (n, lang) => n.toLocaleString(lang === 'de' ? 'de-DE' : 'en-US');
// Zahlen je Kategorie aus den Daten (dedupePois-Ergebnis)
function catList(r, lang) {
  const L = L10N[lang];
  return L.catUse.filter(k => r.cats[k]).map(k => `${nf(r.cats[k], lang)} ${L.cat[k]}`);
}
// Nachbarstädte: die drei Städte mit dem nächsten Zentrum (Luftlinie), nur aus den Datenzentren
function neighbours(key, ctx) {
  const me = (ctx.cities || []).find(c => c.slug === key);
  if (!me || !me.center) return [];
  return (ctx.cities || []).filter(c => c.slug !== key && c.center)
    .map(c => ({ c, km: Math.round(C.distM({ lat: me.center[0], lon: me.center[1] }, { lat: c.center[0], lon: c.center[1] }) / 1000) }))
    .sort((x, y) => x.km - y.km).slice(0, 3);
}
// Statisches SVG: Balken je Viertel (Punkte von 0 bis 100). Farben über CSS-Variablen der Seite, daher auch im Dunkelmodus lesbar.
function barsSvg(items, label) {
  const W = 560, LBL = 230, BAR = 250, ROW = 28, H = items.length * ROW + 8;
  const cut = t => (t.length > 30 ? t.slice(0, 29) + '…' : t);
  const rows = items.map(({ a, s }, i) => {
    const y = 4 + i * ROW, w = Math.max(2, Math.round(BAR * s / 100));
    return `<text class="sl" x="0" y="${y + 17}">${esc(cut(a.name))}</text><rect class="sb" x="${LBL}" y="${y + 4}" width="${w}" height="16" rx="4"/><text class="sv" x="${LBL + w + 6}" y="${y + 17}">${s}</text>`;
  }).join('');
  return `<svg class="bars" viewBox="0 0 ${W} ${H}" width="${W}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title>${rows}</svg>`;
}
// Rechenweg: Gewichte je Reisetyp stammen aus C.PRESETS, Zahlen aus den Konstanten dieser Datei
function weightsTable(lang) {
  const L = L10N[lang], types = lang === 'de' ? TYPES : TYPES_EN;
  const cats = Object.keys(C.CATEGORIES).filter(k => types.some(([ty]) => C.PRESETS[ty].w[k])); // „Alltag“ gehört zu keinem der gezeigten Typen
  const head = `<tr><th scope="col">${lang === 'de' ? 'Reisetyp' : 'Trip type'}</th>${cats.map(k => `<th scope="col">${esc(lang === 'de' ? C.CATEGORIES[k].label : EN_CAT[k])}</th>`).join('')}</tr>`;
  const body = types.map(([k, label]) => `<tr><th scope="row">${esc(label)}</th>${cats.map(c => `<td>${C.PRESETS[k].w[c] ?? 0}</td>`).join('')}</tr>`).join('');
  const cap = lang === 'de' ? 'Gewichte je Reisetyp (negativ = stört)' : 'Weights per trip type (negative = a drawback)';
  // fokussierbar, damit sich die breite Tabelle am Handy auch mit der Tastatur scrollen lässt
  return `<div class="tw" tabindex="0" role="region" aria-label="${cap}"><table><caption>${cap}</caption>${head}${body}</table></div>`;
}
const METHOD_CSS_V = createHash('sha256').update(readFileSync(path.join(web, 'methodik.css'))).digest('hex').slice(0, 8);
// Dataset-JSON-LD: bewusst ohne distribution/contentUrl, weil /data/ nicht in den Index soll (X-Robots-Tag in vercel.json); Lizenz und Quelle stehen drin
function datasetLd(d, name, url, lang, r) {
  return { '@type': 'Dataset', '@id': url + '#daten', name: lang === 'de' ? `Viertel-Wertungen ${name}` : `Neighborhood scores ${name}`,
    description: lang === 'de' ? `${r.areas} Viertel in ${name} mit Orten je Kategorie, bewertet für fünf Reisetypen. Grundlage: OpenStreetMap, Stand ${fmtDate(d.t)}.` : `${r.areas} neighborhoods in ${name} with places per category, scored for five trip types. Based on OpenStreetMap, as of ${fmtDate(d.t)}.`,
    url, inLanguage: lang, license: 'https://opendatacommons.org/licenses/odbl/1-0/', isAccessibleForFree: true,
    isBasedOn: 'https://www.openstreetmap.org/copyright', citation: d.attribution || '© OpenStreetMap-Mitwirkende', dateModified: fmtDate(d.t),
    spatialCoverage: { '@type': 'Place', name, geo: { '@type': 'GeoCoordinates', latitude: d.center[0], longitude: d.center[1] } },
    creator: { '@type': 'Organization', name: 'StayMatch', url: BASE } };
}

// Hinweise zur Viertel-Ebene je Stadt (OSM trägt je Stadt unterschiedlich feine Ebenen ein; siehe web/data/NOTICE.md)
const LEVEL_NOTES = {
  barcelona: 'Der Eixample ist in OpenStreetMap in mehrere Teilviertel zerlegt (Dreta, Antiga und Nova Esquerra); sie können nebeneinander in einer Liste stehen.',
  budapest: 'Ein großer Teil der Einträge sind Wohnsiedlungen (Lakótelep) und Stadtteile am Rand, die kaum Orte für Reisende haben.',
  lissabon: 'Lissabon ist in OpenStreetMap sehr fein in kleine Freguesias unterteilt; eine Gegend kann daher mehrfach auftauchen.',
};
// Anzeigenamen je Stadt aus scripts/cities.json (R6-475). Schlüssel = Dateiname in web/data.
export const CITIES = JSON.parse(readFileSync(path.join(root, 'scripts', 'cities.json'), 'utf8'));
// Städte, die noch nicht in scripts/cities.json stehen: Name und Adresse von Hand (Schlüssel = Dateiname in web/data)
const EN_EXTRA = {
  munchen: ['Munich', 'munich'], koln: ['Cologne', 'cologne'], sevilla: ['Seville', 'seville'], florenz: ['Florence', 'florence'], venedig: ['Venice', 'venice'],
  mailand: ['Milan', 'milan'], neapel: ['Naples', 'naples'], nizza: ['Nice', 'nice'], kopenhagen: ['Copenhagen', 'copenhagen'], krakau: ['Krakow', 'krakow'], athen: ['Athens', 'athens'], marrakesch: ['Marrakesh', 'marrakesh'],
};
// Englische Seiten: Name und Adresse, nur wo sie abweichen (die Daten selbst sind sprachneutral)
const fileName = n => n.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, '-');
export const EN = {
  ...EN_EXTRA,
  ...Object.fromEntries(Object.entries(CITIES)
    .filter(([key, c]) => c.name.en !== c.name.de || fileName(c.name.en) !== key)
    .map(([key, c]) => [key, [c.name.en, fileName(c.name.en)]])),
};
export const enName = (key, d) => (EN[key] ? EN[key][0] : d.city);
export const enSlug = key => (EN[key] ? EN[key][1] : key);
const enUrl = key => `${BASE}/en/cities/${enSlug(key)}`;
// Stadtbild für Vorschauen (og:image), falls vorhanden
const hasImage = key => existsSync(path.join(web, 'media', 'staedte', `${key}.webp`));
// R5-182: Vorschaukarte je Stadt und Sprache (scripts/og/build-city-og.mjs), sonst das Stadtbild, sonst das allgemeine Bild
const ogImage = (key, suffix = '') => existsSync(path.join(web, 'media', 'og', `${key}${suffix}.jpg`)) ? `${BASE}/media/og/${key}${suffix}.jpg`
  : hasImage(key) ? `${BASE}/media/staedte/${key}.webp` : `${BASE}/og${suffix}.jpg`;


// Antwortsatz direkt unter der Überschrift (R6-366): Platz 1 für Party; bei Gleichstand werden alle gleichauf genannt
export function answerText(name, r, lang) {
  const list = r.top.party;
  if (!list.length) return '';
  const names = list.filter(x => x.s === list[0].s).map(x => x.a.name), s = list[0].s, L = L10N[lang];
  const joined = names.length > 1 ? names.slice(0, -1).join(', ') + L.and + names[names.length - 1] : names[0];
  if (lang === 'de') return names.length > 1 ? `Für Party sind ${joined} in ${name} am besten bewertet, je ${s} von 100.` : `Für Party ist ${joined} in ${name} am besten bewertet, ${s} von 100.`;
  return names.length > 1 ? `For party and nightlife, ${joined} are the top-rated neighborhoods in ${name}, ${s} out of 100 each.` : `For party and nightlife, ${joined} is the top-rated neighborhood in ${name}, ${s} out of 100.`;
}
const answerHtml = (name, r, lang) => (r.top.party.length ? `\n<p class="antwort">${esc(answerText(name, r, lang))}</p>` : '');

// Stadtbild auf der Seite (R6-370): nur für Städte mit Bild in web/media/staedte/, in zwei Breiten
const heroHtml = (key, name, lang) => (hasImage(key) ? `\n<img class="hero" src="/media/staedte/${key}.webp" srcset="/media/staedte/${key}-340.webp 340w, /media/staedte/${key}.webp 680w" sizes="(max-width: 712px) calc(100vw - 32px), 680px" width="680" height="512" alt="${esc(lang === 'de' ? `Stimmungsbild ${name}` : `Illustrative view of ${name}`)}" fetchpriority="high" decoding="async">` : '');

// Steckbrief: nur Zahlen und Rangplätze aus rankCity
function steckbrief(name, r, lang) {
  const L = L10N[lang], list = catList(r, lang), top = k => r.top[k][0];
  const join = a => (a.length > 1 ? a.slice(0, -1).join(', ') + L.and + a[a.length - 1] : a[0] || '');
  const best = lang === 'de'
    ? [['party', 'Party'], ['family', 'Familien'], ['chill', 'Ruhe'], ['sights', 'Sightseeing'], ['foodie', 'Essen']]
    : [['party', 'party'], ['family', 'families'], ['chill', 'quiet'], ['sights', 'sightseeing'], ['foodie', 'food']];
  const picks = best.filter(([k]) => top(k)).map(([k, l]) => `${l}: ${top(k).a.name} (${top(k).s})`);
  const close = ['party', 'family', 'chill', 'sights', 'foodie'].filter(k => top(k)).map(k => top(k).a.centerDist);
  const nearest = close.length ? Math.min(...close) : null, farthest = close.length ? Math.max(...close) : null;
  if (lang === 'de') {
    return `${esc(name)} hat in den Daten ${r.areas} Viertel und ${nf(r.pois, 'de')} Orte, darunter ${esc(join(list))}. ${r.eligible} Viertel haben genug Orte und liegen höchstens ${MAX_CENTER_M / 1000} km vom Zentrum. Vorn liegen ${esc(join(picks))}.${nearest != null ? ` Die Spitzenreiter liegen ${fmtKm(nearest)} bis ${fmtKm(farthest)} km vom Zentrum entfernt.` : ''}`;
  }
  return `${esc(name)} has ${r.areas} neighborhoods and ${nf(r.pois, 'en')} places in the data, including ${esc(join(list))}. ${r.eligible} neighborhoods have enough places and lie within ${MAX_CENTER_M / 1000} km of the center. In front: ${esc(join(picks))}.${nearest != null ? ` The leaders are ${fmtKmEn(nearest)} to ${fmtKmEn(farthest)} km from the center.` : ''}`;
}
function nbHtml(key, ctx, lang) {
  const nb = neighbours(key, ctx);
  if (!nb.length) return '';
  const de = lang === 'de';
  return `<section id="nachbarn"><h2>${de ? 'Städte in der Nähe' : 'Nearby cities'}</h2>
<ul>${nb.map(({ c, km }) => `<li><a href="${de ? `/staedte/${c.slug}` : `/en/cities/${c.enSlug}`}">${esc(de ? c.name : c.enName)}</a> (${de ? `etwa ${km} km Luftlinie` : `about ${km} km as the crow flies`})</li>`).join('')}</ul>
<p>${de ? '<a href="/vergleich">Städte vergleichen</a>: welche Stadt passt zu deiner Gruppe?' : '<a href="/en/compare">Compare cities</a>: which city fits your group?'}</p></section>`;
}

// Gruppen-Rangliste (I-335): Gruppenwert und die Werte der vier Beispielpersonen
export function groupSection(name, r, lang) {
  if (!r.group.length) return '';
  const de = lang === 'de', title = de ? `Beste Viertel in ${name} für Gruppen` : `Best neighborhoods in ${name} for groups`;
  const who = s => GROUP.map(([, deL, enL], i) => `${de ? deL : enL} ${s[i]}`).join(' · ');
  return `<section id="gruppen">
<h2>${esc(title)}</h2>
<p>${de ? 'Beispiel: vier Leute mit verschiedenen Wünschen (Party, Ruhe, Sightseeing, Essen). Der Gruppenwert rechnet wie der Viertel-Finder: 60 % zählt, wie zufrieden die unzufriedensten sind, 40 % der Durchschnitt.'
    : 'Example: four people who want different things (party, quiet, sightseeing, food). The group score works like the neighborhood finder: 60% is how happy the least happy are, 40% is the average.'}</p>
${barsSvg(r.group, `${title}: ${r.group.map(({ a, s }) => `${a.name} ${s}`).join(', ')}`)}
<ol>
${r.group.map(({ a, s, scores }) => `<li><b>${esc(a.name)}</b> <span class="pts">${s} ${de ? 'von' : 'of'} 100 · ${who(scores)}</span></li>`).join('\n')}
</ol>
</section>`;
}
const groupLd = (name, r, lang) => r.group.length ? [{ '@type': 'ItemList', name: lang === 'de' ? `Beste Viertel in ${name} für Gruppen` : `Best neighborhoods in ${name} for groups`, itemListOrder: 'https://schema.org/ItemListOrderDescending', numberOfItems: r.group.length,
  itemListElement: r.group.map(({ a }, i) => ({ '@type': 'ListItem', position: i + 1, name: a.name })) }] : [];

// B10: Daten-Transparenz je Stadt. Verworfene Zeilen stehen erst in Dateien, die nach Einführung des Felds „dropped“ geholt wurden.
export function transparency(d, r, lang) {
  const de = lang === 'de', x = d.dropped;
  const lost = x ? (de ? `${nf(x.columns, lang)} mit falscher Spaltenzahl, ${nf(x.empty, lang)} ohne Viertel oder Kategorie, ${nf(x.outside, lang)} außerhalb des Suchgebiets`
    : `${nf(x.columns, lang)} with the wrong number of columns, ${nf(x.empty, lang)} without a neighborhood or category, ${nf(x.outside, lang)} outside the search area`)
    : (de ? 'beim Abruf dieser Datei nicht festgehalten' : 'not recorded when this file was downloaded');
  const rows = [
    [de ? 'Quelle' : 'Source', `OpenStreetMap${d.source ? ` (Overpass-API, ${d.source})` : ''}`],
    [de ? 'Abrufdatum' : 'Retrieved', de ? fmtDateDe(d.t) : fmtDate(d.t)],
    [de ? 'Zeilen in der Datendatei' : 'Rows in the data file', nf(r.rows, lang)],
    [de ? 'Beim Abruf verworfene Zeilen' : 'Rows discarded on download', lost],
    [de ? 'Doppelte Orts-Einträge, beim Werten entfernt' : 'Duplicate place entries removed for scoring', nf(r.duplicates, lang)],
  ];
  return `<div class="tw" tabindex="0" role="region" aria-label="${de ? 'Woher die Zahlen kommen' : 'Where the numbers come from'}"><table><caption>${de ? 'Woher die Zahlen kommen' : 'Where the numbers come from'}</caption>${rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${esc(v)}</td></tr>`).join('')}</table></div>`;
}

// Häufige Fragen: sichtbar auf der Seite und als FAQPage-JSON-LD, Antworten nur aus rankCity.
// Für Paare gibt es keine eigene Gewichtung; die Antwort sagt das und nennt die Wertung, auf die sie sich stützt.
export function faqList(name, r, lang) {
  const de = lang === 'de', top = k => r.top[k][0];
  const who = k => `${top(k).a.name} (${top(k).s} ${de ? 'von 100' : 'of 100'})`;
  return (de ? [
    ['chill', `Welches Viertel in ${name} passt für Paare?`, () => `Eine eigene Wertung für Paare gibt es nicht. Wer es ruhig mag, findet in der Wertung „Ruhe und Erholung“ dieses Viertel vorn: ${who('chill')}.`],
    ['family', `Welches Viertel in ${name} passt für Familien?`, () => `Vorn liegt ${who('family')}. Bewertet werden Ruhe, Angebote für Kinder, Parks und Einkaufen.`],
    ['party', `Welches Viertel in ${name} passt zum Feiern?`, () => `Vorn liegt ${who('party')}. Bewertet werden vor allem Bars und Clubs sowie die Anbindung.`],
  ] : [
    ['chill', `Which neighborhood in ${name} suits couples?`, () => `There is no separate score for couples. If you like it quiet, this one leads the “quiet and relaxation” score: ${who('chill')}.`],
    ['family', `Which neighborhood in ${name} suits families?`, () => `${who('family')} comes first. The score looks at quiet, places for kids, parks and shopping.`],
    ['party', `Which neighborhood in ${name} is best for going out?`, () => `${who('party')} comes first. The score looks mainly at bars and clubs and at transport links.`],
  ]).filter(([k]) => top(k)).map(([, q, a]) => ({ q, a: a() }));
}
const faqHtml = (list, lang) => `<section id="faq"><h2>${lang === 'de' ? 'Häufige Fragen' : 'Frequently asked questions'}</h2>
${list.map(({ q, a }) => `<h3>${esc(q)}</h3>\n<p>${esc(a)}</p>`).join('\n')}
</section>`;
const faqLd = (list, url) => ({ '@type': 'FAQPage', '@id': url + '#faq', mainEntity: list.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
const appLd = lang => ({ '@type': 'WebApplication', name: lang === 'de' ? 'StayMatch Viertel-Finder' : 'StayMatch neighborhood finder', url: `${BASE}${lang === 'de' ? '' : '/en'}/app`, inLanguage: lang, applicationCategory: 'TravelApplication', operatingSystem: 'Web', offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' } });

// Suchmaschinen schneiden Beschreibungen nach etwa 160 Zeichen ab (R6-490): erst die Frage weglassen (steht im Titel), dann Viertel von hinten
function fitDesc(question, picks, tail) {
  const make = (q, n) => `${q}${picks.slice(0, n).join(', ')}. ${tail}`;
  const tries = [make(question, picks.length), ...picks.map((_, i) => make('', picks.length - i))];
  return tries.find(t => t.length <= 160) || tail;
}

// Kopf wie auf der Startseite: Skip-Link, Kopfzeile mit Logo, Hauptnavigation
const siteHead = lang => {
  const de = lang === 'de';
  return `<a class="skip" href="#inhalt">${de ? 'Zum Inhalt springen' : 'Skip to content'}</a>
<header class="site"><nav aria-label="${de ? 'Hauptnavigation' : 'Main navigation'}"><a class="logo" href="${de ? '/' : '/en'}"><i><svg viewBox="0 0 24 24" width="18" height="18" fill="#fff" aria-hidden="true"><path d="M12 3 2 11h3v9h5v-6h4v6h5v-9h3z"/></svg></i>StayMatch</a><ul><li><a href="${de ? '/app' : '/en/app'}">${de ? 'Viertel-Finder' : 'Neighborhood finder'}</a></li><li><a href="${de ? '/staedte' : '/en/cities'}">${de ? 'Städte' : 'Cities'}</a></li></ul></nav></header>`;
};

// Stadt-Patenschaften (R7-733): scripts/city-patrons.json, { "<stadt>": { "name": "…", "since": "JJJJ-MM" } }.
// Eintragen nur mit Einverständnis aus dem Issue „Stadt-Patenschaft“.
const PATRONS = JSON.parse(readFileSync(path.join(root, 'scripts', 'city-patrons.json'), 'utf8'));
const PATRON_URL = 'https://github.com/Pschmetzer/staymatch/issues/new?template=stadt-pate.yml';
function patronHtml(key, name, ctx, lang) {
  const p = (ctx.patrons || PATRONS)[key], de = lang === 'de';
  if (p) {
    const [y, m] = p.since.split('-');
    return `<p id="pate">${de ? `Die Daten zu ${esc(name)} prüft ehrenamtlich <b>${esc(p.name)}</b> (Patenschaft seit ${m}.${y}).` : `<b>${esc(p.name)}</b> volunteers to check the data for ${esc(name)} (since ${y}-${m}).`}</p>`;
  }
  return `<p id="pate">${de ? `Du kennst ${esc(name)} gut? <a href="${PATRON_URL}" rel="noopener">Stadt-Patenschaft übernehmen</a>: Daten prüfen und mit Namen auf dieser Seite stehen.` : `Know ${esc(name)} well? <a href="${PATRON_URL}" rel="noopener" hreflang="de">Become its city patron (form in German)</a>: check the data and have your name on this page.`}</p>`;
}

// ctx.cities: alle Stadtseiten [{ slug, name }] für die Querverlinkung
export function renderPage(file, d, ctx = {}) {
  const key = slug(file), name = d.city, url = `${BASE}/staedte/${key}`;
  const r = rankCity(d);
  const date = fmtDate(d.t), dateDe = fmtDateDe(d.t);
  const title = `Wo übernachten in ${name}? Beste Viertel · StayMatch`;
  const picks = [['party', 'Party'], ['family', 'Familien'], ['chill', 'Ruhe']].filter(([k]) => r.top[k][0]).map(([k, l]) => `${l}: ${r.top[k][0].a.name}`);
  const desc = fitDesc(`Wo übernachten in ${name}? `, picks, `${r.eligible} Viertel aus OpenStreetMap-Daten verglichen, Stand ${dateDe}.`);
  const appUrl = `/app?c=${encodeURIComponent(name)}`;
  const img = ogImage(key);
  const others = (ctx.cities || []).filter(c => c.slug !== key);
  const sections = TYPES.map(([k, label, text]) => `<section id="${k}">
<h2>${esc(label)}</h2>
<p>${esc(text)}</p>
${barsSvg(r.top[k], `${label}: ${r.top[k].map(({ a, s }) => `${a.name} ${s}`).join(', ')}`)}
<ol>
${r.top[k].map(({ a, s }) => `<li><b>${esc(a.name)}</b> <span class="pts">${s} von 100 · ${fmtKm(a.centerDist)} km zum Zentrum</span> <a class="bnb" href="${esc(airbnb(a, name))}" target="_blank" rel="noopener">Unterkünfte auf Airbnb <span aria-hidden="true">↗</span></a></li>`).join('\n')}
</ol>
</section>`).join('\n');
  const faq = faqList(name, r, 'de');
  const jsonLd = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'StayMatch', item: `${BASE}/` },
      { '@type': 'ListItem', position: 2, name: 'Städte', item: `${BASE}/staedte` },
      { '@type': 'ListItem', position: 3, name, item: url }] },
    { '@type': 'WebPage', '@id': url, url, name: title, inLanguage: 'de', dateModified: date },
    datasetLd(d, name, url, 'de', r),
    faqLd(faq, url),
    appLd('de'),
    ...groupLd(name, r, 'de'),
    ...TYPES.map(([k, label]) => ({ '@type': 'ItemList', name: `Beste Viertel in ${name} für ${label}`, itemListOrder: 'https://schema.org/ItemListOrderDescending', numberOfItems: r.top[k].length,
      itemListElement: r.top[k].map(({ a }, i) => ({ '@type': 'ListItem', position: i + 1, name: a.name })) })),
  ] };
  const ld = JSON.stringify(jsonLd).replace(/</g, '\\u003c');
  const ctaTop = `<p class="ctas"><a class="cta" href="${esc(appUrl)}">Eigene Gruppe in ${esc(name)} vergleichen</a></p>`;
  const note = (LEVEL_NOTES[key] ? ` ${esc(LEVEL_NOTES[key])}` : '') + (d.reduced && d.reduced.includes('unnamedGarden') ? ' Unbenannte Gärten (meist private) sind in den Daten dieser Stadt nicht enthalten.' : '');
  return `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="de" href="${url}">
<link rel="alternate" hreflang="en" href="${enUrl(key)}">
<link rel="alternate" hreflang="x-default" href="${url}">
<meta property="og:type" content="article"><meta property="og:site_name" content="StayMatch"><meta property="og:locale" content="de_DE">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${img}"><meta property="og:image:alt" content="${esc(name)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#fbfaf8">
<link rel="preload" href="/fonts/inter-4.001-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/legal.css?v=${CSS_V}">
<script src="/theme-legal.js"></script>
<script type="application/ld+json">${ld}</script>
</head><body class="stadt" data-city="${esc(name)}">
${siteHead('de')}
<main id="inhalt">
<nav class="crumbs" aria-label="Brotkrümel"><a href="/">StayMatch</a> › <a href="/staedte">Städte</a> › <span aria-current="page">${esc(name)}</span></nav>
<h1>Wo übernachten in ${esc(name)}? Beste Viertel</h1>${answerHtml(name, r, 'de')}${heroHtml(key, name, 'de')}
<p class="stand">Stand der Daten: ${timeDe(d.t)}. Bewertet werden Bars, Restaurants, Sehenswürdigkeiten, Bahnhöfe, Parks und mehr im Umkreis von ${r.radius} m um jedes Viertel (${r.areas} Viertel in den Daten, ${r.eligible} davon mit genug Orten und höchstens ${MAX_CENTER_M / 1000} km vom Zentrum; ${r.pois} Orte).</p>
<p class="stand">Punkte von 0 bis 100: 100 hieße, dass ein Viertel in allen für diesen Reisetyp wichtigen Kategorien die dichteste Auswahl der Stadt hat (beim ÖPNV: eine Station in höchstens 300 m). <a href="#gerechnet">So wurde gerechnet</a></p>
<section id="steckbrief"><h2>${esc(name)} im Überblick</h2>
<p>${steckbrief(name, r, 'de')}</p></section>
${ctaTop}
<ul class="jump" aria-label="Sprungmarken"><li><a href="#kurz">Kurz und einfach</a></li><li><a href="#gruppen">Für Gruppen</a></li>${TYPES.map(([k, label]) => `<li><a href="#${k}">${esc(label)}</a></li>`).join('')}<li><a href="#gerechnet">So wurde gerechnet</a></li><li><a href="#daten">Datenquelle</a></li><li><a href="#staedte">Weitere Städte</a></li></ul>
${simpleSection(name, r)}
${groupSection(name, r, 'de')}
${sections}
${faqHtml(faq, 'de')}
<p><a href="/reisezeit#${key}">Beste Reisezeit und Feiertage für ${esc(name)}</a></p>
<p class="ctas"><a class="cta" href="${esc(appUrl)}">Eigene Gruppe in ${esc(name)} vergleichen</a><a class="cta alt" href="/#plugin">Unterkünfte dort bewerten: Plugin holen</a></p>
<section id="gerechnet"><h2>So wurde gerechnet</h2>
<ol>
<li>Daten: OpenStreetMap, abgerufen am ${timeDe(d.t)}${d.source ? ` über die Overpass-API (${esc(d.source)})` : ''}; ${nf(r.pois, 'de')} Orte nach dem Entfernen von Dubletten.</li>
<li>Viertel: Einträge, die in OpenStreetMap als Stadtteil, Quartier oder Nachbarschaft stehen (${r.areas} in dieser Stadt).</li>
<li>Zählen: Für jedes Viertel zählen die Orte je Kategorie im Umkreis von ${r.radius} m. Fast Food zählt nur zu einem Drittel wie ein Restaurant.</li>
<li>Gewichten: Jeder Reisetyp gewichtet die Kategorien anders (Tabelle). Das Ergebnis wird auf 0 bis 100 umgerechnet, bezogen auf die dichteste Auswahl der Stadt. Beim ÖPNV zählt nicht die Anzahl, sondern der Weg zur nächsten Station: voll bis 300 m, null ab 1200 m.</li>
<li>Filtern: Viertel mit zu wenig Orten und Viertel weiter als ${MAX_CENTER_M / 1000} km vom Zentrum fallen heraus (${r.eligible} bleiben). Zwei Empfehlungen liegen mindestens ${fmtKm(MIN_DIST)} km auseinander.</li>
</ol>
${weightsTable('de')}
<p>Dieselbe Rechnung nutzt der <a href="/app?c=${encodeURIComponent(name)}">Viertel-Finder</a>; mit Gruppe und eigenen Wünschen. Mehrere Städte nebeneinander: <a href="/vergleich">Städte vergleichen</a>. Alle Regeln und Gewichte: <a href="/methodik">Methodik</a>.</p></section>
<section id="daten"><h2>Datenquelle und Grenzen</h2>
<p>Quelle: © OpenStreetMap-Mitwirkende (ODbL 1.0), abgerufen am ${timeDe(d.t)}${d.source ? ` über die Overpass-API (${esc(d.source)})` : ''}. Als Viertel zählt, was in OpenStreetMap als Stadtteil, Quartier oder Nachbarschaft eingetragen ist; wie fein das unterteilt ist, unterscheidet sich je Stadt.${note}</p>
${transparency(d, r, 'de')}
${patronHtml(key, name, ctx, 'de')}</section>
${nbHtml(key, ctx, 'de')}
<nav id="staedte" aria-label="Weitere Städte"><h2>Weitere Städte</h2>
<p><a href="/staedte">Alle Städte im Überblick</a></p>
<ul class="jump">${others.map(c => `<li><a href="/staedte/${c.slug}">${esc(c.name)}</a></li>`).join('')}</ul></nav>
</main>
<footer>
<p>Daten: © OpenStreetMap-Mitwirkende, <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">Open Database License (ODbL) 1.0</a>, <a href="https://www.openstreetmap.org/copyright" rel="noopener">Quelle</a>.</p>
<p>Die Werte sind eine Schätzung aus Kartendaten, keine Preise und keine Bewertungen. Nicht mit Airbnb verbunden; Airbnb ist eine Marke der Airbnb, Inc., Chrome eine Marke der Google LLC.</p>
<ul class="nav"><li><a href="/">Startseite</a></li><li><a href="/datenschutz">Datenschutz</a></li><li><a href="/impressum">Impressum</a></li><li><a href="/barrierefreiheit">Barrierefreiheit</a></li></ul>
</footer>
<aside class="sticky" aria-label="Gruppe vergleichen"><a class="cta" href="${esc(appUrl)}">Gruppe in ${esc(name)} vergleichen</a></aside>
<script src="/stadt-share.js" defer></script>
</body></html>
`;
}

// Englische Stadtseite web/en/cities/<slug>.html (gleiche Daten und Rangfolge wie die deutsche Seite)
const TYPES_EN = [
  ['party', 'Party and nightlife', 'Lots of bars and clubs nearby, good transport links.'],
  ['family', 'Families', 'Quiet, plenty for kids, parks and shopping within reach.'],
  ['chill', 'Quiet and relaxation', 'Little partying, but cafés, green space and short distances.'],
  ['sights', 'Sightseeing', 'Close to sights, rail and restaurants.'],
  ['foodie', 'Food and drink', 'The densest choice of restaurants and takeaways (cafés do not count here).'],
];
const fmtKmEn = m => (m / 1000).toFixed(1);
export function renderPageEn(file, d, ctx = {}) {
  const key = slug(file), name = enName(key, d), url = enUrl(key), deUrl = `${BASE}/staedte/${key}`;
  const r = rankCity(d);
  const date = fmtDate(d.t);
  const title = `Where to stay in ${name}? Best neighborhoods · StayMatch`;
  const picks = [['party', 'Party'], ['family', 'Families'], ['chill', 'Quiet']].filter(([k]) => r.top[k][0]).map(([k, l]) => `${l}: ${r.top[k][0].a.name}`);
  const desc = fitDesc(`Where to stay in ${name}? `, picks, `${r.eligible} neighborhoods compared from OpenStreetMap data, as of ${date}.`);
  const appUrl = `/en/app?c=${encodeURIComponent(name)}`;
  const img = ogImage(key, '-en');
  const others = (ctx.cities || []).filter(c => c.slug !== key);
  const sections = TYPES_EN.map(([k, label, text]) => `<section id="${k}">
<h2>${esc(label)}</h2>
<p>${esc(text)}</p>
${barsSvg(r.top[k], `${label}: ${r.top[k].map(({ a, s }) => `${a.name} ${s}`).join(', ')}`)}
<ol>
${r.top[k].map(({ a, s }) => `<li><b>${esc(a.name)}</b> <span class="pts">${s} of 100 · ${fmtKmEn(a.centerDist)} km to the center</span> <a class="bnb" href="${esc(airbnb(a, name))}" target="_blank" rel="noopener">Stays on Airbnb <span aria-hidden="true">↗</span></a></li>`).join('\n')}
</ol>
</section>`).join('\n');
  const simple = TYPES_EN.map(([k, label]) => r.top[k][0] ? `<li>For ${esc(label.toLowerCase())}: <b>${esc(r.top[k][0].a.name)}</b>.</li>` : '').filter(Boolean).join('\n');
  const faq = faqList(name, r, 'en');
  const jsonLd = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'StayMatch', item: `${BASE}/en` },
      { '@type': 'ListItem', position: 2, name: 'Cities', item: `${BASE}/en/cities` },
      { '@type': 'ListItem', position: 3, name, item: url }] },
    { '@type': 'WebPage', '@id': url, url, name: title, inLanguage: 'en', dateModified: date },
    datasetLd(d, name, url, 'en', r),
    faqLd(faq, url),
    appLd('en'),
    ...groupLd(name, r, 'en'),
    ...TYPES_EN.map(([k, label]) => ({ '@type': 'ItemList', name: `Best neighborhoods in ${name} for ${label.toLowerCase()}`, itemListOrder: 'https://schema.org/ItemListOrderDescending', numberOfItems: r.top[k].length,
      itemListElement: r.top[k].map(({ a }, i) => ({ '@type': 'ListItem', position: i + 1, name: a.name })) })),
  ] };
  const ld = JSON.stringify(jsonLd).replace(/</g, '\\u003c');
  const cta = `<p class="ctas"><a class="cta" href="${esc(appUrl)}">Compare your own group in ${esc(name)}</a></p>`;
  const reduced = d.reduced && d.reduced.includes('unnamedGarden') ? ' Unnamed gardens (mostly private ones) are not part of this city’s data.' : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="en" href="${url}">
<link rel="alternate" hreflang="de" href="${deUrl}">
<link rel="alternate" hreflang="x-default" href="${deUrl}">
<meta property="og:type" content="article"><meta property="og:site_name" content="StayMatch"><meta property="og:locale" content="en_US">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${img}"><meta property="og:image:alt" content="${esc(name)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#fbfaf8">
<link rel="preload" href="/fonts/inter-4.001-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/legal.css?v=${CSS_V}">
<script src="/theme-legal.js"></script>
<script type="application/ld+json">${ld}</script>
</head><body class="stadt" data-city="${esc(name)}">
${siteHead('en')}
<main id="inhalt">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/en">StayMatch</a> › <a href="/en/cities">Cities</a> › <span aria-current="page">${esc(name)}</span></nav>
<h1>Where to stay in ${esc(name)}? Best neighborhoods</h1>${answerHtml(name, r, 'en')}${heroHtml(key, name, 'en')}
<p class="stand">Data from ${date}. We score bars, restaurants, sights, stations, parks and more within ${r.radius} m of each neighborhood (${r.areas} neighborhoods in the data, ${r.eligible} of them with enough places and at most ${MAX_CENTER_M / 1000} km from the center; ${r.pois} places).</p>
<p class="stand">Points from 0 to 100: 100 would mean a neighborhood has the densest choice in the city in every category that matters for this kind of trip (for public transport: a station within 300 m). <a href="#gerechnet">How this was calculated</a></p>
<section id="steckbrief"><h2>${esc(name)} at a glance</h2>
<p>${steckbrief(name, r, 'en')}</p></section>
${cta}
<ul class="jump" aria-label="Jump to"><li><a href="#kurz">In short</a></li><li><a href="#gruppen">For groups</a></li>${TYPES_EN.map(([k, label]) => `<li><a href="#${k}">${esc(label)}</a></li>`).join('')}<li><a href="#gerechnet">How it was calculated</a></li><li><a href="#daten">Data source</a></li><li><a href="#staedte">More cities</a></li></ul>
<section class="simple" aria-labelledby="kurz"><h2 id="kurz">In short</h2>
<p>We compared ${r.areas} neighborhoods in ${esc(name)}. By our calculation these fit best:</p>
<ul>
${simple}
</ul>
<p>The points come from map data. They say nothing about prices or listings.</p>
</section>
${groupSection(name, r, 'en')}
${sections}
${faqHtml(faq, 'en')}
<p><a href="/en/when-to-go#${key}">Best time to visit ${esc(name)} and public holidays</a></p>
<p class="ctas"><a class="cta" href="${esc(appUrl)}">Compare your own group in ${esc(name)}</a><a class="cta alt" href="/en#plugin">Rate listings there: get the plugin</a></p>
<section id="gerechnet"><h2>How this was calculated</h2>
<ol>
<li>Data: OpenStreetMap, retrieved on ${date}${d.source ? ` via the Overpass API (${esc(d.source)})` : ''}; ${nf(r.pois, 'en')} places after removing duplicates.</li>
<li>Neighborhoods: entries that OpenStreetMap lists as a suburb, quarter or neighbourhood (${r.areas} in this city).</li>
<li>Counting: for each neighborhood we count the places per category within ${r.radius} m. Fast food counts one third as much as a restaurant.</li>
<li>Weighting: each trip type weighs the categories differently (table). The result is scaled to 0 to 100, relative to the densest choice in the city. For public transport the distance to the nearest station counts, not the number: full up to 300 m, zero from 1200 m.</li>
<li>Filtering: neighborhoods with too few places and those further than ${MAX_CENTER_M / 1000} km from the center drop out (${r.eligible} remain). Two recommendations are at least ${fmtKmEn(MIN_DIST)} km apart.</li>
</ol>
${weightsTable('en')}
<p>The same calculation powers the <a href="/en/app?c=${encodeURIComponent(name)}">neighborhood finder</a>, with a group and your own wishes. To weigh several cities side by side: <a href="/en/compare">compare cities</a>. All rules and weights: <a href="/en/methodology">Methodology</a>.</p></section>
<section id="daten"><h2>Data source and limits</h2>
<p>Source: © OpenStreetMap contributors (ODbL 1.0), retrieved on ${date}${d.source ? ` via the Overpass API (${esc(d.source)})` : ''}. A neighborhood is whatever OpenStreetMap lists as a suburb, quarter or neighbourhood; how finely that is split differs from city to city.${reduced} <a href="${deUrl}" hreflang="de">Diese Seite auf Deutsch</a>.</p>
${transparency(d, r, 'en')}
${patronHtml(key, name, ctx, 'en')}</section>
${nbHtml(key, ctx, 'en')}
<nav id="staedte" aria-label="More cities"><h2>More cities</h2>
<p><a href="/en/cities">All cities at a glance</a></p>
<ul class="jump">${others.map(c => `<li><a href="/en/cities/${c.enSlug}">${esc(c.enName)}</a></li>`).join('')}</ul></nav>
</main>
<footer>
<p>Data: © OpenStreetMap contributors, <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">Open Database License (ODbL) 1.0</a>, <a href="https://www.openstreetmap.org/copyright" rel="noopener">source</a>.</p>
<p>The values are an estimate from map data, not prices and not reviews. Not affiliated with Airbnb; Airbnb is a trademark of Airbnb, Inc., Chrome a trademark of Google LLC.</p>
<ul class="nav"><li><a href="/en">Home</a></li><li><a href="/en/privacy">Privacy</a></li><li><a href="/impressum" hreflang="de">Impressum</a></li><li><a href="/en/accessibility">Accessibility</a></li></ul>
</footer>
<aside class="sticky" aria-label="Compare a group"><a class="cta" href="${esc(appUrl)}">Compare a group in ${esc(name)}</a></aside>
<script src="/stadt-share.js" defer></script>
</body></html>
`;
}


// Übersichtsseite aller Städte (/staedte und /en/cities) mit Typ-Filter (web/staedte-filter.js; ohne JS bleibt alles sichtbar)
export function renderOverview(lang, items) {
  const de = lang === 'de', types = de ? TYPES : TYPES_EN;
  const url = de ? `${BASE}/staedte` : `${BASE}/en/cities`, alt = de ? `${BASE}/en/cities` : `${BASE}/staedte`;
  const title = de ? 'Städte im Überblick: beste Viertel je Reisetyp · StayMatch' : 'Cities at a glance: best neighborhoods per trip type · StayMatch';
  const desc = de ? `${items.length} Städte mit den besten Vierteln für Party, Familien, Ruhe, Sightseeing und Essen, aus OpenStreetMap-Daten berechnet.`
    : `${items.length} cities with the best neighborhoods for party, families, quiet, sightseeing and food, calculated from OpenStreetMap data.`;
  const newest = items.map(i => i.date).sort().pop();
  const cards = items.map(({ c, r }) => {
    const href = de ? `/staedte/${c.slug}` : `/en/cities/${c.enSlug}`, name = de ? c.name : c.enName;
    const sc = types.map(([k]) => r.top[k][0] ? ` data-s${k}="${r.top[k][0].s}"` : '').join('');
    const lis = types.filter(([k]) => r.top[k][0]).map(([k, label]) => `<li data-type="${k}">${esc(label)}: <b>${esc(r.top[k][0].a.name)}</b> <span class="pts">${r.top[k][0].s}</span></li>`).join('');
    return `<article class="card"${sc}><h2><a href="${href}">${esc(name)}</a></h2><p class="meta">${de ? `${r.eligible} Viertel verglichen, Stand ${timeDe(Date.parse(c.date))}` : `${r.eligible} neighborhoods compared, as of ${c.date}`}</p><ul class="picks">${lis}</ul></article>`;
  }).join('\n');
  const radios = [['all', de ? 'Alle' : 'All'], ...types.map(([k, l]) => [k, l])].map(([k, l], i) => `<label><input type="radio" name="t" value="${k}"${i === 0 ? ' checked' : ''}> ${esc(l)}</label>`).join(' ');
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'StayMatch', item: de ? `${BASE}/` : `${BASE}/en` }, { '@type': 'ListItem', position: 2, name: de ? 'Städte' : 'Cities', item: url }] },
    { '@type': 'CollectionPage', '@id': url, url, name: title, inLanguage: lang, dateModified: newest },
    { '@type': 'ItemList', numberOfItems: items.length, itemListElement: items.map(({ c }, i) => ({ '@type': 'ListItem', position: i + 1, name: de ? c.name : c.enName, url: de ? `${BASE}/staedte/${c.slug}` : `${BASE}/en/cities/${c.enSlug}` })) },
  ] }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="${lang}" href="${url}">
<link rel="alternate" hreflang="${de ? 'en' : 'de'}" href="${alt}">
<link rel="alternate" hreflang="x-default" href="${de ? url : alt}">
<meta property="og:type" content="website"><meta property="og:site_name" content="StayMatch"><meta property="og:locale" content="${de ? 'de_DE' : 'en_US'}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${BASE}/og${lang === 'en' ? '-en' : ''}.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#fbfaf8">
<link rel="preload" href="/fonts/inter-4.001-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/legal.css?v=${CSS_V}">
<script src="/theme-legal.js"></script>
<script type="application/ld+json">${ld}</script>
</head><body class="staedte">
${siteHead(lang)}
<main id="inhalt">
<nav class="crumbs" aria-label="${de ? 'Brotkrümel' : 'Breadcrumb'}"><a href="${de ? '/' : '/en'}">StayMatch</a> › <span aria-current="page">${de ? 'Städte' : 'Cities'}</span></nav>
<h1>${de ? 'Städte im Überblick' : 'Cities at a glance'}</h1>
<p class="stand">${de ? `${items.length} Städte, je Reisetyp das bestplatzierte Viertel. Alles aus OpenStreetMap-Daten berechnet; die Punkte (0 bis 100) sind eine Schätzung, keine Preise und keine Bewertungen. Wähle einen Reisetyp, um die Städte danach zu ordnen.` : `${items.length} cities, the top neighborhood for each trip type. Everything is calculated from OpenStreetMap data; the points (0 to 100) are an estimate, not prices and not reviews. Pick a trip type to sort the cities by it. The city pages are available in English and German.`}</p>
<fieldset id="filter" hidden><legend>${de ? 'Reisetyp' : 'Trip type'}</legend>${radios}</fieldset>
<div class="cards" id="cities">
${cards}
</div>
<p><a href="${de ? '/vergleich' : '/en/compare'}">${de ? 'Mehrere Städte nach deinen Wünschen vergleichen' : 'Compare cities by your own wishes'}</a> · <a href="${de ? '/app' : '/en/app'}">${de ? 'Viertel-Finder' : 'Neighborhood finder'}</a></p>
</main>
<footer>
<p>${de ? 'Daten: © OpenStreetMap-Mitwirkende' : 'Data: © OpenStreetMap contributors'}, <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">Open Database License (ODbL) 1.0</a>, <a href="https://www.openstreetmap.org/copyright" rel="noopener">${de ? 'Quelle' : 'source'}</a>.</p>
<ul class="nav"><li><a href="${de ? '/' : '/en'}">${de ? 'Startseite' : 'Home'}</a></li><li><a href="${de ? '/datenschutz' : '/en/privacy'}">${de ? 'Datenschutz' : 'Privacy'}</a></li><li><a href="/impressum"${de ? '' : ' hreflang="de"'}>Impressum</a></li><li><a href="${de ? '/barrierefreiheit' : '/en/accessibility'}">${de ? 'Barrierefreiheit' : 'Accessibility'}</a></li></ul>
</footer>
<script src="/staedte-filter.js" defer></script>
</body></html>
`;
}

// Methodik-Seite /methodik und /en/methodology (R6-376): Gewichte, Umkreise und Datenstand, alles aus Code und Daten
export const PRESET_EN = { daily: 'Everyday', party: 'Party', chill: 'Chill', sights: 'Sightseeing', foodie: 'Foodie', family: 'Family', nature: 'Nature', shopping: 'Shopping', sport: 'Sport', culture: 'Culture', photos: 'Photo spots', romantic: 'Romance', nightowl: 'Night owl', earlybird: 'Early bird', backpacker: 'Backpacker', luxury: 'Luxury/Comfort', locals: 'Locals' };
export const methodUrl = lang => (lang === 'de' ? `${BASE}/methodik` : `${BASE}/en/methodology`);
export function renderMethod(lang, items) {
  const de = lang === 'de', url = methodUrl(lang);
  const title = de ? 'Methodik: wie StayMatch Viertel bewertet · StayMatch' : 'Methodology: how StayMatch scores neighborhoods · StayMatch';
  const desc = de ? `So entstehen die Viertel-Punkte: Gewichte der Reisetypen, Umkreis von ${RADIUS} m, Daten aus OpenStreetMap und ihr Stand je Stadt.`
    : `How neighborhood points are calculated: weights per trip type, ${RADIUS} m radius, OpenStreetMap data and its date for each city.`;
  const newest = items.map(i => i.c.date).sort().pop();
  const day = iso => (de ? iso.split('-').reverse().join('.') : iso);
  const cats = Object.keys(C.CATEGORIES);
  const catLabel = k => (de ? C.CATEGORIES[k].label : EN_CAT[k] || 'Luxury places');
  const presets = Object.entries(C.PRESETS);
  const weights = `<div class="tw" tabindex="0" role="region" aria-label="${de ? 'Gewichte je Reisetyp' : 'Weights per trip type'}"><table><caption>${de ? 'Gewichte je Reisetyp (negativ = stört)' : 'Weights per trip type (negative = a drawback)'}</caption><tr><th scope="col">${de ? 'Reisetyp' : 'Trip type'}</th>${cats.map(k => `<th scope="col">${esc(catLabel(k))}</th>`).join('')}</tr>${presets.map(([k, p]) => `<tr><th scope="row">${esc(de ? p.label.replace(/^\P{L}+/u, '') : PRESET_EN[k] || k)}</th>${cats.map(c => `<td>${p.w[c] ?? 0}</td>`).join('')}</tr>`).join('')}</table></div>`;
  const radii = (de ? [['Umkreis eines Viertels (Orte zählen)', C.RADIUS.area], ['Umkreis für Störendes (negative Gewichte)', C.RADIUS.disturb], ['Mindestabstand zweier Empfehlungen auf den Stadtseiten', MIN_DIST]]
    : [['Radius of a neighborhood (places counted)', C.RADIUS.area], ['Radius for drawbacks (negative weights)', C.RADIUS.disturb], ['Minimum distance between two recommendations on the city pages', MIN_DIST]])
    .map(([l, m]) => `<li>${l}: <b>${nf(m, lang)} m</b></li>`).join('\n');
  const rows = items.map(({ c, r }) => `<tr><th scope="row"><a href="${de ? `/staedte/${c.slug}` : `/en/cities/${c.enSlug}`}">${esc(de ? c.name : c.enName)}</a></th><td><time datetime="${c.date}">${day(c.date)}</time></td><td>${nf(r.areas, lang)}</td><td>${nf(r.pois, lang)}</td></tr>`).join('\n');
  const state = `<div class="tw" tabindex="0" role="region" aria-label="${de ? 'Datenstand je Stadt' : 'Data date per city'}"><table><caption>${de ? 'Datenstand je Stadt' : 'Data date per city'}</caption><tr><th scope="col">${de ? 'Stadt' : 'City'}</th><th scope="col">${de ? 'Stand' : 'Date'}</th><th scope="col">${de ? 'Viertel' : 'Neighborhoods'}</th><th scope="col">${de ? 'Orte' : 'Places'}</th></tr>\n${rows}</table></div>`;
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'StayMatch', item: de ? `${BASE}/` : `${BASE}/en` }, { '@type': 'ListItem', position: 2, name: de ? 'Methodik' : 'Methodology', item: url }] },
    { '@type': 'WebPage', '@id': url, url, name: title, inLanguage: lang, dateModified: newest },
  ] }).replace(/</g, '\\u003c');
  const text = de ? {
    h1: 'Methodik: wie StayMatch Viertel bewertet',
    lead: 'Diese Seite beschreibt die Punkte im Viertel-Finder und auf den Stadtseiten. Sie sind eine Schätzung aus Kartendaten, keine Preise und keine Bewertungen.',
    data: ['daten', 'Daten', `<p>Alle Orte und Viertel stammen aus OpenStreetMap (© OpenStreetMap-Mitwirkende, <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">ODbL 1.0</a>), abgerufen über die Overpass-API. Als Viertel zählt, was dort als Stadtteil, Quartier oder Nachbarschaft eingetragen ist. Fast Food zählt nur zu einem Drittel wie ein Restaurant.</p>`],
    calc: ['rechnung', 'Rechnung', [`Je Viertel zählen die Orte jeder Kategorie im Umkreis. Ein Ort direkt am Viertelpunkt zählt 1, am Rand des Umkreises 0,5.`,
      `Bezugswert je Kategorie ist das 95. Perzentil der Viertel einer Stadt (bei Clubs mindestens 6, damit ein einzelner Club nicht schon als voll zählt). Bis dahin ist der Wert 0,9 × Wurzel(Summe / Bezugswert), darüber steigt er bis 1 beim höchsten Viertel.`,
      `ÖPNV zählt als Weg zur nächsten Station: voll bis 300 m, null ab 1200 m.`,
      `Ein Reisetyp bekommt den gewichteten Anteil seiner erfüllten Wünsche. Negative Gewichte ziehen davon etwas ab. Ergebnis: 0 bis 100.`,
      `Die Stadtseiten zeigen nur Viertel mit genug Orten (je nach Stadtgröße mindestens 5 bis 20, und mindestens 2 aus den gesuchten Kategorien), höchstens ${MAX_CENTER_M / 1000} km vom Zentrum.`,
      `Im Viertel-Finder zählt für Gruppen zu 60 % die am wenigsten zufriedene Person und zu 40 % der Schnitt (änderbar; ab 10 Personen das Mittel der zwei niedrigsten Werte). Wünsche wie Ruhe oder ein Ankerpunkt können die Werte zusätzlich verschieben.`]],
    radii: ['radius', 'Umkreise'], weights: ['gewichte', 'Gewichte der Reisetypen'], state: ['stand', 'Datenstand'],
    plugin: ['plugin', 'Unterkünfte im Plugin', `<p>Die Punkte für einzelne Unterkünfte rechnet das Plugin anders, siehe <a href="/#rechnen">Wie wir rechnen</a>.</p>`],
  } : {
    h1: 'Methodology: how StayMatch scores neighborhoods',
    lead: 'This page describes the points in the neighborhood finder and on the city pages. They are an estimate from map data, not prices and not reviews.',
    data: ['daten', 'Data', `<p>All places and neighborhoods come from OpenStreetMap (© OpenStreetMap contributors, <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">ODbL 1.0</a>), fetched through the Overpass API. A neighborhood is whatever is mapped there as a suburb, quarter or neighborhood. Fast food counts as one third of a restaurant.</p>`],
    calc: ['rechnung', 'Calculation', [`For each neighborhood we count the places of every category within its radius. A place right at the neighborhood point counts 1, one at the edge 0.5.`,
      `The reference per category is the 95th percentile of a city’s neighborhoods (at least 6 for clubs, so that a single club does not count as full). Up to it the value is 0.9 × square root(sum / reference); above it rises to 1 at the highest neighborhood.`,
      `Public transport counts as the distance to the nearest station: full up to 300 m, zero from 1,200 m.`,
      `A trip type gets the weighted share of its wishes that are met. Negative weights take something off. Result: 0 to 100.`,
      `City pages only show neighborhoods with enough places (at least 5 to 20 depending on city size, and at least 2 from the wanted categories), at most ${MAX_CENTER_M / 1000} km from the center.`,
      `In the neighborhood finder a group score is 60% the least satisfied person and 40% the average (adjustable; from 10 people, the mean of the two lowest). Wishes such as quiet or an anchor point can shift the values further.`]],
    radii: ['radius', 'Radii'], weights: ['gewichte', 'Weights per trip type'], state: ['stand', 'Data date'],
    plugin: ['plugin', 'Stays in the extension', `<p>The extension scores individual stays differently, see <a href="/en#rechnen">How we score</a>.</p>`],
  };
  const sec = ([id, head, body]) => `<section id="${id}"><h2>${head}</h2>\n${body}</section>`;
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="de" href="${methodUrl('de')}">
<link rel="alternate" hreflang="en" href="${methodUrl('en')}">
<link rel="alternate" hreflang="x-default" href="${methodUrl('de')}">
<meta property="og:type" content="article"><meta property="og:site_name" content="StayMatch"><meta property="og:locale" content="${de ? 'de_DE' : 'en_US'}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${BASE}/og${de ? '' : '-en'}.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#fbfaf8">
<link rel="preload" href="/fonts/inter-4.001-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/legal.css?v=${CSS_V}">
<script src="/theme-legal.js"></script>
<link rel="stylesheet" href="/methodik.css?v=${METHOD_CSS_V}">
<script type="application/ld+json">${ld}</script>
</head><body><main>
<nav class="crumbs" aria-label="${de ? 'Brotkrümel' : 'Breadcrumb'}"><a href="${de ? '/' : '/en'}">StayMatch</a> › <span aria-current="page">${de ? 'Methodik' : 'Methodology'}</span></nav>
<h1>${text.h1}</h1>
<p>${text.lead}</p>
${sec(text.data)}
${sec([text.calc[0], text.calc[1], `<ol>\n${text.calc[2].map(x => `<li>${x}</li>`).join('\n')}\n</ol>`])}
${sec([...text.radii, `<ul>\n${radii}\n</ul>`])}
${sec([...text.weights, weights])}
${sec([...text.state, state])}
${sec(text.plugin)}
<footer>
<p><a href="${de ? '/staedte' : '/en/cities'}">${de ? 'Alle Städte im Überblick' : 'All cities at a glance'}</a> · <a href="${de ? '/app' : '/en/app'}">${de ? 'Viertel-Finder' : 'Neighborhood finder'}</a></p>
<ul class="nav"><li><a href="${de ? '/' : '/en'}">${de ? 'Startseite' : 'Home'}</a></li><li><a href="${de ? '/en/methodology' : '/methodik'}" hreflang="${de ? 'en' : 'de'}">${de ? 'English' : 'Deutsch'}</a></li><li><a href="${de ? '/datenschutz' : '/en/privacy'}">${de ? 'Datenschutz' : 'Privacy'}</a></li><li><a href="/impressum"${de ? '' : ' hreflang="de"'}>Impressum</a></li></ul>
</footer>
</main>
</body></html>
`;
}

// Statische Info-Seite /<slug> und /en/<slug> (Inhalt aus info-pages.mjs)
export function renderInfo(lang, page, ctx = {}) {
  const de = lang === 'de', p = page[lang];
  const deUrl = `${BASE}/${page.de.slug}`, enUrlInfo = `${BASE}/en/${page.en.slug}`, url = de ? deUrl : enUrlInfo;
  // Ohne eigenes ld: WebPage mit Brotkrümeln; nur, was auf der Seite steht (Überschrift, Beschreibung, Sprache).
  const defaultLd = () => ({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', '@id': `${url}#seite`, url, name: p.h1, description: p.desc, inLanguage: lang, isPartOf: { '@type': 'WebSite', name: 'StayMatch', url: `${BASE}/` }, breadcrumb: { '@id': `${url}#krumen` } },
      { '@type': 'BreadcrumbList', '@id': `${url}#krumen`, itemListElement: [{ '@type': 'ListItem', position: 1, name: 'StayMatch', item: de ? `${BASE}/` : `${BASE}/en` }, { '@type': 'ListItem', position: 2, name: p.h1, item: url }] },
    ],
  });
  const ld = `\n<script type="application/ld+json">${JSON.stringify(page.ld ? page.ld(lang, url) : defaultLd()).replace(/</g, '\\u003c')}</script>`;
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.desc)}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="de" href="${deUrl}">
<link rel="alternate" hreflang="en" href="${enUrlInfo}">
<link rel="alternate" hreflang="x-default" href="${deUrl}">
<meta property="og:type" content="article"><meta property="og:site_name" content="StayMatch"><meta property="og:locale" content="${de ? 'de_DE' : 'en_US'}">
<meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.desc)}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${BASE}/og${de ? '' : '-en'}.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#fbfaf8">
<link rel="preload" href="/fonts/inter-4.001-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/legal.css?v=${CSS_V}">
<script src="/theme-legal.js"></script>${ld}
</head><body class="info">
${siteHead(lang)}
<main id="inhalt">
<h1>${esc(p.h1)}</h1>
${p.intro || ''}${typeof p.body === 'function' ? p.body(ctx) : p.body}
</main>
<footer><ul class="nav"><li><a href="${de ? '/' : '/en'}">${de ? 'Startseite' : 'Home'}</a></li><li><a href="${de ? '/hilfe' : '/en/help'}">${de ? 'Hilfe' : 'Help'}</a></li><li><a href="${de ? '/datenschutz' : '/en/privacy'}">${de ? 'Datenschutz' : 'Privacy'}</a></li><li><a href="/impressum"${de ? '' : ' hreflang="de"'}>Impressum</a></li></ul>
<p>${de ? 'Nicht mit Airbnb verbunden; Airbnb ist eine Marke der Airbnb, Inc.' : 'Not affiliated with Airbnb; Airbnb is a trademark of Airbnb, Inc.'}</p></footer>
</body></html>
`;
}

// Sitemap mit lastmod der Stadtseiten (= Datenstand der Stadt)
export function renderSitemap(cities) {
  const newest = cities.map(c => c.date).sort().pop(); // Übersichten ändern sich mit dem jüngsten Datenstand
  // Startseite DE/EN: wie in ihren <link rel="alternate">, x-default ist die deutsche
  const homeAlt = `\n    <xhtml:link rel="alternate" hreflang="de" href="${BASE}/"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${BASE}/en"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE}/"/>\n  `;
  const fixed = ['', 'en'].map(p => `  <url><loc>${BASE}/${p}</loc>${homeAlt}</url>`);
  for (const p of ['staedte', 'en/cities']) fixed.push(`  <url><loc>${BASE}/${p}</loc><lastmod>${newest}</lastmod></url>`);
  // Viertel-Finder DE/EN, gegenseitig per hreflang verbunden
  const appAlt = `\n    <xhtml:link rel="alternate" hreflang="de" href="${BASE}/app"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${BASE}/en/app"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE}/app"/>\n  `;
  for (const p of ['app', 'en/app']) fixed.push(`  <url><loc>${BASE}/${p}</loc>${appAlt}</url>`);
  // Städtevergleich (von Hand gepflegte Seiten DE/EN), gegenseitig per hreflang verbunden
  const cmpAlt = `\n    <xhtml:link rel="alternate" hreflang="de" href="${BASE}/vergleich"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${BASE}/en/compare"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE}/vergleich"/>\n  `;
  for (const p of ['vergleich', 'en/compare']) fixed.push(`  <url><loc>${BASE}/${p}</loc>${cmpAlt}</url>`);
  const methodAlt = `\n    <xhtml:link rel="alternate" hreflang="de" href="${methodUrl('de')}"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${methodUrl('en')}"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${methodUrl('de')}"/>\n  `;
  for (const l of ['de', 'en']) fixed.push(`  <url><loc>${methodUrl(l)}</loc><lastmod>${newest}</lastmod>${methodAlt}</url>`);
  // Hilfe-Seiten DE/EN (von Hand gepflegt), gegenseitig per hreflang verbunden
  const helpAlt = `\n    <xhtml:link rel="alternate" hreflang="de" href="${BASE}/hilfe"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${BASE}/en/help"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE}/hilfe"/>\n  `;
  for (const p of ['hilfe', 'en/help']) fixed.push(`  <url><loc>${BASE}/${p}</loc>${helpAlt}</url>`);
  // Barrierefreiheit DE/EN (von Hand gepflegt), gegenseitig per hreflang verbunden
  const a11yAlt = `\n    <xhtml:link rel="alternate" hreflang="de" href="${BASE}/barrierefreiheit"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${BASE}/en/accessibility"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE}/barrierefreiheit"/>\n  `;
  for (const p of ['barrierefreiheit', 'en/accessibility']) fixed.push(`  <url><loc>${BASE}/${p}</loc>${a11yAlt}</url>`);
  // Pressekit DE/EN (von Hand gepflegt)
  const pressAlt = `\n    <xhtml:link rel="alternate" hreflang="de" href="${BASE}/presse"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${BASE}/en/press"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE}/presse"/>\n  `;
  for (const p of ['presse', 'en/press']) fixed.push(`  <url><loc>${BASE}/${p}</loc>${pressAlt}</url>`);
  fixed.push(`  <url><loc>${BASE}/neu</loc></url>`); // „Was ist neu“, nur deutsch
  for (const { de, en } of INFO_PAGES) {
    const a = `\n    <xhtml:link rel="alternate" hreflang="de" href="${BASE}/${de.slug}"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${BASE}/en/${en.slug}"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE}/${de.slug}"/>\n  `;
    for (const p of [de.slug, `en/${en.slug}`]) fixed.push(`  <url><loc>${BASE}/${p}</loc>${a}</url>`);
  }
  // Je Stadt deutsche und englische Seite, gegenseitig per hreflang verbunden (Sitemap-Form der Alternativen)
  const alt = c => `\n    <xhtml:link rel="alternate" hreflang="de" href="${BASE}/staedte/${c.slug}"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${BASE}/en/cities/${c.enSlug}"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE}/staedte/${c.slug}"/>\n  `;
  const pages = cities.flatMap(c => [
    `  <url><loc>${BASE}/staedte/${c.slug}</loc><lastmod>${c.date}</lastmod>${alt(c)}</url>`,
    `  <url><loc>${BASE}/en/cities/${c.enSlug}</loc><lastmod>${c.date}</lastmod>${alt(c)}</url>`]);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${[...fixed, ...pages].join('\n')}\n</urlset>\n`;
}

// llms.txt: kurze Übersicht für Sprachmodelle (https://llmstxt.org), Städte aus den Daten
export function renderLlms(cities) {
  return `# StayMatch

> Findet Stadtviertel, die zu einer Reisegruppe passen, aus OpenStreetMap-Daten (ODbL). Die Werte sind Schätzungen aus Kartendaten, keine Preise und keine Bewertungen. Nicht mit Airbnb verbunden.

StayMatch ist kostenlos, Open Source (MIT) und ohne Konto: eine Chrome-Erweiterung, die Unterkünfte auf der Airbnb-Suchseite bewertet, und ein Viertel-Finder im Browser.

## Zahlen
- Städte mit vorberechneten Daten: ${cities.length}
- Reisetypen auf den Stadtseiten: ${TYPES.length}; im Viertel-Finder wählbar: ${Object.keys(C.PRESETS).length}
- Umkreis je Viertel: ${RADIUS} m

## Seiten
- [Viertel-Finder](${BASE}/app): eigene Gruppe und Wünsche, im Browser gerechnet
- [Methodik](${methodUrl('de')}) ([English](${methodUrl('en')})): Gewichte, Umkreise, Datenstand
- [Chrome-Erweiterung als ZIP](${BASE}/staymatch-plugin.zip)
- [Städteübersicht](${BASE}/staedte)
- [Städtevergleich](${BASE}/vergleich)
- [Datenschutz](${BASE}/datenschutz)
${INFO_PAGES.map(({ de, en }) => `- [${de.h1}](${BASE}/${de.slug}) ([English](${BASE}/en/${en.slug}))`).join('\n')}

## Städte (beste Viertel je Reisetyp)
${cities.map(c => `- [${c.name}](${BASE}/staedte/${c.slug}) ([English](${BASE}/en/cities/${c.enSlug})), Datenstand ${c.date}`).join('\n')}
`;
}

// ---- R6-471: Stellen in handgepflegten Dateien, die die Städte aufzählen. Nur der markierte Ausschnitt wird ersetzt ----
const byName = lang => (a, b) => a[lang].localeCompare(b[lang], lang);
// Ersetzt die Gruppe zwischen `before` und `after`; fehlt die Stelle, bricht der Lauf ab (statt still zu veralten)
function splice(text, re, inner, label) {
  if (!re.test(text)) throw new Error(`Städteliste nicht gefunden: ${label}`);
  return text.replace(re, (m, before, old, after) => before + inner + after);
}
function cityTile(c, lang) {
  const de = lang === 'de', name = de ? c.name : c.enName;
  const alt = `${esc(name)}, ${de ? 'Stadtstimmung (KI-Bild)' : 'city mood (AI image)'}`;
  const img = hasImage(c.slug) ? `<img src="media/staedte/${c.slug}.webp" srcset="media/staedte/${c.slug}-340.webp 340w, media/staedte/${c.slug}.webp 680w" sizes="(max-width: 520px) 45vw, (max-width: 900px) 30vw, 215px" width="680" height="512" alt="${alt}" title="${alt}" loading="lazy" decoding="async">` : '';
  return `      <a class="city" href="${de ? `/staedte/${c.slug}` : `/en/cities/${c.enSlug}`}">${img}<span${img ? ' aria-hidden="true"' : ''}>${esc(name)}</span></a>`;
}
export function renderHome(html, cities, lang) {
  const de = lang === 'de', names = cities.map(c => ({ de: c.name, en: c.enName })).sort(byName(lang));
  html = splice(html, /(<datalist id="cities">)(.*?)(<\/datalist>)/, names.map(n => `<option value="${esc(n[lang])}">`).join(''), `datalist ${lang}`);
  return splice(html, /(<div class="cities">\n)([\s\S]*?)(\n    <\/div>)/, cities.map(c => cityTile(c, lang)).join('\n'), `Kacheln ${lang}`);
}
export function render404(js, cities) {
  const q = s => `'${String(s).replace(/['\\]/g, '\\$&')}'`;
  js = splice(js, /(const cities = \{ )(.*?)( \};)/, cities.map(c => `${c.slug}: ${q(c.name)}`).join(', '), '404 cities');
  const en = cities.filter(c => c.enSlug !== c.slug || c.enName !== c.name).map(c => `${c.slug}: [${q(c.enSlug)}, ${q(c.enName)}]`);
  return splice(js, /(const english = \{ )(.*?)( \};)/, en.join(', '), '404 english');
}

// Zähler auf den Startseiten: Städte und Viertel aus den Daten, zwischen den Markern <!--zaehler--> (nie von Hand ändern)
export function renderCounter(lang, items) {
  const areas = items.reduce((n, x) => n + x.r.areas, 0).toLocaleString(lang === 'de' ? 'de-DE' : 'en-US');
  return lang === 'de' ? `${items.length} Städte, ${areas} Viertel bewertet.` : `${items.length} cities, ${areas} neighborhoods scored.`;
}
export function setCounter(html, text) {
  const re = /(<!--zaehler-->)[^<]*(<!--\/zaehler-->)/;
  if (!re.test(html)) throw new Error('Marker <!--zaehler--> fehlt');
  return html.replace(re, (_, a, b) => a + text + b);
}

export function build({ check = false } = {}) {
  const dir = path.join(web, 'data'), outDir = path.join(web, 'staedte');
  const files = readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'index.json').sort();
  const data = files.map(f => [f, JSON.parse(readFileSync(path.join(dir, f), 'utf8'))]);
  const cities = data.map(([f, d]) => ({ slug: slug(f), center: d.center, name: CITIES[slug(f)]?.name.de ?? d.city, enName: enName(slug(f), d), enSlug: enSlug(slug(f)), date: fmtDate(d.t) }));
  const stale = [];
  const put = (target, text, label) => {
    if (check) { if (!existsSync(target) || readFileSync(target, 'utf8') !== text) stale.push(label); }
    else writeFileSync(target, text);
  };
  const enDir = path.join(web, 'en', 'cities');
  if (!check) { mkdirSync(outDir, { recursive: true }); mkdirSync(enDir, { recursive: true }); }
  for (const [f, d] of data) put(path.join(outDir, slug(f) + '.html'), renderPage(f, d, { cities }), slug(f));
  for (const [f, d] of data) put(path.join(enDir, enSlug(slug(f)) + '.html'), renderPageEn(f, d, { cities }), 'en/' + slug(f));
  const items = data.map(([f, d], i) => ({ c: cities[i], r: rankCity(d), date: cities[i].date }));
  put(path.join(web, 'staedte.html'), renderOverview('de', items), 'staedte.html');
  put(path.join(web, 'en', 'cities.html'), renderOverview('en', items.slice().sort((a, b) => a.c.enName.localeCompare(b.c.enName))), 'en/cities.html');
  put(path.join(web, 'methodik.html'), renderMethod('de', items), 'methodik.html');
  put(path.join(web, 'en', 'methodology.html'), renderMethod('en', items), 'en/methodology.html');
  for (const page of INFO_PAGES) {
    put(path.join(web, page.de.slug + '.html'), renderInfo('de', page, { cities }), page.de.slug);
    put(path.join(web, 'en', page.en.slug + '.html'), renderInfo('en', page, { cities }), 'en/' + page.en.slug);
  }
  put(path.join(web, 'sitemap.xml'), renderSitemap(cities), 'sitemap.xml');
  put(path.join(web, 'llms.txt'), renderLlms(cities), 'llms.txt');
  const patch = (file, label, fn) => put(file, fn(readFileSync(file, 'utf8')), label);
  patch(path.join(web, 'index.html'), 'index.html', h => renderHome(h, cities, 'de'));
  patch(path.join(web, 'en.html'), 'en.html', h => renderHome(h, cities, 'en'));
  patch(path.join(web, 'page404.js'), 'page404.js', js => render404(js, cities));
  const list = cities.map(c => c.name).sort((a, b) => a.localeCompare(b, 'de')).join(', ');
  patch(path.join(web, 'datenschutz.html'), 'datenschutz.html', h => splice(h, /(<li>Für )(\d+ Städte \([^)]*\))( sind)/, `${cities.length} Städte (${esc(list)})`, 'Datenschutz DE'));
  patch(path.join(web, 'en', 'privacy.html'), 'en/privacy.html', h => splice(h, /(<li>)(\d+)( cities are preloaded)/, cities.length, 'Datenschutz EN'));
  patch(path.join(root, 'PRIVACY.md'), 'PRIVACY.md', h => splice(h, /(prefetch-cities\.mjs`, derzeit )(\d+)(\))/, cities.length, 'PRIVACY.md'));
  for (const [page, lang] of [['index.html', 'de'], ['en.html', 'en']]) {
    const target = path.join(web, page);
    put(target, setCounter(readFileSync(target, 'utf8'), renderCounter(lang, items)), page);
  }
  return { files: files.length, stale };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const { files, stale } = build({ check });
  if (check && stale.length) { console.error('Stadtseiten veraltet: ' + stale.join(', ') + ' (node scripts/build-city-pages.mjs)'); process.exit(1); }
  console.log(check ? `${files} Stadtseiten aktuell` : `${files} Stadtseiten in web/staedte/ erzeugt`);
}
