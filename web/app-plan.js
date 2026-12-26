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
})();
