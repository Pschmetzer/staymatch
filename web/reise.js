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

  const api = { OCCASIONS, occasionGroup };
  root.StayMatchTrip = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
