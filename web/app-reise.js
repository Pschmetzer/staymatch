// StayMatch Viertel-Finder: rund um die Reise (I-246, I-257 bis I-265). Rechnungen ohne DOM (StayMatchTrip, in Node testbar),
// darunter das Panel. Zugriff auf den App-Zustand nur über window.SMApp.
(function (root) {
  const api = {};
  const core = root.StayMatchCore || (typeof require === 'function' ? require('./core.js') : null);
  const distM = (a, b) => core.distM(a, b);

  // ---------- Countdown ----------
  // Daten als 'JJJJ-MM-TT'. Liefert {phase: 'before'|'during'|'after', days} oder null.
  api.countdown = (checkin, checkout, today) => {
    const day = s => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? Date.parse(s + 'T00:00:00Z') / 864e5 : NaN);
    const a = day(checkin), b = day(checkout), n = day(today);
    if (![a, b, n].every(Number.isFinite) || b <= a) return null;
    return n < a ? { phase: 'before', days: a - n } : n < b ? { phase: 'during', days: b - n } : { phase: 'after', days: n - b };
  };

  // ---------- Sehenswürdigkeiten für Tickets ----------
  // Bekannt = Eintrag bei Wikidata; ohne Denkmäler und Ruinen (dort gibt es meist nichts zu kaufen). Mehr Sitelinks bzw. näher am Zentrum zuerst.
  const TICKET = t => ['museum', 'attraction', 'gallery'].includes(t.tourism) || t.historic === 'castle';
  api.topSights = (pois, center, n = 8) => {
    const seen = new Set();
    return pois.filter(p => p.name && p.tags && p.tags.wikidata && TICKET(p.tags))
      .map(p => ({ name: p.name, lat: p.lat, lon: p.lon, rank: +p.tags.sitelinks || 0, dist: distM(p, center) }))
      .sort((a, b) => b.rank - a.rank || a.dist - b.dist)
      .filter(p => !seen.has(p.name) && seen.add(p.name)).slice(0, n);
  };
  // Reine Suchlinks ohne Partner-Kennung: StayMatch verdient daran nichts
  api.ticketLinks = q => ({
    gyg: 'https://www.getyourguide.com/s/?q=' + encodeURIComponent(q),
    viator: 'https://www.viator.com/searchResults/all?text=' + encodeURIComponent(q),
  });

  // ---------- Orte in der Nähe eines Punkts ----------
  api.nearest = (list, at, max = 5, maxM = Infinity) => {
    const seen = new Set();
    return list.map(p => ({ ...p, dist: Math.round(distM(p, at)) })).filter(p => p.dist <= maxM).sort((a, b) => a.dist - b.dist)
      .filter(p => { const k = p.name || `${p.lat},${p.lon}`; return !seen.has(k) && seen.add(k); }).slice(0, max);
  };

  // ---------- Regenplan: Orte mit Dach ----------
  api.RAIN = {
    museum: t => t.tourism === 'museum' || t.tourism === 'gallery',
    culture: t => ['cinema', 'theatre', 'arts_centre'].includes(t.amenity),
    shopping: t => t.shop === 'mall' || t.shop === 'department_store',
    cafe: t => t.amenity === 'cafe',
  };
  api.rainPlan = (pois, at, maxM = 2000) => Object.entries(api.RAIN).map(([kind, is]) => ({ kind, places: api.nearest(pois.filter(p => p.name && p.tags && is(p.tags)), at, 4, maxM) }))
    .filter(g => g.places.length);

  root.StayMatchTrip = api;
  if (typeof module === 'object' && module.exports) module.exports = api;

  // ---------- Panel ----------
  const doc = root.document, A = root.SMApp, SM = root.StayMatch;
  if (!doc || !A || !SM || !doc.getElementById('excluded')) return;
  const I = root.StayMatchI18n, { t } = I, esc = SM.escapeHtml;
  const $ = id => doc.getElementById(id);

  const box = doc.createElement('div'); box.id = 'reise'; box.className = 'xbox'; box.hidden = true;
  const heading = t('Rund um die Reise'), fromLabel = t('Ausgehend von');
  box.innerHTML = `<h2>${heading}</h2><p id="rCount" class="rcount"></p><p class="xform" id="rFromRow"><label for="rFrom">${fromLabel}</label> <select id="rFrom"></select></p>`;
  $('excluded').after(box);

  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const sections = []; // je Funktion: (Zustand) => zeichnet ihren Teil neu
  // Ausgangspunkt für „in der Nähe“: der eigene Ankerpunkt (Unterkunft), sonst ein Viertel der Liste
  const origins = v => [...(v.anchor ? [{ name: v.anchor.name || t('Ankerpunkt'), lat: v.anchor.lat, lon: v.anchor.lon }] : []), ...v.ranked];
  const state = () => {
    const v = A.view(), d = A.data();
    if (!v || !d || !v.ranked.length) return null;
    const from = origins(v), sel = $('rFrom'), keep = sel.value, names = from.map(a => `<option value="${esc(a.name)}">${esc(a.name)}</option>`).join('');
    if (sel.dataset.sig !== names) { sel.innerHTML = names; sel.dataset.sig = names; sel.value = keep; if (sel.selectedIndex < 0) sel.selectedIndex = 0; }
    return { v, d, city: d.geo.name, at: from[Math.max(0, sel.selectedIndex)] };
  };

  sections.push(s => {
    const c = $('flexOn').checked ? null : api.countdown($('checkin').value, $('checkout').value, today()), city = s.city;
    $('rCount').textContent = !c || c.phase === 'after' ? ''
      : c.phase === 'during' ? t('🧳 Ihr seid gerade in {city}. Gute Reise!', { city })
        : c.days === 1 ? t('⏳ Morgen geht es nach {city}.', { city })
          : t('⏳ Noch {n} Tage bis {city}. Wer euren Teilen-Link öffnet, sieht denselben Countdown.', { n: c.days, city });
  });

  // Gemeinsame Bausteine: aufklappbarer Abschnitt (bleibt beim Neuzeichnen offen) und Link nach außen
  const section = (id, title, html = '') => {
    const d = doc.createElement('details'); d.id = id;
    d.innerHTML = `<summary>${esc(title)}</summary><div class="body">${html}</div>`;
    box.append(d);
    return d.querySelector('.body');
  };
  const link = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
  const list = items => (items.length ? `<ul class="xlist">${items.map(x => `<li>${x}</li>`).join('')}</ul>` : '');

  const osm = p => link(`https://www.openstreetmap.org/?mlat=${p.lat.toFixed(5)}&mlon=${p.lon.toFixed(5)}#map=17/${p.lat.toFixed(5)}/${p.lon.toFixed(5)}`, p.name || t('Ort ohne Namen'));
  const meters = m => (m < 950 ? t('{n} m', { n: Math.max(10, Math.round(m / 10) * 10) }) : t('{n} km', { n: (m / 1000).toLocaleString(I.locale(), { maximumFractionDigits: 1 }) }));
  const place = p => `${osm(p)} · ${meters(p.dist)}`;

  const tickets = section('rTickets', t('Tickets für Sehenswürdigkeiten'));
  sections.push(s => {
    const top = api.topSights(s.d.pois, s.d.geo);
    const hint = t('Reine Suchlinks zu zwei Anbietern, ohne Provision. Oft ist es an der Kasse oder auf der offiziellen Seite günstiger.');
    const none = t('Hier kennt OpenStreetMap keine passenden Sehenswürdigkeiten mit Wikidata-Eintrag.');
    tickets.innerHTML = top.length ? `<p class="hint">${hint}</p>` + list(top.map(p => {
      const l = api.ticketLinks(`${p.name} ${s.city}`);
      return `<b>${esc(p.name)}</b> · ${link(l.gyg, 'GetYourGuide')} · ${link(l.viator, 'Viator')}`;
    })) : `<p class="hint">${none}</p>`;
  });

  const rain = section('rRain', t('Regenplan: Orte mit Dach'));
  const rainNames = { museum: t('Museen und Galerien'), culture: t('Kino, Theater, Kulturhäuser'), shopping: t('Einkaufszentren'), cafe: t('Cafés zum Aussitzen') };
  sections.push(s => {
    const plan = api.rainPlan(s.d.pois, s.at), name = s.at.name;
    const hint = t('Falls es regnet: Ziele höchstens 2 km von {name}. StayMatch ruft keine Wettervorhersage ab.', { name: esc(name) });
    const none = t('Im Umkreis von 2 km kennt OpenStreetMap keine passenden Orte.');
    rain.innerHTML = `<p class="hint">${hint}</p>` + (plan.map(g => `<h3>${rainNames[g.kind]}</h3>` + list(g.places.map(place))).join('') || `<p class="hint">${none}</p>`);
  });

  function render() {
    const s = state();
    box.hidden = !s;
    if (s) for (const f of sections) try { f(s); } catch (e) { console.debug(e); }
  }
  addEventListener('staymatch:render', render);
  $('rFrom').addEventListener('change', render);
  for (const id of ['checkin', 'checkout', 'flexOn']) $(id).addEventListener('change', render);
  render();
})(typeof window !== 'undefined' ? window : globalThis);
