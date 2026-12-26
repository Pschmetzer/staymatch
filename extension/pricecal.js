// StayMatch – Preis-Kalender (IDEEN 281) aus dem lokalen Preisprotokoll (priceLog): je Suchort der Median je Nacht und Anreisetag.
// Nur das, was du selbst gesucht hast; es wird nichts abgefragt. Reine Funktionen ohne chrome.*.
(function (root) {
  // „/s/Gr%C3%A0cia--Barcelona/homes“ → „Gràcia, Barcelona“; andere Pfade (Wunschlisten) sind kein Ort
  function placeName(path) {
    const m = /^\/s\/([^/]+)/.exec(String(path || ''));
    if (!m) return null;
    let s = m[1];
    try { s = decodeURIComponent(s); } catch {}
    return s.split('--').map(x => x.replace(/[-_]+/g, ' ').trim()).filter(Boolean).join(', ') || null;
  }
  const valid = e => !!(e && placeName(e.path) && /^\d{4}-\d\d-\d\d$/.test(e.ci) && e.nights > 0 && e.med > 0 && typeof e.cur === 'string');
  const keyOf = e => e.path + '|' + e.cur;
  // Orte mit Zahl der Beobachtungen, die meisten zuerst
  function places(log) {
    const map = new Map();
    for (const e of (Array.isArray(log) ? log : []).filter(valid)) {
      const k = keyOf(e), x = map.get(k) || { key: k, path: e.path, cur: e.cur, name: placeName(e.path), n: 0 };
      x.n++; map.set(k, x);
    }
    return [...map.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  }
  // Je Anreisetag und Nächtezahl zählt die neueste Beobachtung
  function latest(log, key, month, nights) {
    const map = new Map();
    for (const e of (Array.isArray(log) ? log : []).filter(valid)) {
      if (keyOf(e) !== key || !e.ci.startsWith(month + '-') || (nights && e.nights !== nights)) continue;
      const k = e.ci + '|' + e.nights, old = map.get(k);
      if (!old || (e.at || 0) >= (old.at || 0)) map.set(k, e);
    }
    return [...map.values()];
  }
  // Kalender eines Monats: Wochen (Montag zuerst) mit { day, ci, med, nights, at } oder null außerhalb des Monats.
  // level: 'low' / 'high' für das günstigste und teuerste Drittel der beobachteten Tage.
  function monthCalendar(log, key, month, nights) {
    const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(month));
    if (!m) return null;
    const days = new Date(Date.UTC(+m[1], +m[2], 0)).getUTCDate(), lead = (new Date(Date.UTC(+m[1], +m[2] - 1, 1)).getUTCDay() + 6) % 7;
    const byDay = new Map();
    for (const e of latest(log, key, month, nights)) { const old = byDay.get(e.ci); if (!old || (e.at || 0) >= (old.at || 0)) byDay.set(e.ci, e); }
    const meds = [...byDay.values()].map(e => e.med).sort((a, b) => a - b);
    const lo = meds[Math.floor((meds.length - 1) / 3)], hi = meds[Math.ceil((meds.length - 1) * 2 / 3)];
    const cells = Array(lead).fill(null);
    for (let d = 1; d <= days; d++) {
      const ci = `${month}-${String(d).padStart(2, '0')}`, e = byDay.get(ci);
      const level = e && meds.length > 2 && lo < hi ? e.med <= lo ? 'low' : e.med >= hi ? 'high' : null : null;
      cells.push({ day: d, ci, med: e ? e.med : null, nights: e ? e.nights : null, at: e ? e.at || null : null, level });
    }
    while (cells.length % 7) cells.push(null);
    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return { weeks, observed: byDay.size };
  }
  // ---- Günstigster Zeitraum (IDEEN 282): „irgendwann im Mai, 4 Nächte“ ----
  const addDays = (ci, n) => new Date(Date.parse(ci + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  // Beobachtete Zeiträume mit genau dieser Nächtezahl ab heute, der günstigste zuerst (Median je Nacht × Nächte)
  function windows(log, key, month, nights, today) {
    const n = Math.floor(+nights);
    if (!(n >= 1 && n <= 30)) return [];
    return latest(log, key, month, n).filter(e => !today || e.ci >= today)
      .map(e => ({ ci: e.ci, co: addDays(e.ci, n), nights: n, med: e.med, total: e.med * n, at: e.at || null }))
      .sort((a, b) => a.total - b.total || a.ci.localeCompare(b.ci));
  }
  // Noch nicht angesehene Anreisetage (Montag und Donnerstag, so sind Werktage und Wochenende dabei), ab heute
  function candidates(log, key, month, nights, today, max = 8) {
    const n = Math.floor(+nights), cal = monthCalendar(log, key, month, n);
    if (!(n >= 1 && n <= 30) || !cal) return [];
    return cal.weeks.flatMap(w => [w[0], w[3]]).filter(x => x && x.med == null && (!today || x.ci >= today)).slice(0, max)
      .map(x => ({ ci: x.ci, co: addDays(x.ci, n) }));
  }
  // Suchseite zum Anklicken; das Plugin lädt von selbst nichts
  function searchUrl(path, win, lang) {
    if (!/^\/s\//.test(String(path))) return null;
    const u = new URL(lang === 'en' ? 'https://www.airbnb.com' : 'https://www.airbnb.de');
    u.pathname = path;
    u.search = new URLSearchParams({ checkin: win.ci, checkout: win.co }).toString();
    return u.href;
  }
  root.StayMatchPriceCal = { placeName, places, latest, monthCalendar, windows, candidates, searchUrl };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.StayMatchPriceCal;
})(typeof window !== 'undefined' ? window : globalThis);
