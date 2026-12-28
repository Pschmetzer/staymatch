// StayMatch – Web Worker für scoreAreas (Großstadt: 250 Viertel × 14 000 Orte), damit die Seite beim Tippen nicht hängt.
// Lädt denselben Kern wie die Seite (core.js, scoring.js; Adressen kommen mit ?core=…&scoring=… von app.js).
// 'data': Viertel und Orte einmal übergeben; 'score': nur noch der Radius. Antwort: pro Viertel counts, sums, nearest, norm.
'use strict';
const params = new URL(self.location.href).searchParams;
importScripts(params.get('core') || 'core.js', params.get('scoring') || 'scoring.js');
let areas = [], pois = [];
self.onmessage = (e) => {
  const m = e.data || {};
  if (m.type === 'data') { areas = m.areas; pois = m.pois; pois.sites = m.sites; return; }
  if (m.type !== 'score') return;
  try {
    self.StayMatch.scoreAreas(areas, pois, m.radius);
    self.postMessage({ type: 'scored', id: m.id, res: areas.map(a => ({ counts: a.counts, sums: a.sums, nearSums: a.nearSums, nearest: a.nearest, junction: a.junction, garages: a.garages, church: a.church, flight: a.flight, norm: a.norm, nearNorm: a.nearNorm, reach: a.reach, reachSums: a.reachSums })) });
  } catch (err) { self.postMessage({ type: 'error', id: m.id, message: String(err && err.message || err) }); }
};
