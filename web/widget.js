// StayMatch – einbettbares Widget für Reiseblogs: Wertung eines Viertels je Reisetyp.
// Aufruf: /widget?c=Lissabon&a=Alfama  (optional &t=party|chill|…|quiet, &lang=en, &theme=dark)
// Rechnet wie der Viertel-Finder mit den Vorab-Daten aus /data/. Keine Cookies, kein Speicher, keine Fremddienste.
(function () {
  const SM = window.StayMatch, C = window.StayMatchCore;
  const q = new URLSearchParams(location.search);
  const en = q.get('lang') === 'en';
  if (q.get('theme') === 'dark') document.documentElement.dataset.theme = 'dark';
  document.documentElement.lang = en ? 'en' : 'de';
  const TEXT = en
    ? { score: 'score', forType: 'for travel type', of: 'out of 100', types: 'Score by travel type', open: 'Compare all neighbourhoods in {c}', note: 'Compared with the other neighbourhoods of the city, within 800 m.', data: 'Data', privacy: 'Privacy', imprint: 'Imprint', noCity: 'There is no widget data for “{c}” yet.', noArea: 'Neighbourhood “{a}” was not found in {c}.', failed: 'The score could not be loaded.', app: 'Open the neighbourhood finder', help: 'Widget for travel blogs: pass city (c) and neighbourhood (a) in the address. Embed it like this:', quiet: 'Quiet' }
    : { score: 'Wertung', forType: 'für Reisetyp', of: 'von 100', types: 'Wertung je Reisetyp', open: 'Alle Viertel in {c} vergleichen', note: 'Verglichen mit den anderen Vierteln der Stadt, Umkreis 800 m.', data: 'Daten', privacy: 'Datenschutz', imprint: 'Impressum', noCity: 'Für „{c}“ gibt es noch keine Widget-Daten.', noArea: 'Das Viertel „{a}“ wurde in {c} nicht gefunden.', failed: 'Die Wertung konnte nicht geladen werden.', app: 'Zum Viertel-Finder', help: 'Widget für Reiseblogs: Stadt (c) und Viertel (a) in der Adresse angeben. So bindest du es ein:', quiet: 'Ruhig' };
  const TYPE_EN = { luxury: '✨ Luxury/Comfort', daily: '🛒 Everyday', party: '🎉 Party', chill: '🌿 Chill', sights: '🏛️ Sightseeing', foodie: '🍝 Foodie', family: '👨‍👩‍👧 Family', nature: '🌲 Nature', shopping: '🛍️ Shopping', sport: '🏃 Sports', culture: '🎭 Culture', photos: '📸 Photo spots', romantic: '🕯️ Romance', nightowl: '🦉 Night owl', earlybird: '🌅 Early bird', backpacker: '🎒 Backpacker', locals: '🏘️ Locals' };
  const fill = (s, p) => s.replace(/\{(\w+)\}/g, (m, k) => p[k]);
  const box = document.getElementById('w');
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    n.append(...kids);
    return n;
  };
  const appBase = 'https://staymatch.pro' + (en ? '/en/app' : '/app');
  // Links öffnen ein neues Fenster: im iframe soll der Blog stehen bleiben
  const link = (href, text, cls = '') => el('a', { href, target: '_blank', rel: 'noopener', class: cls }, text);
  const legal = () => [link('https://staymatch.pro/datenschutz#widget', TEXT.privacy), ' · ', link('https://staymatch.pro/impressum', TEXT.imprint)];
  const message = text => box.replaceChildren(el('p', {}, text), el('p', {}, link(appBase, TEXT.app)), el('p', { class: 'foot' }, ...legal()));
  const label = key => key === 'quiet' ? TEXT.quiet : en ? TYPE_EN[key] || key : SM.PRESETS[key].label;
  const scoreFor = (area, key) => SM.groupScore(area.norm, [SM.cleanPerson({ name: 'x', ...SM.typePerson(key) })]).total;

  async function show() {
    const city = (q.get('c') || '').trim().slice(0, 80), name = (q.get('a') || '').trim().slice(0, 80);
    if (!city || !name) {
      const snippet = `<iframe src="${location.origin}/widget?c=Lissabon&a=Alfama" title="StayMatch" width="100%" height="440" style="border:0;max-width:420px" loading="lazy"></iframe>`;
      box.replaceChildren(el('p', {}, TEXT.help), el('pre', {}, snippet), el('p', { class: 'foot' }, ...legal()));
      return;
    }
    const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return r.json(); };
    const idx = await get('/data/index.json');
    const file = SM.cityKeys(city).map(k => Object.hasOwn(idx, k) ? idx[k] : null).find(v => typeof v === 'string');
    if (!file) return message(fill(TEXT.noCity, { c: city }));
    const data = SM.fromFile(await get('/data/' + file));
    const { areas, pois } = SM.buildData(data.rows);
    SM.scoreAreas(areas, pois); // Standardradius wie in der App
    SM.annotateCentre(areas, data.geo);
    // Gleiche Namen kommen vor: dann das Viertel näher am Zentrum
    const area = areas.filter(a => C.norm(a.name) === C.norm(name)).sort((a, b) => a.centerDist - b.centerDist)[0];
    if (!area) return message(fill(TEXT.noArea, { a: name, c: data.geo.name }));

    const type = SM.typePerson(q.get('t')) ? q.get('t') : null;
    const parts = [el('h1', {}, area.name), el('p', { class: 'sub' }, `${data.geo.name} · StayMatch-${TEXT.score}`)];
    if (type) {
      parts.push(el('p', { class: 'big' }, String(scoreFor(area, type)), el('small', {}, ` ${TEXT.of} ${TEXT.forType} ${label(type)}`)));
    } else {
      const rows = Object.keys(SM.PRESETS).map(k => [label(k), scoreFor(area, k)]).sort((a, b) => b[1] - a[1]);
      parts.push(el('table', {}, el('caption', { class: 'sub' }, `${TEXT.types} (${TEXT.of})`),
        el('tbody', {}, ...rows.map(([l, s]) => el('tr', {}, el('th', { scope: 'row' }, l), el('td', {}, String(s)))))));
    }
    const params = new URLSearchParams({ c: data.geo.name, ...(type ? { t: type } : {}) });
    parts.push(link(`${appBase}?${params}`, fill(TEXT.open, { c: data.geo.name }), 'cta'),
      el('p', { class: 'foot' }, `${TEXT.note} ${TEXT.data}: `, link('https://www.openstreetmap.org/copyright', data.meta.attr || '© OpenStreetMap'), ` (${data.meta.lic || 'ODbL-1.0'}) · `, ...legal()));
    box.replaceChildren(...parts);
    document.title = `${area.name}, ${data.geo.name} · StayMatch`;
  }
  show().catch(() => message(TEXT.failed));
})();
