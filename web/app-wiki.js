// StayMatch Viertel-Finder: Foto und Kurzbeschreibung je Viertel
// (Wikipedia-Artikel und -Auszug, Bild über Wikidata aus Wikimedia Commons).
// Erst nach Klick auf „Foto & Kurzinfo“ wird gefragt; nur DOM-Knoten, kein innerHTML (Trusted Types).
(function () {
  const A = window.SMApp, SM = window.StayMatch, { t } = window.StayMatchI18n;
  const norm = window.StayMatchCore.normCity;
  const $ = id => document.getElementById(id);
  const TIMEOUT_MS = 8000, NEAR_M = 3000, PHOTO_PX = 640, MAX_CHARS = 320;

  async function getJson(url) {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error(r.status);
      return await r.json();
    } finally { clearTimeout(timer); }
  }
  const api = (origin, params) => `${origin}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params })}`;
  const WIKI = { de: 'https://de.wikipedia.org', en: 'https://en.wikipedia.org' };
  const WIKIDATA = 'https://www.wikidata.org', COMMONS = 'https://commons.wikimedia.org', UPLOAD = 'https://upload.wikimedia.org';

  const searchUrl = (lang, name, city) => api(WIKI[lang], {
    action: 'query', generator: 'search', gsrsearch: `${name} ${city}`, gsrnamespace: '0', gsrlimit: '10',
    prop: 'coordinates|pageprops|extracts', colimit: 'max', ppprop: 'wikibase_item|disambiguation',
    exintro: '1', explaintext: '1', exlimit: 'max',
  });
  // „Kreuzberg“, „Gràcia (Barcelona)“, „Berlin-Kreuzberg“: Titel ohne Zusatz muss der Viertelname sein
  const titleFits = (title, name, city) => {
    const bare = norm(String(title).replace(/\s*\([^)]*\)$/, '').split(',')[0]), n = norm(name);
    return bare === n || bare === `${norm(city)}-${n}`;
  };
  // Nur ein Artikel mit passendem Namen und Koordinaten in der Nähe: sonst lieber nichts als Angaben zum falschen Ort
  function pickPage(json, area, city) {
    const pages = json && json.query && Array.isArray(json.query.pages) ? json.query.pages : [];
    return pages.filter(p => {
      const c = p && p.coordinates && p.coordinates[0];
      return c && !(p.pageprops && 'disambiguation' in p.pageprops) && titleFits(p.title, area.name, city) && SM.distM(area, { lat: +c.lat, lon: +c.lon }) <= NEAR_M;
    }).sort((a, b) => (a.index || 0) - (b.index || 0))[0] || null;
  }
  // Erster Absatz des Artikels, an einer Satzgrenze gekürzt
  function shorten(text) {
    const s = String(text || '').trim().split('\n')[0].trim();
    if (s.length <= MAX_CHARS) return s;
    const cut = s.slice(0, MAX_CHARS), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    return end > MAX_CHARS / 3 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))} …`;
  }
  const imageName = json => {
    const e = json && json.entities && Object.values(json.entities)[0];
    const v = e && e.claims && e.claims.P18 && e.claims.P18[0] && e.claims.P18[0].mainsnak && e.claims.P18[0].mainsnak.datavalue;
    return v && typeof v.value === 'string' ? v.value : '';
  };
  // Urheberangaben kommen als HTML: nur der Text
  const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#039': "'", nbsp: ' ' };
  const plain = html => String(html || '').replace(/<[^>]*>/g, ' ').replace(/&(amp|lt|gt|quot|#0?39|nbsp);/g, (m, k) => ENTITY[k]).replace(/\s+/g, ' ').trim().slice(0, 120);
  const from = (url, origin) => (typeof url === 'string' && url.startsWith(`${origin}/`) ? url : '');
  function photoFrom(json) {
    const page = json && json.query && json.query.pages && json.query.pages[0], i = page && page.imageinfo && page.imageinfo[0];
    if (!i) return null;
    const meta = i.extmetadata || {}, value = k => plain(meta[k] && meta[k].value);
    const src = from(i.thumburl, UPLOAD), page_ = from(i.descriptionurl, COMMONS);
    return src && page_ ? { src, page: page_, author: value('Artist'), license: value('LicenseShortName') } : null;
  }
  async function photoOf(qid) {
    if (!/^Q\d+$/.test(qid || '')) return null;
    const file = imageName(await getJson(api(WIKIDATA, { action: 'wbgetentities', ids: qid, props: 'claims' })));
    if (!file) return null;
    return photoFrom(await getJson(api(COMMONS, { action: 'query', titles: `File:${file}`, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: String(PHOTO_PX) })));
  }
  // Sprache der Seite zuerst, sonst Englisch
  async function lookup(area, city, lang) {
    for (const l of lang === 'en' ? ['en'] : [lang, 'en']) {
      const page = pickPage(await getJson(searchUrl(l, area.name, city)), area, city);
      if (!page) continue;
      // Der Text steht auch dann, wenn die Bildabfrage scheitert
      const photo = await photoOf(page.pageprops && page.pageprops.wikibase_item).catch(e => { console.debug(e); return null; });
      return { text: shorten(page.extract), lang: l, url: `${WIKI[l]}/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`, photo };
    }
    return { text: '', photo: null };
  }

  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  const link = (text, href) => el('a', { textContent: text, href, target: '_blank', rel: 'noopener' });
  function fill(box, name, info) {
    const { text, photo } = info, parts = [];
    if (photo) {
      const credit = el('p', { className: 'muted' });
      credit.append(t('Foto: {credit}', { credit: [photo.author, photo.license].filter(Boolean).join(', ') || 'Wikimedia Commons' }), ' · ', link('Wikimedia Commons', photo.page));
      parts.push(el('img', { src: photo.src, alt: t('Foto aus {name}', { name }), loading: 'lazy', decoding: 'async' }), credit);
    }
    if (text) {
      const source = el('p', { className: 'muted' });
      source.append(link(t('Quelle: Wikipedia'), info.url), ' · CC BY-SA 4.0');
      parts.push(el('p', { textContent: text, lang: info.lang }), source);
    }
    box.replaceChildren(...(parts.length ? parts : [el('p', { className: 'muted', textContent: t('Kein Wikipedia-Artikel zu diesem Viertel gefunden.') })]));
  }

  const known = new Map(), open = new Set(); // Antworten und aufgeklappte Viertel überstehen das Neuzeichnen
  const lang = () => (document.documentElement.lang === 'en' ? 'en' : 'de');
  async function show(b, box, d, area) {
    const key = `${d.q}|${A.areaKey(area)}`;
    box.hidden = false; b.setAttribute('aria-expanded', 'true'); b.textContent = t('Foto & Kurzinfo ausblenden'); open.add(key);
    if (box.dataset.done) return;
    box.replaceChildren(el('p', { className: 'muted', textContent: t('Lädt …') }));
    try {
      if (!known.has(key)) known.set(key, lookup(area, String(d.geo.name).split(',')[0], lang()));
      fill(box, area.name, await known.get(key)); box.dataset.done = '1';
    } catch (e) {
      console.debug(e); known.delete(key);
      box.replaceChildren(el('p', { className: 'warn', textContent: t('Wikipedia gerade nicht erreichbar. Bitte später nochmal versuchen.') }));
    }
  }
  function hide(b, box, key) { box.hidden = true; open.delete(key); b.setAttribute('aria-expanded', 'false'); b.textContent = t('Foto & Kurzinfo'); }

  function decorate() {
    const v = A.view(), d = A.data(); if (!v || !d) return;
    $('results').querySelectorAll('article').forEach((art, i) => {
      const a = v.ranked[+art.dataset.i], map = art.querySelector('button[data-map]');
      if (!a || !map || art.querySelector('button.wiki')) return;
      const key = `${d.q}|${A.areaKey(a)}`, id = `wiki-${art.dataset.i}-${i}`;
      const b = el('button', { type: 'button', className: 'link wiki', textContent: t('Foto & Kurzinfo') });
      const box = el('div', { className: 'wikibox', id, hidden: true });
      b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', id);
      b.onclick = () => (box.hidden ? show(b, box, d, a) : hide(b, box, key));
      map.after(' ', b); b.parentElement.after(box);
      if (open.has(key)) show(b, box, d, a);
    });
  }
  new MutationObserver(decorate).observe($('results'), { childList: true });

  window.StayMatchWiki = { titleFits, pickPage, shorten, imageName, photoFrom, plain };
})();
