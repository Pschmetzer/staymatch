// StayMatch – Überraschungs-Modus (IDEEN 318/496): Die Gruppe nennt Budget und Stimmung, die App wählt eine der vorab geladenen Städte.
// Rechnung wie beim Städtevergleich (vergleich.js), alles im Browser. Preise kennt die App nicht: das Budget wählt nur die Preislage (Schätzung).
(function (root) {
  // Euro pro Person und Nacht → höchste Preislage (1 eher günstig … 3 egal)
  const tierFor = ppn => !(ppn > 0) ? 3 : ppn < 40 ? 1 : ppn < 90 ? 2 : 3;
  // Eine der drei besten Städte, möglichst nicht dieselbe wie beim letzten Mal
  function pick(ranked, last, rnd = Math.random) {
    const top = ranked.filter(r => !r.empty).slice(0, 3), fresh = top.filter(r => r.id !== last);
    const pool = fresh.length ? fresh : top;
    return pool.length ? pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))] : null;
  }
  const api = { tierFor, pick };
  root.StayMatchSurprise = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  const A = root.SMApp, SM = root.StayMatch, C = root.StayMatchCompare;
  const before = typeof document !== 'undefined' && document.getElementById('wishes');
  if (!A || !SM || !C || !before) return;
  const { t } = root.StayMatchI18n;
  const $ = id => document.getElementById(id);
  const el = (tag, attrs = {}, text = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.textContent = text; return e; };
  const box = el('details', { id: 'surprise' }), body = el('div', { class: 'body' });
  const vibe = el('select', { id: 'surpriseVibe' });
  for (const k of [...Object.keys(SM.PRESETS), 'quiet']) vibe.append(el('option', { value: k }, k === 'quiet' ? t('🤫 Ruhig') : t(SM.PRESETS[k].label)));
  vibe.value = 'sights';
  const go = el('button', { type: 'button', class: 'link', id: 'surpriseGo' }, t('🎲 Überrasch uns'));
  const out = el('p', { class: 'hint', id: 'surpriseOut', role: 'status' });
  body.append(el('label', { for: 'surpriseVibe' }, t('Stimmung')), vibe,
    el('p', { class: 'hint' }, t('Budget und Reisedaten oben gelten mit. Preise kennt die App nicht: das Budget wählt nur die ungefähre Preislage.')), go, out);
  box.append(el('summary', {}, t('Wir wissen noch nicht wohin')), body);
  before.after(box);

  let cities = null;
  go.onclick = async () => {
    go.disabled = true;
    try {
      if (!cities) {
        const r = await C.loadCities((u, o) => root.fetch(u, o), '/data/', (n, all) => { out.textContent = t('Lade Städte: {n} von {all}', { n, all }); });
        if (!r.cities.length) throw new Error('keine Städte');
        cities = r.cities;
      }
      const type = SM.typePerson(vibe.value), n = A.people().length;
      const ppn = SM.budgetSplit(Math.max(0, +$('budget').value || 0), $('budgetMode').value, SM.nights($('checkin').value, $('checkout').value), n).perPersonNight;
      const ranked = C.rankCities(cities, [{ name: 'x', ...type }], { maxTier: tierFor(ppn) });
      const hit = pick(ranked, A.store.get('sm_surprise', ''));
      if (!hit) { out.textContent = t('Keine Stadt passt zu dieser Stimmung.'); return; }
      A.store.set('sm_surprise', hit.id);
      A.offerUndo(t('Überraschung übernommen.'), true);
      A.setPeople(A.people().map(p => SM.cleanPerson({ name: p.name, av: p.av, ...type })));
      const name = C.nameOf(document.documentElement.lang === 'en' ? 'en' : 'de', hit);
      $('city').value = name;
      out.textContent = t('Es wird {city}! Dort passt {area} am besten ({score} von 100).', { city: name, area: hit.best.name, score: hit.best.total });
      A.run();
    } catch (e) { console.debug(e); out.textContent = t('Die Städtedaten konnten nicht geladen werden. Bitte später nochmal versuchen.'); }
    finally { go.disabled = false; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
