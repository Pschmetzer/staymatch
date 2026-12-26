// StayMatch Viertel-Finder: Foto je Viertel (Wikipedia-Artikel → Wikidata → Wikimedia Commons).
// Erst nach Klick auf „Foto zeigen“ wird gefragt; nur DOM-Knoten, kein innerHTML (Trusted Types).
(function () {
  const A = window.SMApp, SM = window.StayMatch, { t } = window.StayMatchI18n;
  const norm = window.StayMatchCore.normCity;
  const $ = id => document.getElementById(id);
  const TIMEOUT_MS = 8000, NEAR_M = 3000, PHOTO_PX = 640;

  async function getJson(url) {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error(r.status);
      return await r.json();
    } finally { clearTimeout(timer); }
  }
  const api = (host, params) => `https://${host}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params })}`;
  const WIKI = { de: 'de.wikipedia.org', en: 'en.wikipedia.org' };

  const searchUrl = (lang, name, city) => api(WIKI[lang], {
    action: 'query', generator: 'search', gsrsearch: `${name} ${city}`, gsrnamespace: '0', gsrlimit: '10',
    prop: 'coordinates|pageprops', colimit: 'max', ppprop: 'wikibase_item|disambiguation',
  });
  // „Kreuzberg“, „Gràcia (Barcelona)“, „Berlin-Kreuzberg“: Titel ohne Zusatz muss der Viertelname sein
  const titleFits = (title, name, city) => {
    const bare = norm(String(title).replace(/\s*\([^)]*\)$/, '').split(',')[0]), n = norm(name);
    return bare === n || bare === `${norm(city)}-${n}`;
  };
  // Nur ein Artikel mit passendem Namen und Koordinaten in der Nähe: sonst lieber kein Foto als eines vom falschen Ort
  function pickPage(json, area, city) {
    const pages = json && json.query && Array.isArray(json.query.pages) ? json.query.pages : [];
    return pages.filter(p => {
      const c = p && p.coordinates && p.coordinates[0];
      return c && !(p.pageprops && 'disambiguation' in p.pageprops) && titleFits(p.title, area.name, city) && SM.distM(area, { lat: +c.lat, lon: +c.lon }) <= NEAR_M;
    }).sort((a, b) => (a.index || 0) - (b.index || 0))[0] || null;
  }
  const imageName = json => {
    const e = json && json.entities && Object.values(json.entities)[0];
    const v = e && e.claims && e.claims.P18 && e.claims.P18[0] && e.claims.P18[0].mainsnak && e.claims.P18[0].mainsnak.datavalue;
    return v && typeof v.value === 'string' ? v.value : '';
  };
  // Urheberangaben kommen als HTML: nur der Text
  const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#039': "'", nbsp: ' ' };
  const plain = html => String(html || '').replace(/<[^>]*>/g, ' ').replace(/&(amp|lt|gt|quot|#0?39|nbsp);/g, (m, k) => ENTITY[k]).replace(/\s+/g, ' ').trim().slice(0, 120);
  const from = (url, host) => (typeof url === 'string' && url.startsWith(`https://${host}/`) ? url : '');
  function photoFrom(json) {
    const page = json && json.query && json.query.pages && json.query.pages[0], i = page && page.imageinfo && page.imageinfo[0];
    if (!i) return null;
    const meta = i.extmetadata || {}, value = k => plain(meta[k] && meta[k].value);
    const src = from(i.thumburl, 'upload.wikimedia.org'), page_ = from(i.descriptionurl, 'commons.wikimedia.org');
    return src && page_ ? { src, page: page_, author: value('Artist'), license: value('LicenseShortName') } : null;
  }
  async function photoOf(qid) {
    if (!/^Q\d+$/.test(qid || '')) return null;
    const file = imageName(await getJson(api('www.wikidata.org', { action: 'wbgetentities', ids: qid, props: 'claims' })));
    if (!file) return null;
    return photoFrom(await getJson(api('commons.wikimedia.org', { action: 'query', titles: `File:${file}`, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: String(PHOTO_PX) })));
  }
  // Sprache der Seite zuerst, sonst Englisch
  async function lookup(area, city, lang) {
    for (const l of lang === 'en' ? ['en'] : [lang, 'en']) {
      const page = pickPage(await getJson(searchUrl(l, area.name, city)), area, city);
      if (page) return { photo: await photoOf(page.pageprops && page.pageprops.wikibase_item) };
    }
    return { photo: null };
  }

  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  const link = (text, href) => el('a', { textContent: text, href, target: '_blank', rel: 'noopener' });
  function fill(box, name, info) {
    const { photo } = info;
    if (!photo) return box.replaceChildren(el('p', { className: 'muted', textContent: t('Kein Foto gefunden.') }));
    const img = el('img', { src: photo.src, alt: t('Foto aus {name}', { name }), loading: 'lazy', decoding: 'async' });
    const credit = el('p', { className: 'muted' });
    credit.append(t('Foto: {credit}', { credit: [photo.author, photo.license].filter(Boolean).join(', ') || 'Wikimedia Commons' }), ' · ', link('Wikimedia Commons', photo.page));
    box.replaceChildren(img, credit);
  }

  const known = new Map(), open = new Set(); // Antworten und aufgeklappte Viertel überstehen das Neuzeichnen
  const lang = () => (document.documentElement.lang === 'en' ? 'en' : 'de');
  async function show(b, box, d, area) {
    const key = `${d.q}|${A.areaKey(area)}`;
    box.hidden = false; b.setAttribute('aria-expanded', 'true'); b.textContent = t('Foto ausblenden'); open.add(key);
    if (box.dataset.done) return;
    box.replaceChildren(el('p', { className: 'muted', textContent: t('Lädt …') }));
    try {
      if (!known.has(key)) known.set(key, lookup(area, String(d.geo.name).split(',')[0], lang()));
      fill(box, area.name, await known.get(key)); box.dataset.done = '1';
    } catch (e) {
      console.debug(e); known.delete(key);
      box.replaceChildren(el('p', { className: 'warn', textContent: t('Foto gerade nicht abrufbar. Bitte später nochmal versuchen.') }));
    }
  }
  function hide(b, box, key) { box.hidden = true; open.delete(key); b.setAttribute('aria-expanded', 'false'); b.textContent = t('Foto zeigen'); }

  function decorate() {
    const v = A.view(), d = A.data(); if (!v || !d) return;
    $('results').querySelectorAll('article').forEach((art, i) => {
      const a = v.ranked[+art.dataset.i], map = art.querySelector('button[data-map]');
      if (!a || !map || art.querySelector('button.wiki')) return;
      const key = `${d.q}|${A.areaKey(a)}`, id = `wiki-${art.dataset.i}-${i}`;
      const b = el('button', { type: 'button', className: 'link wiki', textContent: t('Foto zeigen') });
      const box = el('div', { className: 'wikibox', id, hidden: true });
      b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', id);
      b.onclick = () => (box.hidden ? show(b, box, d, a) : hide(b, box, key));
      map.after(' ', b); b.parentElement.after(box);
      if (open.has(key)) show(b, box, d, a);
    });
  }
  new MutationObserver(decorate).observe($('results'), { childList: true });

  window.StayMatchWiki = { titleFits, pickPage, imageName, photoFrom, plain };
})();
