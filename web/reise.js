// StayMatch Viertel-Finder: Rechnungen rund um die Reise (Anlass, Alter, Rollen, Tagesplan, Orte am Abend, Bewertungen).
// Ohne DOM und in Node testbar (StayMatchTrip). Anzeige in reise-ui.js.
(function (root) {
  // ---------- Anlass-Vorlagen ----------
  // size: Gruppengröße, wenn noch allein geplant wird (sonst bleiben Namen und Anzahl); types: reihum verteilt
  const OCCASIONS = {
    bachelor: { size: 6, types: ['party', 'party', 'nightowl', 'party', 'foodie', 'sights'], wishes: ['whole'] },
    birthday: { size: 5, types: ['foodie', 'party', 'chill', 'sights', 'foodie'], wishes: ['whole'] },
    offsite: { size: 6, types: ['sights', 'foodie', 'chill'], wishes: ['wifi'] },
    family: { size: 2, types: ['family', 'family', 'chill'], wishes: ['whole', 'quiet'], kids: 2 },
    couple: { size: 2, types: ['romantic'], wishes: ['whole', 'quiet'] },
  };
  const MAX_PEOPLE = 30;
  // Neue Gruppe für einen Anlass. name(n): Name der n-ten neuen Person. Eigene Regler und Vetos der Personen entfallen mit dem neuen Typ.
  function occasionGroup(id, people, name) {
    const o = Object.hasOwn(OCCASIONS, id) ? OCCASIONS[id] : null;
    if (!o) return null;
    const n = people.length > 1 ? Math.min(people.length, MAX_PEOPLE) : o.size;
    const list = Array.from({ length: n }, (_, i) => ({ name: people[i] ? people[i].name : name(i + 1), type: o.types[i % o.types.length] }));
    return { people: list, wishes: o.wishes, kids: o.kids || 0 };
  }

  // ---------- Altersgerecht: Kinder, Babys, Großeltern ----------
  const lib = () => { if (!root.StayMatch && typeof require === 'function') require('./scoring.js'); return root.StayMatch; };
  // Nächster Ort mit passenden Tags in Metern (Luftlinie), null = keiner
  function nearestM(from, places, ok) {
    let best = Infinity;
    for (const p of places) if (ok(p)) best = Math.min(best, lib().distM(from, p));
    return best === Infinity ? null : Math.round(best);
  }
  const isPharmacy = p => p.kind === 'pharmacy' || !!(p.tags && p.tags.amenity === 'pharmacy');
  const isPlayground = p => !!(p.tags && p.tags.leisure === 'playground');
  const LOUD = 15; // ab so vielen Bars und Clubs im Umkreis kann es abends laut werden
  // Kennzahlen eines Viertels für junge und alte Mitreisende. score 0..100: je höher, desto passender (nur zum Vergleich untereinander).
  function ageFacts(a, places, r, { kids = 0, babys = 0, seniors = 0 } = {}) {
    if (!(kids || babys || seniors)) return null;
    const c = a.counts || {}, bars = (c.party || 0) + (c.clubs || 0), transit = a.nearest ? a.nearest.transit : null;
    const playgrounds = places.filter(p => isPlayground(p) && lib().distM(a, p) <= r).length;
    const pharmacy = nearestM(a, places, isPharmacy);
    const near = (m, good, bad) => m == null ? 0 : Math.max(0, Math.min(1, (bad - m) / (bad - good)));
    const parts = [1 - Math.min(1, bars / (2 * LOUD)), near(pharmacy, 200, 1200)];
    if (kids || babys) parts.push(Math.min(1, playgrounds / 5));
    if (seniors) parts.push(near(transit, 200, 1000));
    return { kids: kids + babys, seniors, bars, loud: bars >= LOUD, playgrounds, pharmacy, transit, score: Math.round(100 * parts.reduce((x, y) => x + y, 0) / parts.length) };
  }

  const api = { OCCASIONS, occasionGroup, ageFacts, nearestM };
  root.StayMatchTrip = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
