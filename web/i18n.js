// StayMatch – Übersetzung der Viertel-Finder-Texte (DE im Code, EN im Wörterbuch).
// Der deutsche Text IST der Schlüssel: t('Platz {n} von {m}', { n, m }). Auf /en/app (<html lang="en">) schlägt t() den Schlüssel im
// englischen Wörterbuch nach (i18n-en-*.js rufen StayMatchI18n.add('en', {…}) auf). Fehlt ein Eintrag, erscheint der deutsche Text und
// der Schlüssel landet in StayMatchI18n.missing (Tests prüfen, dass das leer bleibt). Platzhalter: {name}, Werte kommen unverändert hinein.
// Mehrzahl: zwei Schlüssel und im Code wählen (n === 1 ? t('…') : t('…')), keine Pluralregeln im Wörterbuch.
(function (root) {
  const dict = { en: {} }, missing = new Set();
  const lang = () => (root.SM_LANG === 'en' || (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang === 'en')) ? 'en' : 'de';
  const fill = (s, p) => p ? s.replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(p, k) ? String(p[k]) : m)) : s;
  function t(s, p) {
    if (lang() !== 'en') return fill(s, p);
    if (Object.hasOwn(dict.en, s)) return fill(dict.en[s], p);
    missing.add(s);
    return fill(s, p);
  }
  function add(l, o) { dict[l] = Object.assign(dict[l] || {}, o); }
  // Zahl und Datum nach Browsersprache, sonst in der Sprache der Seite
  // IDEEN 840: Browsersprache mit Region (de-CH, en-US), wenn sie zur Sprache der Oberfläche passt; sonst null
  function browserTag() {
    if (!root.document && !root.chrome) return null; // Node und Tests: feste Vorgabe
    const nav = root.navigator;
    for (const x of (nav && (nav.languages && nav.languages.length ? nav.languages : [nav.language])) || []) {
      const s = String(x || '');
      if (s.split('-')[0].toLowerCase() !== lang() || !s.includes('-')) continue;
      try { return Intl.getCanonicalLocales(s)[0]; } catch {}
    }
    return null;
  }
  const locale = () => browserTag() || (lang() === 'en' ? 'en-GB' : 'de');
  // IDEEN 842: Meilen für Browser aus den USA und Großbritannien (nur mit englischer Oberfläche), sonst Meter und Kilometer
  const miles = () => /^en-(US|GB)$/.test(browserTag() || '');
  const oneDecimal = x => new Intl.NumberFormat(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(x);
  const far = m => miles() ? `${oneDecimal(Math.max(0.1, m / 1609.344))} mi` : `${oneDecimal(m / 1000)} km`; // weite Strecken
  const dist = m => miles() ? far(m) : `${m} m`; // Meter bleiben Meter, wie bisher
  const api = { miles, dist, far, t, add, lang, dict, missing, locale, fill };
  root.StayMatchI18n = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
