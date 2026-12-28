// StayMatch Viertel-Finder: Reiseplanung (IDEEN 817–825), Anzeige. Rechnung in plan.js, Zugriff auf die App nur über window.SMApp.
// Ins Netz geht nur, was du per Knopf anforderst (OpenStreetMap über Overpass), sonst bleibt alles im Browser.
(function () {
  const SM = window.StayMatch, A = window.SMApp, P = window.StayMatchPlan, C = window.StayMatchCore;
  if (!SM || !A || !P || !document.getElementById('results')) return;
  const { t } = window.StayMatchI18n;
  const $ = id => document.getElementById(id), esc = SM.escapeHtml;
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const button = (id, text) => el('button', { type: 'button', className: 'link', id, textContent: text });
  const hint = id => { const p = el('p', { className: 'hint', id }); p.setAttribute('role', 'status'); return p; };

  const panel = el('div', { id: 'planBox', className: 'xbox', hidden: true });
  $('excluded').after(panel);

  // ---------- Abfrage bei OpenStreetMap: ein Server nach dem anderen, Ergebnis je Abfrage gemerkt ----------
  const cache = new Map();
  function overpass(q) {
    if (!cache.has(q)) {
      const run = (async () => {
        let err;
        for (const url of C.OVERPASS_SERVERS) {
          const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 70000);
          try {
            const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctrl.signal });
            const text = await r.text();
            // Fehler kommen auch mit 200 als HTML- oder XML-Seite
            if (!r.ok || /^\s*</.test(text)) throw new Error(String(r.status));
            return text;
          } catch (e) { err = e; } finally { clearTimeout(timer); }
        }
        throw err;
      })();
      cache.set(q, run);
      run.catch(() => cache.delete(q)); // Fehlschlag nicht merken: nächster Klick versucht es neu
    }
    return cache.get(q);
  }
  const bbox = () => A.data().geo.bbox;
  const busy = () => t('OpenStreetMap wird gefragt …'), failed = () => t('OpenStreetMap hat nicht geantwortet. Bitte später nochmal versuchen.');

  // Angaben gelten je Stadt: beim Wechsel verschwinden sie
  let city = null;
  const onCity = [], onRender = [];
  addEventListener('staymatch:render', () => {
    const v = A.view(), d = A.data();
    panel.hidden = !v || !d;
    if (!v || !d) return;
    const key = d.geo.bbox.join();
    if (key !== city) { city = key; onCity.forEach(f => f()); }
    onRender.forEach(f => { try { f(v, d); } catch (e) { console.debug(e); } });
  });

  // Zusatzzeilen auf den Ergebniskarten; lines: (Viertel, Ansicht) → Text oder nichts
  const lines = [];
  function decorate(v) {
    v.ranked.forEach((a, i) => {
      const art = $('area-' + i); if (!art) return;
      art.querySelector('.planmore')?.remove();
      const rows = lines.map(f => f(a, v)).filter(Boolean);
      if (rows.length) art.querySelector('.actions')?.before(el('div', { className: 'planmore' }, ...rows.map(x => el('div', { className: 'muted', textContent: x }))));
    });
  }

  // ---------- Kommende Viertel (IDEEN 817) ----------
  const riseBtn = button('riseBtn', t('📈 Kommende Viertel suchen')), riseOut = hint('riseOut');
  panel.append(riseBtn, riseOut);
  onCity.push(() => { riseOut.textContent = ''; });
  riseBtn.onclick = async () => {
    const v = A.view(), key = city;
    riseBtn.disabled = true; riseOut.textContent = busy();
    try {
      const then = P.parsePoints(await overpass(P.risingQuery(bbox(), P.yearsAgo(2))));
      const now = P.parsePoints(await overpass(P.risingQuery(bbox())));
      if (key !== city) return;
      // Server ohne Historie liefern für beide Abfragen dasselbe: dann gibt es nichts zu vergleichen
      if (!then.length || then.length === now.length && then.every((p, i) => p.lat === now[i].lat && p.lon === now[i].lon)) { riseOut.textContent = t('Für diese Stadt liefert OpenStreetMap gerade keinen früheren Stand.'); return; }
      const list = P.risingAreas(v.okAreas, then, now, v.r);
      riseOut.textContent = list.length
        ? t('Hier kamen in zwei Jahren mehr Cafés und Bars dazu als in der Stadt üblich: {list}.', { list: list.map(x => t('{name} ({before} → {after})', { name: x.area.name, before: x.before, after: x.after })).join(', ') })
          + ' ' + t('Das zeigt Einträge in OpenStreetMap, nicht sicher Neueröffnungen.')
        : t('Kein Viertel hat deutlich mehr neue Cafés und Bars als die Stadt insgesamt.');
    } catch (e) { console.debug(e); if (key === city) riseOut.textContent = failed(); }
    finally { riseBtn.disabled = false; }
  };

  // ---------- Günstigere Doppelgänger-Stadt (IDEEN 818) ----------
  let twins = null; // web/twins.json: Viertel-Profile der vorab geladenen Städte, erst beim ersten Klick geholt
  const twinData = async () => {
    if (!twins) { const r = await fetch('/twins.json'); if (!r.ok) throw new Error(String(r.status)); twins = await r.json(); }
    return twins;
  };
  const twinBtn = button('twinBtn', t('💶 Günstigere ähnliche Stadt')), twinOut = hint('twinOut');
  panel.append(twinBtn, twinOut);
  onCity.push(() => { twinOut.textContent = ''; });
  twinBtn.onclick = async () => {
    const v = A.view(), d = A.data(), key = city;
    try {
      const data = (await twinData()).cities;
      if (key !== city) return;
      const names = SM.cityKeys(d.geo.name), own = Object.keys(data).find(k => names.includes(k) || names.includes(C.norm(data[k].name)) || d.q === k);
      const price = own ? data[own].price : SM.cityPriceIndex(d.geo);
      const list = P.twinCities(v.byTotal.slice(0, 3).map(a => P.profileOf(a.counts)), price, data, own);
      twinOut.textContent = list.length
        ? t('Ähnliche Viertel, aber meist günstiger: {list}.', { list: list.map(x => t('{city} (z. B. {area})', { city: x.name, area: x.area })).join(', ') }) + ' ' + t('Die Preislage ist eine grobe Schätzung je Stadt, keine echten Preise.')
        : t('Unter den vorab geladenen Städten ist keine deutlich günstiger.');
    } catch (e) { console.debug(e); twinOut.textContent = t('Die Städteprofile sind gerade nicht erreichbar.'); }
  };

  // ---------- Empfehlung über Reisen hinweg (IDEEN 819) ----------
  const LIKED = 'sm_liked', LIKED_MAX = 30;
  const liked = () => { const v = A.store.get(LIKED, []); return (Array.isArray(v) ? v : []).filter(l => l && typeof l.q === 'string' && typeof l.name === 'string' && typeof l.city === 'string' && Array.isArray(l.v)).slice(-LIKED_MAX); };
  const likeOut = hint('likeOut');
  panel.prepend(likeOut);
  // Gemerkte Viertel dieser Stadt (♥) samt Profil festhalten, entfernte Herzen vergessen
  function keepLiked(v, d) {
    const favs = A.store.get('sm_fav', null), keys = new Set(favs && Array.isArray(favs[d.q]) ? favs[d.q] : []);
    const all = liked(), next = all.filter(l => l.q !== d.q || keys.has(l.key));
    for (const a of v.okAreas) {
      const key = A.areaKey(a);
      if (keys.has(key) && !next.some(l => l.q === d.q && l.key === key)) next.push({ q: d.q, key, city: d.geo.name, name: a.name, v: P.likeOf(a) });
    }
    if (JSON.stringify(next) !== JSON.stringify(all)) A.store.set(LIKED, next.slice(-LIKED_MAX));
  }
  onRender.push((v, d) => {
    keepLiked(v, d);
    likeOut.textContent = P.likedMatches(liked(), d.q, v.okAreas).map(m => {
      const o = { liked: m.liked.name, from: m.liked.city, area: m.area.name, city: d.geo.name };
      return v.ppl.length > 1 ? t('Euch hat {liked} ({from}) gefallen, in {city} passt {area}.', o) : t('Dir hat {liked} ({from}) gefallen, in {city} passt {area}.', o);
    }).join(' ');
  });
  $('results').addEventListener('click', e => { if (e.target.closest('button[data-fav]') && A.view() && A.data()) keepLiked(A.view(), A.data()); });

  // ---------- Personen ein- und ausschalten (IDEEN 820) ----------
  const who = el('div', { id: 'who', className: 'xbox', hidden: true });
  who.setAttribute('role', 'group');
  who.setAttribute('aria-label', t('Wer fährt mit?'));
  $('whatif').before(who);
  const typeName = k => t(SM.PRESETS[k].label);
  function drawWho() {
    const ppl = A.people(), on = ppl.filter(p => !A.away.has(p));
    who.hidden = ppl.length < 2;
    if (who.hidden) return;
    const focus = who.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    const chip = (k, text, pressed, act) => {
      const b = el('button', { type: 'button', className: 'chip btn2', textContent: text });
      b.dataset.k = k;
      if (pressed != null) b.setAttribute('aria-pressed', String(pressed));
      b.onclick = () => { act(); drawWho(); A.rescore(); };
      return b;
    };
    const set = keep => { A.away.clear(); ppl.filter(p => !keep(p)).forEach(p => A.away.add(p)); };
    const types = [...new Set(ppl.map(p => p.type))];
    who.replaceChildren(el('span', { textContent: t('Wer fährt mit?') + ' ' }),
      ...ppl.map((p, i) => chip('p' + i, (A.away.has(p) ? '○ ' : '✓ ') + p.name, !A.away.has(p), () => {
        A.away.has(p) ? A.away.delete(p) : A.away.add(p);
        if (ppl.every(x => A.away.has(x))) A.away.clear(); // niemand fährt: wieder alle
      })),
      ...(types.length > 1 ? types.map(k => chip(k, t('Nur {type}', { type: typeName(k) }), null, () => set(p => p.type === k))) : []),
      ...(on.length < ppl.length ? [chip('all', t('Alle'), null, () => A.away.clear())] : []));
    if (focus) who.querySelector(`[data-k="${focus}"]`)?.focus();
  }
  onRender.push(drawWho);

  // ---------- Anreise-Art (IDEEN 822) ----------
  const modeSel = el('select', { id: 'arrivalMode' }, ...[['', t('egal')], ['car', t('mit dem Auto')], ['train', t('mit dem Zug')]].map(([value, textContent]) => el('option', { value, textContent })));
  const modeOut = hint('arrivalOut');
  panel.append(el('label', { className: 'bedline' }, t('Wie reist ihr an?') + ' ', modeSel), modeOut);
  modeSel.value = ['car', 'train'].includes(A.store.get('sm_arrival', '')) ? A.store.get('sm_arrival', '') : '';
  const places = new Map(); // Abfrage → Punkte; null = gerade unterwegs
  const arriveQuery = () => (modeSel.value === 'car' ? P.parkingQuery(bbox()) : P.stationQuery(bbox()));
  window.SMArrive = (areas, r) => P.annotateArrival(areas, modeSel.value, modeSel.value && places.get(arriveQuery()), r);
  async function loadArrival() {
    if (!modeSel.value || !A.data()) { modeOut.textContent = ''; return; }
    const q = arriveQuery();
    if (places.has(q)) return;
    places.set(q, null); modeOut.textContent = busy();
    try {
      const list = P.parsePoints(await overpass(q), modeSel.value === 'car' ? ['park_ride'] : ['name']);
      places.set(q, list);
      if (q !== arriveQuery()) return;
      modeOut.textContent = list.length ? t('Die Anreise zählt jetzt zu 10 % in die Wertung.') : t('OpenStreetMap kennt hier nichts dazu; die Wertung bleibt gleich.');
      A.rescore();
    } catch (e) { console.debug(e); places.delete(q); if (modeSel.value && q === arriveQuery()) modeOut.textContent = failed(); }
  }
  modeSel.onchange = () => { A.store.set('sm_arrival', modeSel.value); modeOut.textContent = ''; loadArrival(); A.rescore(); };
  onCity.push(() => { loadArrival(); });
  lines.push(a => {
    const x = a.arrival; if (!x) return '';
    if ('station' in x) return x.station ? '🚆 ' + t('Bahnhof {name}: {m} m', { name: x.station.name || '', m: x.station.m }) : '';
    const g = x.garages === 1 ? t('1 Parkhaus oder Tiefgarage im Umkreis') : t('{n} Parkhäuser oder Tiefgaragen im Umkreis', { n: x.garages });
    return '🅿️ ' + g + (x.ride != null ? ' · ' + t('Park and Ride {km} km', { km: (x.ride / 1000).toLocaleString(window.StayMatchI18n.locale(), { maximumFractionDigits: 1 }) }) : '');
  });

  // ---------- Ankunftsplan (IDEEN 823) ----------
  const PLAN = 'sm_arrivalplan';
  const readPlan = () => { const x = A.store.get(PLAN, null); return x && typeof x === 'object' && !Array.isArray(x) ? { key: '', spot: '', people: {}, ...x } : { key: '', spot: '', people: {} }; };
  const planList = el('ul', { id: 'planList', className: 'excl' }), planRows = el('div', { id: 'planRows' }), planMsg = hint('planMsg');
  const keySel = el('select', { id: 'planKey' }), spot = el('input', { type: 'text', id: 'planSpot', maxLength: 80, autocomplete: 'off', placeholder: t('z. B. Café am Platz') });
  const copyBtn = button('planCopy', t('Plan kopieren'));
  const planBody = el('div', { className: 'body' }, planRows, el('label', { className: 'bedline' }, t('Wer holt den Schlüssel?') + ' ', keySel), el('label', { className: 'bedline' }, t('Wo wird gewartet?') + ' ', spot), planList, copyBtn, planMsg);
  const planBoxEl = el('details', { id: 'arrivalPlan' }, el('summary', { textContent: t('Ankunftsplan') }), planBody);
  (($('tpl') && $('tpl').closest('details')) || $('people')).after(planBoxEl);
  const when = at => new Date(at + 'Z').toLocaleString(window.StayMatchI18n.locale(), { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
  const span = m => (m >= 60 ? t('{h} Std. {m} Min.', { h: Math.floor(m / 60), m: m % 60 }) : t('{m} Min.', { m }));
  function planLines() {
    const saved = readPlan(), names = A.people().map(p => p.name);
    const list = P.arrivalPlan(names.map(name => ({ name, at: '', how: '', ...(Object.hasOwn(saved.people, name) ? saved.people[name] : null) })), saved.key);
    return list.filter(x => x.at || x.key).map(x => {
      const parts = [(x.at ? when(x.at) : t('Zeit offen')) + ' ' + x.name + (x.how ? ` (${x.how})` : '')];
      if (x.key) parts.push(t('holt den Schlüssel'));
      if (x.wait) parts.push(saved.spot ? t('wartet {time} hier: {spot}', { time: span(x.wait), spot: saved.spot }) : t('wartet {time} auf den Schlüssel', { time: span(x.wait) }));
      return parts.join(' · ');
    });
  }
  const showPlan = () => { const l = planLines(); planList.replaceChildren(...l.map(x => el('li', { textContent: x }))); copyBtn.hidden = !l.length; };
  const savePlan = change => { const x = readPlan(); change(x); if (!A.store.set(PLAN, x)) planMsg.textContent = t('Speichern nicht möglich (privater Modus?).'); showPlan(); };
  function drawPlan() {
    const saved = readPlan(), names = A.people().map(p => p.name);
    planRows.replaceChildren(...names.map(name => {
      const mine = Object.hasOwn(saved.people, name) ? saved.people[name] : {};
      const at = el('input', { type: 'datetime-local', value: mine.at || '' }), how = el('input', { type: 'text', maxLength: 40, value: mine.how || '', placeholder: t('Zug, Flug …') });
      at.setAttribute('aria-label', t('Ankunft von {name}', { name })); how.setAttribute('aria-label', t('Anreise von {name}', { name }));
      const set = () => savePlan(x => { x.people = { ...x.people, [name]: { at: at.value, how: how.value.trim() } }; });
      at.onchange = set; how.onchange = set;
      return el('div', { className: 'bedline planrow' }, el('span', { textContent: name }), at, how);
    }));
    keySel.replaceChildren(el('option', { value: '', textContent: t('noch offen') }), ...names.map(n => el('option', { value: n, textContent: n })));
    keySel.value = names.includes(saved.key) ? saved.key : '';
    spot.value = saved.spot;
    showPlan();
  }
  keySel.onchange = () => savePlan(x => { x.key = keySel.value; });
  spot.onchange = () => savePlan(x => { x.spot = spot.value.trim(); });
  copyBtn.onclick = async () => {
    try { await navigator.clipboard.writeText([t('Ankunftsplan'), ...planLines()].join('\n')); planMsg.textContent = t('Kopiert.'); }
    catch { planMsg.textContent = t('Kopieren nicht möglich. Bitte den Text markieren.'); }
  };
  planBoxEl.addEventListener('toggle', () => { if (planBoxEl.open) drawPlan(); });
  onRender.push(() => { if (planBoxEl.open && !planBoxEl.contains(document.activeElement)) drawPlan(); });

  // ---------- Was isst man hier? (IDEEN 824) ----------
  const foodNames = {
    italian: t('Italienisch'), pizza: t('Pizza'), burger: t('Burger'), chinese: t('Chinesisch'), japanese: t('Japanisch'), sushi: t('Sushi'), ramen: t('Ramen'), indian: t('Indisch'), thai: t('Thai'), vietnamese: t('Vietnamesisch'), asian: t('Asiatisch'),
    mexican: t('Mexikanisch'), greek: t('Griechisch'), turkish: t('Türkisch'), kebab: t('Kebab'), french: t('Französisch'), spanish: t('Spanisch'), portuguese: t('Portugiesisch'), tapas: t('Tapas'), seafood: t('Fisch und Meeresfrüchte'), vegan: t('Vegan'), vegetarian: t('Vegetarisch'),
    ice_cream: t('Eis'), sandwich: t('Sandwiches'), bakery: t('Gebäck'), chicken: t('Hähnchen'), korean: t('Koreanisch'), lebanese: t('Libanesisch'), german: t('Deutsch'), austrian: t('Österreichisch'), mediterranean: t('Mediterran'), breakfast: t('Frühstück'), steak_house: t('Steak'),
  };
  const foodName = c => (Object.hasOwn(foodNames, c) ? foodNames[c] : (c[0].toUpperCase() + c.slice(1)).replace(/_/g, ' '));
  const foodBtn = button('foodBtn', t('🍜 Was isst man hier?')), foodOut = hint('foodOut');
  panel.append(foodBtn, foodOut);
  let food = null; // Punkte der aktuellen Stadt
  onCity.push(() => { food = null; foodOut.textContent = ''; });
  lines.push((a, v) => {
    const top = food ? P.topCuisines(a, food, v.r) : [];
    return top.length ? '🍜 ' + t('Viel {list}.', { list: top.map(foodName).join(', ') }) : '';
  });
  foodBtn.onclick = async () => {
    const key = city;
    foodBtn.disabled = true; foodOut.textContent = busy();
    try {
      const list = P.parsePoints(await overpass(P.cuisineQuery(bbox())), ['cuisine']);
      if (key !== city) return;
      food = list;
      foodOut.textContent = list.length ? t('Die häufigsten Küchen stehen jetzt bei den Vierteln (laut OpenStreetMap).') : t('OpenStreetMap nennt hier keine Küchen.');
      decorate(A.view());
    } catch (e) { console.debug(e); if (key === city) foodOut.textContent = failed(); }
    finally { foodBtn.disabled = false; }
  };

  // ---------- Gruppenname (IDEEN 825) ----------
  const nameOut = el('output', { id: 'groupName' }), nameMsg = hint('groupNameMsg');
  const again = button('groupNameAgain', t('🎲 Neu würfeln')), copyName = button('groupNameCopy', t('Für den Chat kopieren')), useName = button('groupNameUse', t('Als Reisenamen nehmen'));
  const nameBox = el('details', { id: 'groupNameBox' }, el('summary', { textContent: t('Gruppenname') }), el('div', { className: 'body' }, el('p', {}, el('b', {}, nameOut)), el('div', { className: 'tools' }, again, copyName, useName), nameMsg));
  planBoxEl.after(nameBox);
  let roll = 0;
  const drawName = () => { nameOut.textContent = P.groupName(A.people(), roll); useName.hidden = !$('tripName'); };
  nameBox.addEventListener('toggle', () => { if (nameBox.open) { nameMsg.textContent = ''; drawName(); } });
  onRender.push(() => { if (nameBox.open) drawName(); });
  again.onclick = () => { roll++; nameMsg.textContent = ''; drawName(); };
  copyName.onclick = async () => {
    try { await navigator.clipboard.writeText(nameOut.textContent); nameMsg.textContent = t('Kopiert.'); }
    catch { nameMsg.textContent = t('Kopieren nicht möglich. Bitte den Text markieren.'); }
  };
  useName.onclick = () => {
    $('tripName').value = nameOut.textContent.slice(0, 40);
    $('trips').open = true; $('tripName').focus();
    nameMsg.textContent = t('Steht jetzt bei „Meine Reisen“. Dort noch speichern.');
  };

  onRender.push(decorate); // nach allen lines
})();
