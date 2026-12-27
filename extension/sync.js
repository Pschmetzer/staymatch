// StayMatch – Einstellungen über das Chrome-Konto abgleichen (chrome.storage.sync). Nur mit settings.sync === true (Optionen).
// Abgeglichen wird nur diese Liste von Anzeige-Einstellungen. Nie: Verlauf, Notizen, Reise, Namen, freie Panel-Position,
// Pause, Erinnerung (braucht je Gerät eine Berechtigung) und das automatische Löschen (träfe den Verlauf anderer Geräte).
(function (root) {
  const KEY = 'prefs';
  const bool = v => typeof v === 'boolean';
  const oneOf = (...list) => v => list.includes(v);
  const FIELDS = {
    lang: oneOf('de', 'en'), theme: oneOf('auto', 'light', 'dark'), fontScale: v => Number.isFinite(v) && v >= 0.5 && v <= 2,
    panelSide: oneOf('left', 'right'), topN: oneOf(3, 5), badge: bool, showBadges: bool, sameTab: bool, sortCards: bool, hideUnfit: bool,
    scoreOnly: bool, blind: bool, panelPhotos: bool,
    share: v => !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length <= 5 && Object.values(v).every(bool),
  };
  const pick = s => Object.fromEntries(Object.entries(FIELDS).filter(([k, ok]) => ok(s?.[k])).map(([k]) => [k, s[k]]));
  const same = (a, b) => JSON.stringify(pick(a)) === JSON.stringify(pick(b));

  // Lokale Einstellungen mit dem Stand aus dem Konto: ein fehlender Schlüssel heißt „Standard“ und wird auch hier entfernt
  function merge(local, remote) {
    const next = { ...local };
    for (const k of Object.keys(FIELDS)) delete next[k];
    Object.assign(next, pick(remote));
    if (next.panelSide !== local?.panelSide) delete next.panelPos; // Andocken verwirft die freie Position (wie in den Optionen)
    return next;
  }

  function create(chrome) {
    let q = Promise.resolve();
    const run = fn => (q = q.then(fn).catch(() => {})); // nacheinander; Fehler (Kontingent, Sync aus) lassen lokal alles stehen
    const local = async () => (await chrome.storage.local.get('settings')).settings || {};
    const remote = async () => (await chrome.storage.sync.get(KEY))[KEY];
    async function pull() {
      const s = await local(), r = await remote();
      if (s.sync !== true || !r) return false;
      if (!same(s, r)) await chrome.storage.local.set({ settings: merge(s, r) });
      return true;
    }
    async function push() {
      const s = await local();
      if (s.sync !== true) return;
      const r = await remote();
      if (!r || !same(s, r)) await chrome.storage.sync.set({ [KEY]: pick(s) });
    }
    // Beim Browserstart und beim Einschalten gewinnt der Stand im Konto; ist dort nichts, wird der hiesige hochgeladen
    const reconcile = () => run(async () => { if (!(await pull())) await push(); });
    function onChanged(changes, area) {
      if (area === 'sync') return changes[KEY]?.newValue ? run(pull) : q;
      const c = area === 'local' && changes.settings;
      if (!c) return q;
      const was = c.oldValue?.sync === true, is = c.newValue?.sync === true;
      if (is && !was) return reconcile();
      if (was && !is) return run(() => chrome.storage.sync.remove(KEY)); // Ausschalten nimmt die Kopie wieder aus dem Konto
      return is && !same(c.oldValue, c.newValue) ? run(push) : q;
    }
    return { reconcile, onChanged };
  }
  root.StayMatchSync = { KEY, pick, merge, create };
})(typeof window !== 'undefined' ? window : globalThis);
