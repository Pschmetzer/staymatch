// Orte auf der Karte: je Kategorie eine eigene Farbe UND Form (R6-249: nicht nur Farbe), für Marker und Filter-Legende
(function () {
  const POI_COLORS = { car: '#5b6770', party: '#e0475b', chill: '#2fbf85', sights: '#7c6cf0', food: '#e6a23c', transit: '#4aa3df', shop: '#d36bd0', sport: '#3fb6b2', kids: '#f2c230', arts: '#c2562d', photo: '#e0709a', lux: '#b8860b', clubs: '#9b2fae', daily: '#8a6d3b' };
  // Eckpunkte im Einheitskreis: abwechselnd Außen- und Innenradius (star), Winkel in Grad (0 = rechts, -90 = oben)
  const poly = (n, turn = 0, size = 1, inner = size) => Array.from({ length: n }, (_, i) => { const w = (turn + i * 360 / n) * Math.PI / 180, q = i % 2 ? inner : size; return [+(q * Math.cos(w)).toFixed(2), +(q * Math.sin(w)).toFixed(2)]; });
  const PLUS = [[-.4, -1.1], [.4, -1.1], [.4, -.4], [1.1, -.4], [1.1, .4], [.4, .4], [.4, 1.1], [-.4, 1.1], [-.4, .4], [-1.1, .4], [-1.1, -.4], [-.4, -.4]];
  const circle = poly(16), square = poly(4, 45, 1.2), diamond = poly(4, -90, 1.25), up = poly(3, -90, 1.3), down = poly(3, 90, 1.3);
  const cross = PLUS.map(([x, y]) => [+((x - y) * .707).toFixed(2), +((x + y) * .707).toFixed(2)]);
  // [Ecken, hohl]
  const SHAPES = { party: [up], chill: [circle], sights: [poly(10, -90, 1.4, .6)], food: [square], transit: [square, true], shop: [diamond], sport: [PLUS], kids: [circle, true], arts: [down], photo: [diamond, true], lux: [up, true], clubs: [cross], daily: [down, true], car: [cross, true] };
  const color = k => POI_COLORS[k] || '#888'; // neue Kategorie ohne Farbe: grau statt unsichtbar (R6-311)
  const shape = k => SHAPES[k] || [circle];
  const style = k => ({ color: color(k), weight: shape(k)[1] ? 2.5 : 1, fillOpacity: shape(k)[1] ? 0.15 : 0.85 });

  function icon(k) {
    // Nur d und fill (mehr lässt die Trusted-Types-Policy nicht durch): das Loch einer hohlen Form läuft gegen den Außenrand
    const [pts, hollow] = shape(k), path = (list, f) => 'M' + list.map(([x, y]) => `${+(x * f).toFixed(1)} ${+(y * f).toFixed(1)}`).join('L') + 'Z';
    const d = path(pts, 5) + (hollow ? path([...pts].reverse(), 2.5) : '');
    return `<svg class="poimark" viewBox="-8 -8 16 16" aria-hidden="true"><path d="${d}" fill="${color(k)}"/></svg>`;
  }
  let Shape; // Leaflet lädt erst beim ersten Kartenbedarf
  function marker(p, renderer) {
    Shape = Shape || L.CircleMarker.extend({
      _updatePath() { // wie Leaflets Canvas-Kreis, nur mit eigenem Umriss
        const c = this._renderer; if (!c._drawing || this._empty()) return;
        const o = this._point, q = this._radius, x = c._ctx;
        x.beginPath(); this.options.points.forEach(([dx, dy], i) => x[i ? 'lineTo' : 'moveTo'](o.x + dx * q, o.y + dy * q)); x.closePath();
        c._fillStroke(x, this);
      },
    });
    return new Shape([p.lat, p.lon], { renderer, radius: 5, points: shape(p.cat)[0], ...style(p.cat) });
  }
  // R6-251: höchstens max Punkte, reihum je gezeigtem Viertel und Kategorie, darin die nächsten zuerst (nicht in Datenreihenfolge).
  // cnt zählt alle Orte je Kategorie in den gezeigten Vierteln (für die Schalter).
  function pick(pois, areas, r, on, max = 1500) {
    const cell = r / 111320, idx = new Map(), cnt = {}, by = new Map(); // Raster der Viertel: nicht jede Entfernung neu rechnen
    areas.forEach((a, i) => { const k = `${Math.floor(a.lat / cell)},${Math.floor(a.lon / cell)}`; (idx.get(k) || idx.set(k, []).get(k)).push([a, i]); });
    for (const p of pois) {
      const y = Math.floor(p.lat / cell), x = Math.floor(p.lon / cell);
      let best = -1, bd = Infinity;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) for (const [a, i] of idx.get(`${y + dy},${x + dx}`) || []) { const d = StayMatch.distM(a, p); if (d <= r && d < bd) { bd = d; best = i; } }
      if (best < 0) continue;
      cnt[p.cat] = (cnt[p.cat] || 0) + 1;
      if (!on.includes(p.cat)) continue;
      const k = `${best} ${p.cat}`; (by.get(k) || by.set(k, []).get(k)).push([bd, p]);
    }
    const lists = [...by].sort((a, b) => parseInt(a[0], 10) - parseInt(b[0], 10)).map(([, l]) => l.sort((a, b) => a[0] - b[0])), dots = [];
    for (let n = 0, more = true; more && dots.length < max; n++) {
      more = false;
      for (const l of lists) if (n < l.length && dots.length < max) { dots.push(l[n][1]); more = true; }
    }
    return { dots, cnt };
  }
  window.SMMap = { icon, marker, pick, shape };
})();
