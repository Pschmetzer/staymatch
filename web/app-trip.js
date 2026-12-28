// StayMatch Viertel-Finder: Reisezeit prüfen (Wetter, Feiertage, Großereignisse),
// Stadtvorschläge beim Tippen und Viertel-Grenzen auf der Karte. Wetter und Feiertage werden erst nach Klick gefragt (wie die Kartenkacheln).
(function () {
  const A = window.SMApp, SM = window.StayMatch, { t } = window.StayMatchI18n;
  const $ = id => document.getElementById(id);
  const TIMEOUT_MS = 8000, FORECAST_DAYS = 15; // Open-Meteo liefert 16 Tage ab heute
  const iso = d => d.toISOString().slice(0, 10);
  const shift = (day, days) => iso(new Date(Date.parse(day) + days * 864e5));
  const yearsBack = (day, n) => `${+day.slice(0, 4) - n}${day.slice(4) === '-02-29' ? '-02-28' : day.slice(4)}`;

  async function getJson(url, ctrl = new AbortController()) {
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error(r.status);
      return await r.json();
    } finally { clearTimeout(timer); }
  }

  // Innerhalb der Vorhersage: Vorhersage; sonst dieselben Tage aus dem letzten vollständig vergangenen Jahr (als Anhaltspunkt)
  function weatherRequest(geo, from, to, today) {
    const past = from > shift(today, FORECAST_DAYS);
    let back = 0;
    if (past) do back++; while (yearsBack(to, back) > shift(today, -7));
    const start = past ? yearsBack(from, back) : from, end = past ? yearsBack(to, back) : (to > shift(today, FORECAST_DAYS) ? shift(today, FORECAST_DAYS) : to);
    const host = past ? 'https://archive-api.open-meteo.com/v1/archive' : 'https://api.open-meteo.com/v1/forecast';
    return { past, year: past ? +start.slice(0, 4) : 0, url: `${host}?latitude=${(+geo.lat).toFixed(2)}&longitude=${(+geo.lon).toFixed(2)}&daily=precipitation_sum,temperature_2m_max&timezone=auto&start_date=${start}&end_date=${end}` };
  }
  const WET_MM = 1, RAINY_SHARE = 0.4;
  function weatherSummary(json) {
    const d = json && json.daily, num = x => typeof x === 'number' && Number.isFinite(x);
    const rain = (d && Array.isArray(d.precipitation_sum) ? d.precipitation_sum : []).filter(num);
    const temp = (d && Array.isArray(d.temperature_2m_max) ? d.temperature_2m_max : []).filter(num);
    if (!rain.length || !temp.length) return null;
    const wet = rain.filter(x => x >= WET_MM).length;
    return { days: rain.length, wet, tmax: Math.round(temp.reduce((a, b) => a + b, 0) / temp.length), rainy: wet / rain.length >= RAINY_SHARE };
  }
  // Orte, die bei Regen taugen: Essen, Cafés, Kultur, Läden, Museen und Galerien im Umkreis
  const indoor = p => p.cat === 'food' || p.cat === 'arts' || p.cat === 'shop' || /^(cafe)$/.test(p.tags && p.tags.amenity) || /^(museum|gallery)$/.test(p.tags && p.tags.tourism);
  function indoorBest(areas, pois, r) {
    const inside = pois.filter(indoor);
    let best = null;
    for (const a of areas.slice(0, 5)) {
      const n = new Set(inside.filter(p => SM.distM(a, p) <= r).map(p => `${p.lat},${p.lon}`)).size;
      if (n && (!best || n > best.n)) best = { name: a.name, n };
    }
    return best;
  }

  // Große jährliche Ereignisse: ungefähres Fenster (MM-TT), in dem sie üblicherweise liegen. Keine Termine eines bestimmten Jahres;
  // „easter“ = Karwoche bis Ostermontag. Namen sind Eigennamen und bleiben unübersetzt. Von Hand gepflegt, bewusst kurz.
  const EVENTS = {
    amsterdam: [['King’s Day', '04-26', '04-27'], ['Pride Amsterdam', '07-25', '08-08'], ['Amsterdam Dance Event', '10-13', '10-25']],
    antwerpen: [['Tomorrowland (Boom)', '07-17', '07-28']],
    barcelona: [['Mobile World Congress', '02-23', '03-07'], ['Sant Joan', '06-23', '06-24'], ['La Mercè', '09-20', '09-25']],
    berlin: [['Berlinale', '02-07', '02-23'], ['ITB', '03-02', '03-12'], ['IFA', '09-01', '09-10'], ['Silvester', '12-28', '01-01']],
    bologna: [['Bologna Children’s Book Fair', '03-25', '04-15'], ['Cersaie', '09-20', '09-30']],
    brussel: [['Plaisirs d’Hiver', '11-28', '01-04']],
    budapest: [['Sziget Festival', '08-05', '08-15'], ['Advent / Christkindlmarkt', '11-15', '12-31']],
    lissabon: [['Santo António', '06-12', '06-13'], ['Web Summit', '11-01', '11-16']],
    madrid: [['San Isidro', '05-10', '05-18'], ['Orgullo (Pride)', '06-27', '07-07']],
    malaga: [['Semana Santa', 'easter'], ['Feria de Málaga', '08-12', '08-24']],
    muenchen: [['Oktoberfest', '09-16', '10-06']],
    paris: [['Fashion Week', '02-24', '03-10'], ['Roland-Garros', '05-20', '06-10'], ['Fête de la Musique', '06-21', '06-21'], ['Fashion Week', '09-22', '10-06']],
    prag: [['Prague Spring', '05-12', '06-03'], ['Advent / Christkindlmarkt', '11-29', '01-06']],
    rom: [['Pasqua / Semana Santa', 'easter']],
    salzburg: [['Salzburger Festspiele', '07-18', '08-31'], ['Advent / Christkindlmarkt', '11-20', '12-24']],
    wien: [['Donauinselfest', '06-20', '07-06'], ['Advent / Christkindlmarkt', '11-15', '12-26'], ['Silvester', '12-28', '01-01']],
    zurich: [['Sechsel\u00e4uten', '04-13', '04-27'], ['Street Parade', '08-07', '08-15']],
  };
  const ALIAS = { munchen: 'muenchen', 'm\u00fcnchen': 'muenchen', munich: 'muenchen' };
  function easterSunday(y) { // gregorianisch (Meeus/Jones/Butcher)
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
    return `${y}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String(n % 31 + 1).padStart(2, '0')}`;
  }
  // Ereignisse, deren Fenster die Nächte von from bis to berührt (auch über den Jahreswechsel)
  function eventsIn(cities, from, to) {
    const list = cities.map(c => ALIAS[c] || c).map(c => Object.hasOwn(EVENTS, c) ? EVENTS[c] : null).find(Boolean) || [];
    if (!(to > from)) return [];
    const last = shift(to, -1), y0 = +from.slice(0, 4), names = [];
    for (const [name, a, b] of list) for (let y = y0 - 1; y <= +last.slice(0, 4); y++) {
      const start = a === 'easter' ? shift(easterSunday(y), -7) : `${y}-${a}`;
      const end = a === 'easter' ? shift(easterSunday(y), 1) : `${b < a ? y + 1 : y}-${b}`;
      if (start <= last && end >= from) { names.push(name); break; }
    }
    return [...new Set(names)];
  }

  // Ländercode: bekannte Städte ohne Abfrage, sonst Rückwärtssuche bei Photon
  const COUNTRY = { antwerpen: 'be', brussel: 'be', bologna: 'it', malaga: 'es', palma: 'es', salzburg: 'at', warschau: 'pl', zurich: 'ch' };
  async function countryOf(d) {
    const known = [d.q, d.label].map(c => (Object.hasOwn(COUNTRY, c) ? COUNTRY[c] : SM.cityCountry(c))).find(Boolean);
    if (known) return known.toUpperCase();
    const j = await getJson(`https://photon.komoot.io/reverse?lat=${(+d.geo.lat).toFixed(2)}&lon=${(+d.geo.lon).toFixed(2)}`);
    const cc = String(j && j.features && j.features[0] && j.features[0].properties && j.features[0].properties.countrycode || '');
    if (!/^[a-z]{2}$/i.test(cc)) throw new Error('kein Land');
    return cc.toUpperCase();
  }
  // Landesweite Feiertage an den Tagen der Reise (einschließlich Abreisetag)
  function holidaysIn(list, from, to) {
    return (Array.isArray(list) ? list : []).filter(h => h && h.global !== false && typeof h.date === 'string' && h.date >= from && h.date <= to)
      .map(h => ({ date: h.date, name: String(h.localName || h.name || '').slice(0, 80) })).filter(h => h.name);
  }
  async function holidays(d, from, to) {
    const cc = await countryOf(d), years = [...new Set([from.slice(0, 4), to.slice(0, 4)])];
    const lists = await Promise.all(years.map(y => getJson(`https://date.nager.at/api/v3/PublicHolidays/${y}/${cc}`)));
    if (!lists.every(Array.isArray)) throw new Error('leer');
    return holidaysIn(lists.flat(), from, to);
  }

  const box = document.createElement('div');
  box.id = 'tripBox'; box.className = 'card xbox'; box.hidden = true;
  box.innerHTML = `<h2>${t('Reisezeit prüfen')}</h2><p class="warn" id="tripEvents" role="status" hidden></p><div id="tripOut" role="status" aria-live="polite"></div>
    <button type="button" class="link" id="tripGo">${t('Wetter und Feiertage für den Zeitraum laden')}</button>
    <p class="hint">${t('Dabei gehen die Koordinaten der Stadt, die Reisedaten und deine IP-Adresse an Open-Meteo, das Land und die Jahre an Nager.Date. Für unbekannte Städte bestimmt Photon das Land.')}</p>`;
  $('compare').before(box);

  let shown = '', seq = 0;
  const stay = () => ({ from: $('checkin').value, to: $('checkout').value });
  const key = () => { const d = A.data(), s = stay(); return d ? `${d.q}|${s.from}|${s.to}` : ''; };
  const line = (text, cls) => Object.assign(document.createElement('p'), { textContent: text, className: cls || '' });
  // Sagt dem Regenplan (app-reise.js), ob das geladene Wetter nass ist; null nimmt den Hinweis zurück
  const announceRain = detail => dispatchEvent(new CustomEvent('staymatch:rain', { detail }));

  async function load() {
    const d = A.data(), v = A.view(), s = stay(), k = key(), id = ++seq, out = $('tripOut');
    if (!d || !v || !s.from || !(s.to > s.from)) return;
    $('tripGo').disabled = true; out.replaceChildren(line(t('Lädt …'), 'muted'));
    let rain = null;
    const lines = [], days = holidays(d, s.from, s.to).then(list => {
      if (!list.length) return line(t('Keine landesweiten Feiertage in diesem Zeitraum.'));
      const fmt = new Intl.DateTimeFormat(window.StayMatchI18n.locale(), { day: 'numeric', month: 'long', timeZone: 'UTC' });
      return line(t('📅 Feiertage: {list}. Museen und Geschäfte können geschlossen sein oder anders öffnen, vorher prüfen.', { list: list.map(h => `${h.name} (${fmt.format(new Date(h.date))})`).join(', ') }), 'warn');
    }).catch(e => { console.debug(e); return line(t('Feiertage gerade nicht abrufbar.'), 'warn'); });
    try {
      const q = weatherRequest(d.geo, s.from, s.to, iso(new Date()));
      const w = weatherSummary(await getJson(q.url));
      if (!w) throw new Error('leer');
      const values = { wet: w.wet, days: w.days, t: w.tmax, year: q.year };
      if (w.rainy) rain = { wet: w.wet, days: w.days, year: q.year };
      lines.push(line(q.past ? t('So war es {year} in diesen Tagen: an {wet} von {days} Tagen Regen, tagsüber im Schnitt {t} °C. Eine Vorhersage gibt es erst rund zwei Wochen vorher.', values)
        : t('Vorhersage: an {wet} von {days} Tagen Regen, tagsüber im Schnitt {t} °C.', values)));
      const best = w.rainy && indoorBest(v.ranked, v.pois, v.r);
      if (best) lines.push(line(t('☔ Eher nass: Von den besten Vierteln hat {name} die meisten Orte drinnen ({n} Lokale, Läden, Museen und Kinos im Umkreis).', best)));
    } catch (e) { console.debug(e); lines.push(line(t('Wetter gerade nicht erreichbar. Bitte später nochmal versuchen.'), 'warn')); }
    lines.push(await days);
    if (id !== seq) return; // Stadt oder Daten haben sich geändert
    $('tripGo').disabled = false; out.replaceChildren(...lines);
    announceRain(rain);
  }
  $('tripGo').onclick = load;

  function drawEvents() {
    const d = A.data(), s = stay(), el = $('tripEvents');
    const names = d && s.from && s.to ? eventsIn([d.q, ...SM.cityKeys(d.label), ...SM.cityKeys(d.geo.name)], s.from, s.to) : [];
    el.hidden = !names.length;
    const text = names.length ? t('🎪 Um diese Zeit ist meist {list}: Preise steigen, Viertel sind voll. Termine selbst prüfen und früh buchen.', { list: names.join(', ') }) : '';
    if (el.textContent !== text) el.textContent = text;
  }
  function sync() {
    box.hidden = !A.data() || !A.view() || !$('results').children.length;
    const k = key();
    drawEvents();
    if (k === shown) return;
    shown = k; seq++; $('tripGo').disabled = false; $('tripOut').replaceChildren(); announceRain(null);
  }
  addEventListener('staymatch:render', () => { try { sync(); } catch (e) { console.debug(e); } });
  for (const id of ['checkin', 'checkout']) $(id).addEventListener('change', () => sync());

  // ---- Stadtvorschläge (Photon; Nominatim verbietet Autocomplete) ----
  // Sparsam: ab 3 Zeichen, erst nach einer Tipp-Pause, nur wenn keine vorab geladene Stadt passt, jede Eingabe einmal, nicht im Datensparmodus
  const PAUSE_MS = 400, MIN_CHARS = 3;
  const norm = window.StayMatchCore.normCity;
  function placeNames(json) {
    const names = (json && Array.isArray(json.features) ? json.features : []).map(f => f && f.properties)
      .filter(p => p && typeof p.name === 'string').map(p => [p.name, p.country].filter(x => typeof x === 'string' && x).join(', ').slice(0, 80));
    return [...new Set(names)].slice(0, 6);
  }
  const suggested = new Map();
  let typing = null, asking = null;
  function offer(names) {
    let list = $('cityList');
    if (!list) { list = Object.assign(document.createElement('datalist'), { id: 'cityList' }); document.body.appendChild(list); $('city').setAttribute('list', 'cityList'); }
    list.querySelectorAll('[data-remote]').forEach(o => o.remove());
    for (const value of names) { const o = document.createElement('option'); o.value = value; o.setAttribute('data-remote', ''); list.appendChild(o); }
  }
  function suggest() {
    clearTimeout(typing); if (asking) asking.abort();
    const q = $('city').value.trim(), n = norm(q), options = [...($('cityList') ? $('cityList').querySelectorAll('option') : [])];
    if (q.length < MIN_CHARS || q.length > 60 || navigator.connection?.saveData || options.some(o => o.value === q)) return;
    if (options.some(o => !o.hasAttribute('data-remote') && norm(o.value).startsWith(n))) return offer([]);
    if (suggested.has(n)) return offer(suggested.get(n));
    typing = setTimeout(async () => {
      asking = new AbortController();
      try {
        const lang = document.documentElement.lang === 'en' ? 'en' : 'de';
        const names = placeNames(await getJson(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lang=${lang}&osm_tag=place:city&osm_tag=place:town`, asking));
        suggested.set(n, names);
        if ($('city').value.trim() === q) offer(names);
      } catch (e) { console.debug(e); } // ohne Vorschläge tippt man weiter
    }, PAUSE_MS);
  }
  $('city').addEventListener('input', suggest);

  // ---- Viertel-Grenze als Fläche (Nominatim, eine Anfrage je Klick und Viertel) ----
  // Nur ein Treffer mit Fläche, gleichem Namen und in der Nähe: sonst lieber der Kreis als ein falsches Gebiet
  const NEAR_M = 2500;
  function areaShape(results, area) {
    const hit = (Array.isArray(results) ? results : []).find(h => h && h.geojson && /^(Multi)?Polygon$/.test(h.geojson.type)
      && norm(String(h.display_name || '').split(',')[0]) === norm(area.name) && SM.distM(area, { lat: +h.lat, lon: +h.lon }) <= NEAR_M);
    return hit ? hit.geojson : null;
  }
  const shapes = new Map(); // Antworten je Viertel (null: OSM kennt keine Fläche)
  const drawn = new Map(); // gezeigte Flächen je Viertel
  let map = null, shapeData = null;
  addEventListener('staymatch:map', e => { map = e.detail; });
  // Der Wertungskreis weicht der Fläche und kommt beim Ausblenden zurück
  function hideCircle(entry) {
    map.eachLayer(l => { if (l instanceof window.L.Circle && l.getRadius() === entry.r && l.getLatLng().lat === entry.area.lat && l.getLatLng().lng === entry.area.lon) { entry.circles.add(l); l.remove(); } });
  }
  function removeShape(k) {
    const x = drawn.get(k); if (!x) return;
    drawn.delete(k); x.layer.remove();
    const current = A.data() === x.data && map;
    if (current) x.circles.forEach(c => c.addTo(map));
  }
  const whenMap = () => new Promise((ok, no) => { let n = 0; const wait = () => map && window.L ? ok() : ++n > 100 ? no(new Error('keine Karte')) : setTimeout(wait, 100); wait(); });
  const pressed = (b, on) => { b.setAttribute('aria-pressed', String(on)); b.textContent = on ? t('Grenze ausblenden') : t('Grenze zeigen'); };
  async function toggleShape(b) {
    const d = A.data(), v = A.view(), art = b.closest('article'), a = v && art && v.ranked[+art.dataset.i];
    if (!d || !a) return;
    const k = A.areaKey(a);
    if (drawn.has(k)) { removeShape(k); pressed(b, false); return; }
    b.disabled = true;
    try {
      const cacheKey = `${d.q}|${k}`;
      if (!shapes.has(cacheKey)) {
        const url = window.StayMatchCore.nominatimUrl(`${a.name}, ${d.geo.name}`, document.documentElement.lang || 'de', 5);
        shapes.set(cacheKey, areaShape(await getJson(`${url}&polygon_geojson=1&polygon_threshold=0.0002`), a));
      }
      const shape = shapes.get(cacheKey);
      if (!shape) { b.textContent = t('Keine Grenze in OSM'); $('cmpMsg').textContent = t('Für {name} kennt OpenStreetMap keine Grenze. Der Kreis bleibt.', { name: a.name }); return; }
      const show = art.querySelector('button[data-map]'); if (show) show.click(); // öffnet die Karte und fliegt hin
      await whenMap();
      if (A.data() !== d) return;
      const entry = { data: d, area: a, r: v.r, circles: new Set(), layer: window.L.geoJSON(shape, { interactive: false, style: { weight: 2, fillOpacity: 0.2 } }).addTo(map) };
      drawn.set(k, entry); hideCircle(entry); pressed(b, true);
      $('cmpMsg').textContent = t('Grenze von {name} auf der Karte. Die Wertung zählt weiter den Umkreis.', { name: a.name });
    } catch (e) {
      console.debug(e); $('cmpMsg').textContent = t('Grenze gerade nicht abrufbar. Bitte später nochmal versuchen.');
    } finally { b.disabled = false; }
  }
  function decorate() {
    const v = A.view(); if (!v) return;
    if (A.data() !== shapeData) { [...drawn.keys()].forEach(removeShape); shapeData = A.data(); }
    $('results').querySelectorAll('article').forEach(art => {
      const a = v.ranked[+art.dataset.i], show = art.querySelector('button[data-map]');
      if (!a || !show || art.querySelector('button.shape')) return;
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'link shape' });
      pressed(b, drawn.has(A.areaKey(a))); b.onclick = () => toggleShape(b);
      show.after(' ', b);
    });
  }
  new MutationObserver(decorate).observe($('results'), { childList: true });
  // Neu gezeichnete Karte (Person, Umkreis) bringt den Kreis zurück: wieder ausblenden
  const rehide = () => setTimeout(() => { if (map) drawn.forEach(hideCircle); }, 0);
  addEventListener('staymatch:render', rehide); $('mapWho').addEventListener('change', rehide);

  window.StayMatchTrip = Object.assign(window.StayMatchTrip || {}, { areaShape, placeNames, weatherRequest, weatherSummary, indoorBest, eventsIn, easterSunday, holidaysIn, countryOf });
})();
