// StayMatch – optionale automatische Löschfrist für den Verlauf (R5-16). Reine Funktion, kein chrome.*.
// Standard: aus. Ausgenommen bleiben 👍-Unterkünfte und gebuchte. Alles lokal.
(function (root) {
  const MONTHS = [6, 12];
  const months = v => (MONTHS.includes(Number(v)) ? Number(v) : 0);
  // Schlüssel (l:<id>) der Einträge, deren letzter Besuch länger als die Frist her ist. Ohne lastSeen: nie löschen.
  function expiredKeys(all, m, now = Date.now()) {
    const n = months(m);
    if (!n || !all || typeof all !== 'object') return [];
    const cut = new Date(now); cut.setMonth(cut.getMonth() - n);
    return Object.entries(all)
      .filter(([k, v]) => k.startsWith('l:') && v && typeof v === 'object' && v.vote !== 1 && !v.booked && Number.isFinite(v.lastSeen) && v.lastSeen < cut.getTime())
      .map(([k]) => k);
  }
  root.StayMatchRetention = { MONTHS, months, expiredKeys };
})(typeof window !== 'undefined' ? window : globalThis);
