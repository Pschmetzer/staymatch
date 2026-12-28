// StayMatch – Toolbar-Badge: reine Funktionen (kein chrome.*), vom Service Worker (background.js) und den Tests genutzt.
// Allgemeine Zahl = Treffer der letzten bewerteten Suche, solange sie frisch ist (auf Suchseiten zählt background.js je Tab die guten Treffer), oder (settings.badgeCount = 'likes') die 👍 dieser Reise.
// Alles lokal, keine Berechtigung nötig.
(function (root) {
  const I18n = root.StayMatchI18n || (typeof require === 'function' ? require('./i18n.js') : null);
  const t = (k, v) => I18n.t(k, v);
  const FRESH_MS = 6 * 3600e3;
  // „Diese Reise“: 👍 mit dem Anreisetag der Reise oder ohne Datum; ohne Reisedatum alle 👍, deren Anreise nicht vorbei ist
  function likesOfTrip(st, now) {
    const day = new Date(now - new Date(now).getTimezoneOffset() * 60e3).toISOString().slice(0, 10), from = st.trip?.checkin;
    return Object.entries(st).filter(([k, l]) => k.startsWith('l:') && l?.vote === 1 && (!l.checkin || (from ? l.checkin === from : l.checkin >= day))).length;
  }
  // storage: { lastSearch, settings, trip, 'l:…' } → { text, title }
  function badgeState(st, now = Date.now()) {
    const s = st?.settings || {};
    if (s.badge === false) return { text: '', title: 'StayMatch' };
    if (s.badgeCount === 'likes') {
      const k = likesOfTrip(st, now);
      return k ? { text: String(Math.min(k, 99)), title: t('bg.likes', { n: k }) } : { text: '', title: 'StayMatch' };
    }
    const ls = st?.lastSearch;
    const n = Array.isArray(ls?.top) ? ls.top.length : 0;
    if (!n || !Number.isFinite(ls.at) || now - ls.at > FRESH_MS) return { text: '', title: 'StayMatch' };
    return { text: String(Math.min(n, 99)), title: t('bg.badge', { n }) };
  }
  root.StayMatchBadge = { badgeState, FRESH_MS };
})(typeof window !== 'undefined' ? window : globalThis);
