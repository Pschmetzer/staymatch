// StayMatch Viertel-Finder: Anzeige zu reise.js. Zugriff auf den App-Zustand nur über window.SMApp.
(function () {
  const A = window.SMApp, T = window.StayMatchTrip;
  if (!A || !T || !document.getElementById('occasion')) return;
  const { t } = window.StayMatchI18n;
  const $ = id => document.getElementById(id);

  // ---------- Anlass-Vorlagen ----------
  const sel = $('occasion');
  sel.value = String(A.store.get('sm_occasion', ''));
  if (sel.selectedIndex < 0) sel.value = '';
  sel.onchange = () => {
    A.store.set('sm_occasion', sel.value);
    const g = T.occasionGroup(sel.value, A.people(), n => t('Person {n}', { n }));
    if (!g) { A.setPeople(A.people()); return; }
    A.offerUndo(t('Anlass „{name}“ übernommen.', { name: sel.selectedOptions[0].textContent }), true); // sichert Gruppe, Wünsche und Formular
    if (g.kids && !(+$('kids').value > 0)) { $('kids').value = g.kids; $('kids').dispatchEvent(new Event('input', { bubbles: true })); }
    A.setWishes([...new Set([...A.wishes(), ...g.wishes])]);
    A.setPeople(g.people);
  };

  // ---------- Nachträgliche Bewertung ----------
  const visits = () => T.cleanVisits(A.store.get('sm_visits', []));
  const today = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  const rateBox = document.createElement('div');
  rateBox.id = 'rateBox'; rateBox.className = 'xbox'; rateBox.hidden = true;
  rateBox.setAttribute('role', 'group');
  $('status').before(rateBox);
  const button = (text, onclick, cls = 'link') => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; b.onclick = onclick; return b; };
  const para = text => { const p = document.createElement('p'); p.textContent = text; return p; };
  const SCALE = [t('gar nicht'), t('wenig'), t('geht so'), t('gut'), t('sehr gut')];
  function saveVisits(list) { A.store.set('sm_visits', list); renderRate(); A.rescore(); }
  function renderRate() {
    const due = T.dueVisit(visits(), today()), taste = T.taste(visits());
    rateBox.replaceChildren();
    rateBox.hidden = !due && !taste.n;
    if (due) {
      const q = A.people().length === 1 ? t('Wie zufrieden warst du mit {name} ({city})?', { name: due.name, city: due.city }) : t('Wie zufrieden wart ihr mit {name} ({city})?', { name: due.name, city: due.city });
      rateBox.setAttribute('aria-label', q);
      rateBox.append(para('⭐ ' + q));
      const row = document.createElement('div'); row.className = 'tools';
      SCALE.forEach((label, i) => row.append(button(`${i + 1} · ${label}`, () => saveVisits(visits().map(v => v.city === due.city && v.name === due.name ? { ...v, stars: i + 1 } : v)))));
      row.append(button(t('Nicht dort gewesen'), () => saveVisits(visits().filter(v => !(v.city === due.city && v.name === due.name)))));
      rateBox.append(row);
    }
    if (taste.n) {
      const on = A.store.get('sm_learn', true), label = document.createElement('label'), cb = document.createElement('input');
      label.className = 'hint'; cb.type = 'checkbox'; cb.checked = on;
      cb.onchange = () => { A.store.set('sm_learn', cb.checked); A.rescore(); };
      label.append(cb, ' ' + (taste.n === 1 ? t('Deine Bewertung eines Viertels fließt leicht in die Wertung ein') : t('Bewertungen von {n} Vierteln fließen leicht in die Wertung ein', { n: taste.n })));
      rateBox.append(label, ' ', button(t('Bewertungen löschen'), () => saveVisits([])));
    }
  }
  function visit(a, checkout) {
    const d = A.data();
    if (d) A.store.set('sm_visits', T.addVisit(visits(), d.label, a, checkout));
  }
  $('results').addEventListener('click', e => {
    const art = e.target.closest('article'), v = A.view();
    const a = art && v && v.ranked[+art.dataset.i];
    if (!a) return;
    if (e.target.closest('a.btn')) visit(a, $('checkout').value);
    else if (e.target.closest('button[data-was]')) { visit(a, '2000-01-01'); renderRate(); rateBox.scrollIntoView({ block: 'center' }); rateBox.querySelector('button')?.focus(); }
  });
  renderRate();

  // ---------- Vor Ort: Plan für ein Viertel ----------
  const planBox = document.createElement('section');
  planBox.id = 'planBox'; planBox.className = 'card'; planBox.hidden = true; planBox.tabIndex = -1;
  planBox.setAttribute('aria-labelledby', 'planH');
  $('mapSection').before(planBox); // über der Karte: die haftet beim Scrollen und deckte sonst den Plan zu
  let planFor = null; // { area } des offenen Plans
  const places = d => d.extras ? d.pois.concat(d.extras) : d.pois;
  const ages = () => { const n = id => Math.max(0, Math.floor(+$(id).value || 0)); return { kids: n('kids'), babys: n('babys'), seniors: n('seniors') }; };
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const osmLink = (text, href) => { const a = el('a', text, 'sub2'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; };
  const placeLink = p => osmLink(window.StayMatch.placeName(p), `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=18/${p.lat}/${p.lon}`);
  // Ein Abschnitt des Plans; Titel als Überschrift
  const section = title => { const s = document.createElement('div'); s.append(el('h4', title)); return s; };
  const SLOT = { morning: t('Vormittag'), noon: t('Nachmittag'), evening: t('Abend'), late: t('Später') };
  const KIND = { sight: t('Sehenswertes'), park: t('Park'), beach: t('Strand'), play: t('Für Kinder'), shop: t('Einkaufen'), sport: t('Sport'), food: t('Essen'), bar: t('Bar'), club: t('Club'), cafe: t('Café') };
  function planDays(area, v, d) {
    const days = T.dayPlan({ area, places: places(d), r: v.r, ppl: v.ppl, nights: A.nights(), ages: ages() });
    const box = section(t('Aktivitäten je Tag'));
    if (!days.length) box.append(el('p', t('Für dieses Viertel sind zu wenige Orte mit Namen eingetragen.'), 'muted'));
    for (const day of days) {
      const list = el('ul');
      for (const s of day.slots) { const li = el('li'); li.append(`${SLOT[s.slot]} · ${KIND[s.kind]}: `, placeLink(s.place)); list.append(li); }
      box.append(el('b', t('Tag {n}', { n: day.day })), list);
    }
    return box;
  }
  // Start: die eingegebene Unterkunft (Ankerpunkt), wenn sie in der Nähe des Viertels liegt, sonst die Viertelmitte
  const startOf = (area, v) => v.anchor && window.StayMatch.distM(area, v.anchor) <= 3000 ? { point: v.anchor, label: t('Start an deinem Ankerpunkt.') } : { point: area, label: t('Start in der Viertelmitte. Trag unter „Weitere Einstellungen“ die Unterkunft als Ankerpunkt ein, um dort zu starten.') };
  function planRoute(area, v, d) {
    const start = startOf(area, v), route = T.walkRoute({ start: start.point, places: places(d), ages: ages() });
    const box = section(t('Tagesroute zu Fuß'));
    if (!route) { box.append(el('p', t('Für eine Route sind zu wenige Sehenswürdigkeiten und Parks in der Nähe eingetragen.'), 'muted')); return box; }
    const km = (route.m / 1000).toLocaleString(window.StayMatchI18n.locale(), { maximumFractionDigits: 1 });
    const sum = t('{n} Stopps, etwa {km} km, {min} Minuten Gehzeit (Schätzung aus der Luftlinie).', { n: route.stops.length, km, min: route.min });
    box.append(el('p', start.label + ' ' + sum, 'muted'));
    const list = el('ol');
    for (const s of route.stops) {
      const li = el('li'), way = osmLink(t('Fußweg ansehen'), `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=${s.from.lat}%2C${s.from.lon}%3B${s.place.lat}%2C${s.place.lon}`);
      li.append(placeLink(s.place), ` – ${t('{m} m, {min} Min.', { m: s.m, min: s.min })} `, way);
      list.append(li);
    }
    box.append(list);
    return box;
  }
  // ---------- Details zum Start (Öffnungszeiten und Co.): erst auf Knopfdruck ----------
  const details = new Map(); // „lat,lon“ → { state: 'load' | 'ok' | 'err', list }
  const keyOf = p => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`;
  async function load(point) {
    const key = keyOf(point);
    details.set(key, { state: 'load' }); renderPlan();
    try { details.set(key, { state: 'ok', list: await T.fetchDetails(point, (u, o) => fetch(u, o)) }); }
    catch { details.set(key, { state: 'err' }); }
    renderPlan();
  }
  // Ein Ort aus der Abfrage: Name, Entfernung, Zusätze, Website und Telefon
  function entry(p, notes) {
    const li = el('li'), { walkMin } = window.StayMatch;
    li.append(placeLink(p), ' – ' + [t('{m} m, {min} Min.', { m: p.m, min: walkMin(p.m) }), ...notes.filter(Boolean)].join(' · '));
    const web = T.webLink(p.tags), phone = T.phoneLink(p.tags);
    if (web) li.append(' · ', osmLink(t('Website'), web));
    if (phone) { const a = el('a', phone, 'sub2'); a.href = 'tel:' + phone.replace(/[^\d+]/g, ''); li.append(' · ', a); }
    return li;
  }
  const listOf = items => { const ul = el('ul'); ul.append(...items); return ul; };
  const HOURS = [[1140, '19:00'], [1260, '21:00'], [1380, '23:00'], [1500, '01:00']];
  let hour = 1260;
  const weekdayNow = () => (new Date().getDay() + 6) % 7;
  function tonightSection(list) {
    const box = section(t('Heute Abend')), label = el('label', t('Offen um') + ' '), pick = el('select');
    for (const [min, text] of HOURS) { const o = el('option', text); o.value = min; pick.append(o); }
    pick.value = hour; pick.id = 'tonightAt';
    pick.onchange = () => { hour = +pick.value; renderPlan(); $('tonightAt').focus(); };
    label.append(pick); box.append(label);
    const r = T.tonight(list, weekdayNow(), hour);
    if (r.open.length) box.append(listOf(r.open.map(p => entry(p, [p.at.until ? t('offen bis {time}', { time: p.at.until }) : t('offen')]))));
    else box.append(el('p', t('Keine Bar in Laufweite ist als offen eingetragen.'), 'muted'));
    if (r.unknown.length) box.append(el('p', t('Ohne eingetragene Öffnungszeiten:'), 'muted'), listOf(r.unknown.map(p => entry(p, []))));
    return box;
  }
  const BOOKING = { yes: t('Reservierung möglich'), recommended: t('Reservierung empfohlen'), required: t('nur mit Reservierung'), members_only: t('nur für Mitglieder reservierbar'), no: t('keine Reservierung') };
  function restaurantSection(list, area, v) {
    const size = v.ppl.length + ages().kids, box = section(size === 1 ? t('Restaurants') : t('Restaurants für {n} Personen', { n: size }));
    const rows = T.groupRestaurants(list, size);
    if (size >= T.BIG) box.append(el('p', t('Ab {n} Personen am besten vorher reservieren.', { n: T.BIG }), 'muted'));
    if (!rows.length) box.append(el('p', t('Keine passenden Restaurants in Laufweite eingetragen.'), 'muted'));
    else box.append(listOf(rows.map(p => entry(p, [BOOKING[p.book] || t('Reservierung unbekannt, anrufen'), p.seats != null && t('{n} Plätze', { n: p.seats }), p.tags.outdoor_seating === 'yes' && t('Plätze draußen')]))));
    return box;
  }
  function clubSection(list) {
    if (ages().kids) return null;
    const box = section(t('Clubs: Einlass')), rows = T.clubs(list);
    if (!rows.length) { box.append(el('p', t('Im Umkreis von 2 km ist kein Club eingetragen.'), 'muted')); return box; }
    box.append(el('p', t('Gästelisten stehen nicht in den Daten: auf der Website oder den Kanälen des Clubs nachsehen. Ausweis mitnehmen.'), 'muted'),
      listOf(rows.map(p => entry(p, [
        p.fee.amount ? t('Eintritt: {fee}', { fee: p.fee.amount }) : p.fee.free ? t('Eintritt frei') : p.fee.paid ? t('kostet Eintritt') : t('Eintritt unbekannt'),
        p.dress ? t('Dresscode: {code}', { code: p.dress }) : t('Dresscode unbekannt'),
        p.age != null && t('ab {n} Jahren', { n: p.age }), p.hours && t('Zeiten: {hours}', { hours: p.hours })]))));
    return box;
  }
  function freeSection(list) {
    const box = section(t('Kostenlose Museen und Galerien')), r = T.freeCulture(list);
    if (r.always.length) box.append(el('p', t('Immer freier Eintritt:'), 'muted'), listOf(r.always.map(p => entry(p, []))));
    if (r.times.length) box.append(el('p', t('Zeitweise frei:'), 'muted'), listOf(r.times.map(p => entry(p, [t('frei: {when}', { when: p.when })]))));
    if (!r.always.length && !r.times.length) box.append(el('p', t('Kein freier Eintritt im Umkreis von 2,5 km eingetragen.'), 'muted'));
    if (r.ask.length) box.append(el('p', t('Freie Tage stehen oft nur auf der Website:'), 'muted'), listOf(r.ask.map(p => entry(p, []))));
    return box;
  }
  // Ohne Abfrage: nur ein Link
  function tourSection(area, v, d) {
    const box = section(t('Free-Walking-Tours')), p = el('p', null, 'muted');
    p.append(t('Touren auf Trinkgeldbasis stehen nicht in den Kartendaten.') + ' ', osmLink(t('Im Netz suchen (DuckDuckGo)'), T.tourSearch(d.label)));
    box.append(p);
    return box;
  }
  const DETAIL_SECTIONS = [tonightSection, restaurantSection, clubSection, freeSection];
  function planDetails(area, v) {
    const point = startOf(area, v).point, got = details.get(keyOf(point)), box = el('div');
    if (got?.state === 'ok') { box.append(...DETAIL_SECTIONS.map(f => f(got.list, area, v))); return box; }
    box.append(el('h4', t('Öffnungszeiten und Details')));
    const b = button(got?.state === 'load' ? t('Lädt …') : t('Von OpenStreetMap laden'), () => load(point));
    b.id = 'loadDetails'; b.disabled = got?.state === 'load';
    box.append(el('p', t('Dafür gehen die Koordinaten deines Startpunkts und deine IP-Adresse an einen Overpass-Server.'), 'muted'), b);
    if (got?.state === 'err') { const p = el('p', t('Die Details konnten nicht geladen werden. Bitte später nochmal versuchen.'), 'warn'); p.setAttribute('role', 'alert'); box.append(p); }
    return box;
  }
  const SECTIONS = [planDays, planRoute, tourSection, planDetails];
  function renderPlan() {
    const v = A.view(), d = A.data(), area = v && planFor && v.ranked.find(a => A.areaKey(a) === planFor);
    planBox.hidden = !area;
    planBox.replaceChildren();
    if (!area) return;
    const head = el('h3', t('Vor Ort: {name}', { name: area.name })); head.id = 'planH';
    planBox.append(head, button(t('Plan schließen'), () => { const i = v.ranked.indexOf(area); planFor = null; renderPlan(); $('area-' + i)?.focus(); }),
      ...SECTIONS.map(f => f(area, v, d)).filter(Boolean), el('p', t('Aus OpenStreetMap; Öffnungszeiten und Angaben bitte vor dem Besuch prüfen.'), 'muted'));
  }
  $('results').addEventListener('click', e => {
    const b = e.target.closest('button[data-plan]'), v = A.view(), a = b && v && v.ranked[+b.dataset.plan];
    if (!a) return;
    planFor = A.areaKey(a); renderPlan(); planBox.focus({ preventScroll: true }); planBox.scrollIntoView({ block: 'start' });
  });

  // ---------- Zeilen auf den Ergebniskarten ----------
  function ageLine(f, best) {
    const bits = [];
    bits.push(f.loud ? t('abends kann es laut sein ({n} Bars und Clubs)', { n: f.bars }) : t('abends eher ruhig'));
    if (f.kids) bits.push(t('Spielplätze im Umkreis: {n}', { n: f.playgrounds }));
    if (f.seniors) bits.push(f.transit == null ? t('keine Bahn in der Nähe') : f.transit <= 400 ? t('kurzer Weg zur Bahn ({m} m)', { m: f.transit }) : t('weiter Weg zur Bahn ({m} m)', { m: f.transit }));
    bits.push(f.pharmacy == null ? t('keine Apotheke in den Daten') : t('Apotheke {m} m', { m: f.pharmacy }));
    const who = f.kids && f.seniors ? t('Mit Kindern und Großeltern') : f.kids ? t('Mit Kindern') : t('Mit Großeltern');
    const top = best ? ' ' + t('Von diesen Vierteln passt es altersmäßig am besten.') : '';
    return `👨‍👩‍👧 ${who}: ${bits.join(' · ')}.` + top;
  }
  function decorate() {
    const v = A.view(), d = A.data();
    document.querySelectorAll('#results .agehint').forEach(el => el.remove());
    if (!v || !d) return;
    v.ranked.forEach((a, i) => {
      const bar = $('area-' + i)?.querySelector('.actions'); if (!bar || bar.querySelector('[data-was]')) return;
      const plan = button(t('🗓️ Vor Ort planen'), null), was = button(t('Wir waren dort'), null);
      plan.dataset.plan = i; was.dataset.was = i; bar.append(plan, was);
    });
    const all = places(d), g = ages(), facts = v.ranked.map(a => T.ageFacts(a, all, v.r, g));
    const top = facts.length > 1 && facts[0] ? Math.max(...facts.map(f => f.score)) : -1;
    const winner = facts.findIndex(f => f && f.score === top);
    facts.forEach((f, i) => {
      const art = $('area-' + i); if (!f || !art) return;
      const el = document.createElement('div'); el.className = 'muted agehint'; el.textContent = ageLine(f, i === winner);
      art.querySelector('.actions')?.before(el);
    });
  }
  // Die Karten werden bei jeder Rechnung neu gezeichnet: Zeilen und offenen Plan nachziehen
  new MutationObserver(() => { decorate(); renderPlan(); }).observe($('results'), { childList: true });
  ['kids', 'babys', 'seniors', 'checkin', 'checkout'].forEach(id => $(id).addEventListener('input', () => { decorate(); renderPlan(); }));
})();
