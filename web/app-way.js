// StayMatch Viertel-Finder: Ankunft & Sicherheit (IDEEN 266, 277–280). Eigenes Modul, weil app.js an der Größengrenze liegt.
// Zugriff auf den App-Zustand nur über window.SMApp. Overpass wird erst nach einem Klick gefragt. Reine Funktionen: StayMatchWay.
(function (root) {
  // ---------- Reine Funktionen (in Node testbar) ----------
  // Notrufnummern je Land (allgemein bekannte Kurzwahlen). 112 gilt in allen diesen Ländern.
  const CITY_CC = { barcelona: 'es', madrid: 'es', palma: 'es', malaga: 'es', lissabon: 'pt', berlin: 'de', prag: 'cz', amsterdam: 'nl', rom: 'it', bologna: 'it',
    wien: 'at', salzburg: 'at', paris: 'fr', budapest: 'hu', warschau: 'pl', antwerpen: 'be', brussel: 'be', zurich: 'ch' };
  const EMERGENCY = {
    es: { police: '091', ambulance: '061', fire: '080' }, pt: {}, de: { police: '110' }, cz: { police: '158', ambulance: '155', fire: '150' }, nl: {},
    it: { police: '113', ambulance: '118', fire: '115' }, at: { police: '133', ambulance: '144', fire: '122' }, fr: { police: '17', ambulance: '15', fire: '18' },
    hu: { police: '107', ambulance: '104', fire: '105' }, pl: { police: '997', ambulance: '999', fire: '998' }, be: { police: '101', ambulance: '100', fire: '100' },
    ch: { police: '117', ambulance: '144', fire: '118' },
  };
  const emergencyFor = cityId => {
    const cc = Object.hasOwn(CITY_CC, cityId) ? CITY_CC[cityId] : null;
    return { cc, general: '112', ...(cc ? EMERGENCY[cc] : {}) };
  };

  const distM = (a, b) => {
    const R = 6371000, rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  // Overpass-Elemente → Orte nach Entfernung; ohne Koordinate fällt ein Element weg
  function places(elements, from, max = 6) {
    return (Array.isArray(elements) ? elements : []).map(e => {
      const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon, tags = e.tags || {};
      return { lat, lon, name: String(tags.name || tags.operator || '').slice(0, 80), hours: String(tags.opening_hours || '').slice(0, 80), tags };
    }).filter(x => Number.isFinite(x.lat) && Number.isFinite(x.lon)).map(x => ({ ...x, m: Math.round(distM(from, x)) })).sort((a, b) => a.m - b.m).slice(0, max);
  }
  const around = (p, r) => `(around:${r},${(+p.lat).toFixed(5)},${(+p.lon).toFixed(5)})`;
  const healthQuery = p => `[out:json][timeout:25];(nwr["amenity"="pharmacy"]${around(p, 1500)};);out center 60;(nwr["amenity"="hospital"]${around(p, 6000)};);out center 40;`;

  const api = { CITY_CC, emergencyFor, distM, places, healthQuery };
  root.StayMatchWay = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  // ---------- Seite ----------
  const SM = root.StayMatch, A = root.SMApp;
  if (typeof document === 'undefined' || !SM || !A || !document.getElementById('excluded')) return;
  const { t } = root.StayMatchI18n;
  const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const link = (href, text) => make('a', { href, textContent: text, target: '_blank', rel: 'noopener' });
  const mapLink = x => link(`https://www.openstreetmap.org/?mlat=${x.lat}&mlon=${x.lon}#map=18/${x.lat}/${x.lon}`, t('Karte'));

  // Ein Overpass-Server nach dem anderen, je 30 s
  async function overpass(query) {
    let err;
    for (const url of root.StayMatchCore.OVERPASS_SERVERS) {
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 30000);
      try {
        const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(query), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctrl.signal });
        if (!r.ok) throw new Error(String(r.status));
        const j = await r.json();
        if (j.remark && !(j.elements || []).length) throw new Error(j.remark); // Zeitlimit auf dem Server: 200 mit leerer Liste
        return j.elements || [];
      } catch (e) { err = e; } finally { clearTimeout(timer); }
    }
    throw err;
  }

  const select = make('select', { id: 'wayArea' });
  const box = make('section', { id: 'way', className: 'xbox', hidden: true }, make('h2', { textContent: t('Ankunft & Sicherheit') }),
    make('label', { htmlFor: 'wayArea', textContent: t('Für welches Viertel?') }), select);
  document.getElementById('excluded').after(box);

  let areas = [], shownKey = '';
  const parts = []; // jeder Abschnitt: { body, render(view, area) }
  const current = () => areas[+select.value] || areas[0];
  const part = (id, title, render) => {
    const body = make('div', { className: 'body' });
    box.append(make('details', { id }, make('summary', { textContent: title }), body));
    parts.push({ body, render });
  };
  // Knopf, der etwas nachlädt: Status, Fehler und veraltete Antworten an einer Stelle
  function loader(body, label, run) {
    const msg = make('p', { className: 'hint' }), out = make('div');
    msg.setAttribute('role', 'status');
    const btn = make('button', { type: 'button', className: 'link', textContent: label });
    btn.onclick = async () => {
      const key = shownKey;
      btn.disabled = true; msg.textContent = t('Wird aus OpenStreetMap geladen …'); out.replaceChildren();
      try { const res = await run(); if (key !== shownKey) return; msg.textContent = res.msg || ''; out.replaceChildren(...res.nodes); }
      catch (e) { console.debug(e); if (key === shownKey) msg.textContent = t('Laden fehlgeschlagen. Bitte nochmal versuchen.'); }
      finally { btn.disabled = false; }
    };
    body.append(btn, msg, out);
  }
  const placeList = (list, label) => make('ul', {}, ...list.map(x => make('li', {},
    `${x.name || label} · ${t('{m} m', { m: x.m })}${x.hours ? ' · ' + x.hours : ''}${x.tags.emergency === 'yes' ? ' · ' + t('Notaufnahme') : ''} · `, mapLink(x))));

  // ---- Notruf, Apotheken, Krankenhaus (IDEEN 266) ----
  part('wayHealth', t('Notruf, Apotheken, Krankenhaus'), (body, v, a) => {
    const nr = emergencyFor(A.cityId(v.geo.name));
    const call = (label, n) => make('li', {}, label + ': ', make('a', { href: 'tel:' + n, textContent: n }));
    body.append(make('ul', {}, call(t('Notruf (europaweit)'), nr.general),
      ...[['police', t('Polizei')], ['ambulance', t('Rettung')], ['fire', t('Feuerwehr')]].filter(([k]) => nr[k]).map(([k, l]) => call(l, nr[k]))));
    if (!nr.cc) body.append(make('p', { className: 'hint', textContent: t('Für diese Stadt sind keine weiteren Nummern hinterlegt. 112 gilt in der EU; außerhalb bitte vorher prüfen.') }));
    loader(body, t('Apotheken und Krankenhäuser in der Nähe suchen'), async () => {
      const els = await overpass(healthQuery(a));
      const ph = places(els.filter(e => e.tags?.amenity === 'pharmacy'), a), ho = places(els.filter(e => e.tags?.amenity === 'hospital'), a, 3);
      return { nodes: [
        make('p', { textContent: ph.length ? t('Apotheken bis 1,5 km:') : t('Keine Apotheke bis 1,5 km eingetragen.') }), placeList(ph, t('Apotheke')),
        make('p', { textContent: ho.length ? t('Krankenhäuser bis 6 km:') : t('Kein Krankenhaus bis 6 km eingetragen.') }), placeList(ho, t('Krankenhaus'))],
        msg: t('Laut OpenStreetMap. Öffnungszeiten und Notdienst bitte vor dem Weg prüfen.') };
    });
  });

  // ---------- Zeichnen ----------
  function fill() {
    const v = A.view(), a = current();
    const key = v && a ? `${v.geo.name}|${a.lat},${a.lon}|${document.getElementById('checkin').value}|${document.getElementById('checkout').value}` : '';
    if (key === shownKey) return;
    shownKey = key;
    for (const p of parts) p.body.replaceChildren();
    if (key) for (const p of parts) p.render(p.body, v, a);
  }
  function update() {
    const v = A.view(), before = current()?.name;
    areas = v ? v.ranked.slice(0, 8) : [];
    box.hidden = !areas.length;
    select.replaceChildren(...areas.map((a, i) => make('option', { value: String(i), textContent: a.name })));
    const at = areas.findIndex(a => a.name === before);
    select.value = String(at < 0 ? 0 : at);
    fill();
  }
  select.onchange = fill;
  addEventListener('staymatch:render', update);
  if (A.view()) update();
})(typeof window !== 'undefined' ? window : globalThis);
