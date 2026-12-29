// GENERIERT aus shared/core.js – nicht bearbeiten! Änderungen in shared/core.js, dann: node scripts/sync-core.mjs | StayMatch – gemeinsamer Kern für Web-App, Plugin und Skripte.
// NUR HIER bearbeiten, danach `node scripts/sync-core.mjs` (kopiert nach web/ und extension/).
// Das Plugin bekommt nur, was es braucht: Blöcke zwischen @web-only-start und @web-only-end fehlen in extension/core.js.
// Klassisches Skript (MV3-Content-Scripts können keine ES-Module): setzt globalThis.StayMatchCore,
// in Node zusätzlich module.exports.
(function (root) {













































































  // Radien in Metern
  const RADIUS = {
    area: 800, // Umkreis eines Viertels (Orte zählen, Airbnb-Kartenausschnitt, Highlights)
    diverse: 1200, // Mindestabstand zwischen zwei empfohlenen Vierteln
    disturb: 200, // Umkreis für „stört mich“ (negative Gewichte): Lärm zählt nur in Hörweite, nicht im ganzen Viertel. 150 m ließ in Madrid das lauteste Viertel (Sol) für Chill gewinnen: der Viertelpunkt liegt selten genau an der Barstraße
    match: 1500, // gleiches Viertel / Unterkunft gehört noch zum Viertel
  };













  const VISIT_WINDOW_MS = 30 * 60 * 1000; // Reload innerhalb von 30 Min. ≠ neuer Besuch

  const APP_URL = 'https://staymatch.pro/app';
  // Muss zu extension/manifest.json passen (Test prüft das)
  const AIRBNB_DOMAINS = ['airbnb.de', 'airbnb.com', 'airbnb.at', 'airbnb.ch', 'airbnb.co.uk', 'airbnb.fr', 'airbnb.es', 'airbnb.it', 'airbnb.nl', 'airbnb.pt',
    'airbnb.pl', 'airbnb.be', 'airbnb.dk', 'airbnb.se', 'airbnb.no', 'airbnb.fi', 'airbnb.ie', 'airbnb.gr', 'airbnb.cz', 'airbnb.com.au', 'airbnb.ca',
    'airbnb.co.nz', 'airbnb.mx', 'airbnb.com.br',
    'airbnb.com.ro', 'airbnb.hu', 'airbnb.co.kr', 'airbnb.jp', 'airbnb.com.tr', 'airbnb.com.ar', 'airbnb.cl', 'airbnb.com.sg', 'airbnb.co.in', 'airbnb.is', 'airbnb.ae'];

















  function distM(a, b) {
    const R = 6371000, toR = Math.PI / 180;
    const dLat = (b.lat - a.lat) * toR, dLon = (b.lon - a.lon) * toR;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }




















  // Buchstaben, die NFD nicht in Grundbuchstabe + Akzent zerlegt
  const FOLD = { 'ß': 'ss', 'ø': 'o', 'æ': 'ae', 'œ': 'oe', 'ł': 'l', 'đ': 'd', 'ð': 'd', 'þ': 'th', 'ı': 'i', 'ħ': 'h' };
  const ARTICLE = /^(vila de|barri de|el barri de|el|la|les|els|l|los|las|le|il|lo|der|die|das)\s+/;
  // Viertel-/Ortsnamen vergleichen (Plugin): Akzente, Satzzeichen und Artikel weg: "l'Eixample" = "Eixample", "la Vila de Gràcia" = "Gracia".
  // Buchstaben aller Schriften bleiben (Østerbro → osterbro, Греция, Ελλάδα).
  function norm(s) {
    let t = String(s || '').toLowerCase().replace(/[ßøæœłđðþıħ]/g, c => FOLD[c]).normalize('NFD').replace(/\p{M}+/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    for (let prev; prev !== t;) { prev = t; t = t.replace(ARTICLE, ''); } // "la vila de gracia" → "vila de gracia" → "gracia"
    return t;
  }




























































































































































































































































  // Reise vorbei: der Abreisetag (checkout, JJJJ-MM-TT, Ortszeit) liegt vor heute. Ohne Abreisedatum läuft sie nicht ab.
  function tripOver(trip, now = new Date()) {
    const two = n => String(n).padStart(2, '0');
    return /^\d{4}-\d{2}-\d{2}$/.test(trip?.checkout || '') && trip.checkout < `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  }
  const api = {
    RADIUS, VISIT_WINDOW_MS, APP_URL, AIRBNB_DOMAINS, distM, norm, tripOver,
  };







  root.StayMatchCore = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
