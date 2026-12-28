// StayMatch Viertel-Finder: Rollkoffer-Wert (IDEEN 786). Kopfsteinpflaster, Treppen und Steigung zwischen Bahnhof und Viertel.
// Ins Netz geht nur auf Knopfdruck: der Korridor an OpenStreetMap (Overpass), Punkte der Luftlinie an Open-Meteo (Höhen).
// Rechnung ohne DOM, in Node testbar (StayMatchLuggage).
(function (root) {
  const C = root.StayMatchCore || require('./core.js');
  const P = root.StayMatchPlan || require('./plan.js');

  const CORRIDOR = 80, MAX_WALK = 3000, MIN_TAGGED = 100;
  const COBBLE = /^(sett|cobblestone|unhewn_cobblestone|cobblestone:flattened)$/;
  const MAIN_STATION = /hbf|hauptbahnhof|central|centraal|centrale|termini|sants|główn|hlavní|keleti|midi|\bhb\b|sbb/i;

  // Bahnhof der Anreise: ein Hauptbahnhof (bei mehreren der nächste), sonst der nächste Bahnhof
  function pickStation(stations, area) {
    const named = stations.filter(s => s.name);
    const main = named.filter(s => MAIN_STATION.test(s.name));
    return (main.length ? main : named).reduce((best, s) => (!best || C.distM(area, s) < C.distM(area, best) ? s : best), null);
  }
  const corridorQuery = (from, to) => `[out:json][timeout:60];way["highway"](around:${CORRIDOR},${from.lat.toFixed(5)},${from.lon.toFixed(5)},${to.lat.toFixed(5)},${to.lon.toFixed(5)});out tags geom;`;

  // Abstand (m) eines Punkts zur Strecke a–b, eben gerechnet (kurze Wege)
  function lineDist(p, a, b) {
    const ky = 111320, kx = ky * Math.cos(a.lat * Math.PI / 180);
    const bx = (b.lon - a.lon) * kx, by = (b.lat - a.lat) * ky, px = (p.lon - a.lon) * kx, py = (p.lat - a.lat) * ky;
    const u = Math.max(0, Math.min(1, (px * bx + py * by) / (bx * bx + by * by || 1)));
    return Math.hypot(px - u * bx, py - u * by);
  }
  // Wege im Korridor: Meter Kopfsteinpflaster und mit Angabe zum Belag, Zahl der Treppen. Nur Abschnitte nahe der Linie zählen.
  function surfaceFacts(ways, from, to) {
    let cobble = 0, tagged = 0, steps = 0;
    for (const way of ways || []) {
      const g = way.geometry || [], tags = way.tags || {};
      let inside = 0;
      for (let i = 1; i < g.length; i++) {
        const mid = { lat: (g[i - 1].lat + g[i].lat) / 2, lon: (g[i - 1].lon + g[i].lon) / 2 };
        if (lineDist(mid, from, to) <= CORRIDOR) inside += C.distM(g[i - 1], g[i]);
      }
      if (!inside) continue;
      if (tags.highway === 'steps') { steps++; continue; }
      if (!tags.surface) continue;
      tagged += inside;
      if (COBBLE.test(tags.surface)) cobble += inside;
    }
    return { cobble: Math.round(cobble), tagged: Math.round(tagged), steps, share: tagged >= MIN_TAGGED ? cobble / tagged : null };
  }

  // Stützpunkte etwa alle 150 m (Höhenmodell mit 90-m-Raster: enger misst nur Rauschen), höchstens 20
  function samplePoints(from, to) {
    const n = Math.max(2, Math.min(20, Math.round(C.distM(from, to) / 150) + 1));
    return Array.from({ length: n }, (_, i) => ({ lat: from.lat + (to.lat - from.lat) * i / (n - 1), lon: from.lon + (to.lon - from.lon) * i / (n - 1) }));
  }
  const elevationUrl = pts => `https://api.open-meteo.com/v1/elevation?latitude=${pts.map(p => p.lat.toFixed(5)).join(',')}&longitude=${pts.map(p => p.lon.toFixed(5)).join(',')}`;
  // Höhenmeter bergauf in Gehrichtung und steilster Abschnitt in Prozent; null ohne brauchbare Höhen
  function climbFacts(heights, meters) {
    if (!Array.isArray(heights) || heights.length < 2 || !heights.every(Number.isFinite)) return null;
    const step = meters / (heights.length - 1);
    let up = 0, grade = 0;
    for (let i = 1; i < heights.length; i++) {
      const d = heights[i] - heights[i - 1];
      if (d > 0) up += d;
      if (step > 0) grade = Math.max(grade, Math.abs(d) / step * 100);
    }
    return { up: Math.round(up), grade: Math.round(grade) };
  }
  // 0..100: Pflaster bis −45, Treppen bis −30, Anstieg (ab 10 Höhenmetern) bis −25
  function luggageScore({ share, steps }, climb) {
    return Math.round(100 - Math.min(45, (share || 0) * 100) - Math.min(30, steps * 3) - (climb ? Math.min(25, Math.max(0, climb.up - 10) * 0.7) : 0));
  }

  const api = { CORRIDOR, MAX_WALK, pickStation, corridorQuery, lineDist, surfaceFacts, samplePoints, elevationUrl, climbFacts, luggageScore };
  root.StayMatchLuggage = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  // ---------- Anzeige ----------
  const A = root.SMApp;
  if (typeof document === 'undefined' || !A || !document.getElementById('results')) return;
  const { t, locale } = root.StayMatchI18n;
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

  async function overpass(query) {
    let err;
    for (const url of C.OVERPASS_SERVERS) {
      try {
        const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(query), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(60000) });
        const text = await r.text();
        if (!r.ok || /^\s*</.test(text)) throw new Error(String(r.status));
        return text;
      } catch (e) { err = e; }
    }
    throw err;
  }
  const stations = new Map(); // bbox → Versprechen auf die Bahnhöfe der Stadt
  function stationsOf(bbox) {
    const k = bbox.join();
    if (!stations.has(k)) {
      const run = overpass(P.stationQuery(bbox)).then(text => P.parsePoints(text, ['name']));
      stations.set(k, run);
      run.catch(() => stations.delete(k));
    }
    return stations.get(k);
  }
  const km = m => (m / 1000).toLocaleString(locale(), { maximumFractionDigits: 1 });

  async function check(area, bbox) {
    const station = pickStation(await stationsOf(bbox), area);
    if (!station) return t('OpenStreetMap kennt hier keinen Bahnhof.');
    const meters = C.distM(station, area);
    if (meters > MAX_WALK) return t('Vom Bahnhof {name} sind es {km} km Luftlinie: zu weit zum Ziehen, nehmt Bahn oder Taxi.', { name: station.name, km: km(meters) });
    const ways = JSON.parse(await overpass(corridorQuery(station, area))).elements;
    const surface = surfaceFacts(ways, station, area);
    let climb = null;
    try {
      const r = await fetch(elevationUrl(samplePoints(station, area)), { signal: AbortSignal.timeout(20000) });
      if (r.ok) climb = climbFacts((await r.json()).elevation, meters);
    } catch (e) { console.debug(e); }
    const score = luggageScore(surface, climb);
    const word = score >= 75 ? t('rollt gut') : score >= 50 ? t('holprig') : t('mühsam');
    return [
      t('Rollkoffer-Wert {score} von 100 ({word}), {m} m Luftlinie ab {name}.', { score, word, m: Math.round(meters), name: station.name }),
      surface.share == null ? t('Zum Pflaster fehlen hier Angaben.') : t('Kopfsteinpflaster: {n} % der Wege mit Angabe zum Belag.', { n: Math.round(surface.share * 100) }),
      t('Treppen am Weg: {n}.', { n: surface.steps }),
      climb ? t('Bergauf {up} m, steilstes Stück etwa {grade} %.', climb) : t('Die Steigung ließ sich nicht laden.'),
      t('Gemessen entlang der Luftlinie, nicht entlang einer Route.'),
    ].join(' ');
  }

  const done = new Map(); // Bahnhofsuche je Viertel: Ergebnis bleibt beim Neuzeichnen stehen
  addEventListener('staymatch:render', () => {
    const v = A.view(), d = A.data();
    if (!v || !d) return;
    v.ranked.forEach((a, i) => {
      const art = document.getElementById('area-' + i); if (!art) return;
      art.querySelector('.luggage')?.remove();
      const key = `${a.lat},${a.lon}`;
      const out = el('p', { className: 'muted', textContent: done.get(key) || '' }); out.setAttribute('role', 'status');
      const btn = el('button', { type: 'button', className: 'link', textContent: t('🧳 Weg vom Bahnhof prüfen') });
      btn.title = t('Fragt OpenStreetMap und Open-Meteo (Höhen): Koordinaten zwischen Bahnhof und Viertel und deine IP-Adresse.');
      const note = el('span', { className: 'muted', textContent: ' ' + t('(fragt OpenStreetMap und Open-Meteo)') });
      btn.onclick = async () => {
        btn.disabled = true; out.textContent = t('OpenStreetMap wird gefragt …');
        try { const text = await check(a, d.geo.bbox); done.set(key, text); out.textContent = text; }
        catch (e) { console.debug(e); out.textContent = t('OpenStreetMap hat nicht geantwortet. Bitte später nochmal versuchen.'); }
        finally { btn.disabled = false; }
      };
      art.querySelector('.actions')?.before(el('div', { className: 'luggage' }, btn, note, out));
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);
