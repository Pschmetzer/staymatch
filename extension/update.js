// StayMatch – Hinweis „Neue Version“ für das von Hand geladene Plugin (IDEEN 390). Die einzige eigene Anfrage der Erweiterung:
// höchstens einmal pro Woche, beim Öffnen des Popups, staymatch.pro/version.json, ohne Cookies und Referrer, es wird nichts mitgeschickt.
// Aus dem Chrome Web Store installiert (update_url im Manifest) aktualisiert Chrome selbst, dann passiert hier nichts.
(function (root) {
  const VERSION_URL = 'https://staymatch.pro/version.json', WEEK = 7 * 864e5;
  const parts = v => typeof v === 'string' && /^\d{1,4}(\.\d{1,4}){2}$/.test(v) ? v.split('.').map(Number) : null;
  function newer(a, b) {
    const x = parts(a), y = parts(b);
    if (!x || !y) return false;
    const i = x.findIndex((n, k) => n !== y[k]);
    return i >= 0 && x[i] > y[i];
  }
  const manual = () => { const m = root.chrome?.runtime?.getManifest?.(); return m?.version && !m.update_url ? m : null; };
  // Liefert die neuere Versionsnummer oder null
  async function check(now = Date.now()) {
    const m = manual();
    if (!m) return null;
    const { settings, updateCheck } = await chrome.storage.local.get(['settings', 'updateCheck']);
    if (settings?.updateCheck === false) return null;
    let { at, latest } = updateCheck || {};
    if (!(at <= now && now - at < WEEK)) {
      // Zeitpunkt vor dem Abruf merken: ohne Netz nicht bei jedem Öffnen erneut fragen
      await chrome.storage.local.set({ updateCheck: { at: now, latest } });
      try {
        const res = await fetch(VERSION_URL, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) });
        const v = res.ok ? (await res.json())?.version : null;
        if (parts(v)) { latest = v; await chrome.storage.local.set({ updateCheck: { at: now, latest } }); }
      } catch {}
    }
    return newer(latest, m.version) ? latest : null;
  }
  root.StayMatchUpdate = { VERSION_URL, WEEK, newer, manual, check };
})(typeof window !== 'undefined' ? window : globalThis);
