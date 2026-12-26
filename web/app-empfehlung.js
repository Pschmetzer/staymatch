// StayMatch – Empfehlungen von Freunden, die schon dort waren (IDEEN 323). Ohne Server: wer dort war, schickt einen Link; die
// Empfehlung steht im Teil nach #e= und wird nie an einen Server geschickt. Beim Empfänger bleibt sie im Browser und steht am Viertel.
(function (root) {
  const MAX_LINK = 10, MAX_STORE = 100, NEAR = 400;
  const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  // Eine Empfehlung: q = Stadtschlüssel, c = Stadtname, a = Viertel, n = wer, s = Sterne 1–5, x = ein Satz
  function cleanTip(r) {
    if (!r || typeof r !== 'object') return null;
    const out = { q: clean(r.q, 80), c: clean(r.c, 80), a: clean(r.a, 80), lat: +r.lat, lon: +r.lon, n: clean(r.n, 30), s: Math.round(+r.s), x: clean(r.x, 160) };
    return out.q && out.a && out.n && out.s >= 1 && out.s <= 5 && Math.abs(out.lat) <= 90 && Math.abs(out.lon) <= 180 ? out : null;
  }
  const cleanList = l => (Array.isArray(l) ? l : []).map(cleanTip).filter(Boolean).slice(-MAX_STORE);
  const key = r => `${r.n.toLowerCase()}|${r.q}|${r.a.toLowerCase()}`;
  // Neuere Empfehlung derselben Person zum selben Viertel ersetzt die alte
  const merge = (old, add) => [...new Map([...old, ...add].map(r => [key(r), r])).values()].slice(-MAX_STORE);
  const encode = list => encodeURIComponent(JSON.stringify(list.slice(-MAX_LINK)));
  function decode(hash) {
    if (!String(hash).startsWith('#e=') || hash.length > 8000) return [];
    try { return cleanList(JSON.parse(decodeURIComponent(hash.slice(3)))).slice(-MAX_LINK); } catch { return []; }
  }
  // Empfehlungen zu einem Viertel: gleiche Stadt und gleicher Name oder höchstens 400 m entfernt
  const forArea = (tips, q, a, distM) => tips.filter(r => r.q === q && (r.a === a.name || distM(r, a) <= NEAR));
  const stars = s => '★'.repeat(s) + '☆'.repeat(5 - s);
  const api = { cleanTip, cleanList, merge, encode, decode, forArea, stars };
  root.StayMatchTipps = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  const A = root.SMApp, SM = root.StayMatch, results = typeof document !== 'undefined' && document.getElementById('results');
  if (!A || !SM || !results) return;
  const { t } = root.StayMatchI18n;
  const $ = id => document.getElementById(id);
  const el = (tag, attrs = {}, text = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.textContent = text; return e; };
  const TIPS = 'sm_tips', OWN = 'sm_reviews';
  const banner = el('div', { id: 'friendTips', class: 'xbox', role: 'status' });
  banner.hidden = true;
  $('status').before(banner);

  function form(a, d, v) {
    const box = el('div', { class: 'xrev' }), name = el('input', { maxlength: '30', 'aria-label': t('Dein Name'), placeholder: t('Dein Name'), autocomplete: 'off' });
    name.value = A.store.get('sm_me', '');
    const s = el('select', { 'aria-label': t('Sterne') });
    for (let n = 5; n >= 1; n--) s.append(el('option', { value: String(n) }, stars(n)));
    const x = el('input', { maxlength: '160', 'aria-label': t('Ein Satz dazu (optional)'), placeholder: t('Ein Satz dazu (optional)') });
    const go = el('button', { type: 'button', class: 'link' }, t('Speichern und Link kopieren')), msg = el('p', { class: 'hint', role: 'status' });
    go.onclick = async () => {
      const tip = cleanTip({ q: d.q, c: v.geo.name, a: a.name, lat: a.lat, lon: a.lon, n: name.value, s: s.value, x: x.value });
      if (!tip) { msg.textContent = t('Bitte zuerst deinen Namen eintragen.'); name.focus(); return; }
      A.store.set('sm_me', tip.n);
      const own = merge(cleanList(A.store.get(OWN, [])), [tip]);
      A.store.set(OWN, own);
      dispatchEvent(new root.Event('staymatch:tip'));
      // Der Link trägt alle eigenen Empfehlungen dieser Stadt, die neueste zuletzt
      const link = `${root.location.origin}${root.location.pathname}#e=${encode([...own.filter(r => r.q === tip.q && r.a !== tip.a), tip])}`;
      try { await root.navigator.clipboard.writeText(link); msg.textContent = t('✅ Link kopiert. Schick ihn deinen Freunden.'); }
      catch { msg.textContent = t('Kopieren nicht möglich. Kopiere den Link aus dem Feld.'); const f = el('input', { readonly: '', 'aria-label': 'Link' }); f.value = link; box.append(f); f.select(); }
    };
    box.append(name, s, x, go, msg);
    return box;
  }
  function decorate() {
    const d = A.data(), v = A.view();
    if (!d || !v) return;
    const tips = cleanList(A.store.get(TIPS, []));
    v.ranked.forEach((a, i) => {
      const art = $('area-' + i), at = art && art.querySelector('.actions');
      if (!at || art.querySelector('.xfriends')) return;
      const box = el('div', { class: 'xfriends' });
      for (const r of forArea(tips, d.q, a, SM.distM)) box.append(el('p', {}, `👥 ${t('{name} war hier', { name: r.n })}: ${stars(r.s)}${r.x ? ` „${r.x}“` : ''}`));
      const open = el('button', { type: 'button', class: 'link xwas', 'aria-expanded': 'false' }, t('✍️ Ich war hier'));
      open.onclick = () => {
        const had = box.querySelector('.xrev');
        if (had) had.remove(); else box.append(form(a, d, v));
        open.setAttribute('aria-expanded', String(!had));
      };
      box.append(open);
      at.before(box);
    });
  }
  function take() {
    const inc = decode(root.location.hash);
    if (!inc.length) return;
    const mine = A.store.get('sm_me', '');
    A.store.set(TIPS, merge(cleanList(A.store.get(TIPS, [])), inc.filter(r => r.n !== mine)));
    banner.textContent = '';
    banner.hidden = false;
    const r = inc[inc.length - 1];
    for (const x of inc) banner.append(el('p', {}, `👥 ${t('{name} empfiehlt in {city}', { name: x.n, city: x.c })}: ${x.a} ${stars(x.s)}${x.x ? ` „${x.x}“` : ''}`));
    const go = el('button', { type: 'button', class: 'link', id: 'tipsGo' }, t('Viertel in {city} suchen', { city: r.c }));
    go.onclick = () => { $('city').value = r.c; A.run(); };
    banner.append(go);
    // Nach der Übernahme aus der Adresse nehmen: ein Neuladen zeigt sie ohnehin am Viertel
    root.history.replaceState(null, '', root.location.pathname + root.location.search);
    results.querySelectorAll('.xfriends').forEach(e => e.remove()); // schon gezeichnete Karten neu bestücken
    decorate();
  }
  new root.MutationObserver(decorate).observe(results, { childList: true });
  root.addEventListener('hashchange', take);
  take();
  decorate();
})(typeof window !== 'undefined' ? window : globalThis);
