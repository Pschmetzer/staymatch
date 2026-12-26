// StayMatch Viertel-Finder: Kurzbeschreibung (Wikipedia, IDEEN 104) und Foto (Wikimedia Commons, IDEEN 103) je Viertel
// unter „Details“. Die Angaben liegen vorab auf der eigenen Seite (data/info/, scripts/area-info.mjs). Nur das Foto selbst
// kommt von Wikimedia und erst nach einem Klick (wie das Kartenbild). app.js ruft window.SMInfo nach dem Zeichnen auf.
(function (root) {
  const t = (s, p) => root.StayMatchI18n.t(s, p);
  const NEAR = 300; // Name gleich und höchstens so weit weg: dasselbe Viertel
  let index = null, photos = false, seq = 0;
  const files = new Map();
  const getJson = u => root.fetch(u).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  function load(slug) {
    index = index || getJson('/data/info/index.json').catch(e => { index = null; throw e; });
    return index.then(idx => {
      const f = slug + '.json';
      if (!Object.hasOwn(idx, f)) return null;
      if (!files.has(f)) files.set(f, getJson('/data/info/' + f).catch(e => { files.delete(f); throw e; }));
      return files.get(f);
    });
  }
  // Nur Adressen der erwarteten Seiten werden zu Links oder Bildern
  const wiki = u => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)(wikipedia|wikimedia|creativecommons)\.org$/.test(x.hostname) ? u : ''; } catch { return ''; } };
  const isPhoto = u => String(u).startsWith('https://upload.wikimedia.org/');

  function block(doc, x, name) {
    const lang = root.StayMatchI18n.lang(), text = x[lang], img = x.img && isPhoto(x.img.src) ? x.img : null;
    if (!(text && text.text) && !img) return null;
    const el = (tag, cls, txt) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };
    const link = (href, txt) => {
      const url = wiki(href);
      if (!url) return doc.createTextNode(txt);
      const a = el('a', '', txt); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
    };
    const box = el('div', 'areainfo');
    if (img) {
      const fig = el('figure', 'aphoto'), btn = el('button', 'link', t('Foto von Wikimedia laden'));
      btn.type = 'button';
      btn.setAttribute('aria-label', t('Foto von {name} von Wikimedia laden. Dabei wird deine IP-Adresse an die Wikimedia-Stiftung übertragen.', { name }));
      const show = () => {
        const im = el('img'); im.alt = t('Foto aus {name}', { name }); im.loading = 'lazy'; im.referrerPolicy = 'no-referrer'; im.src = img.src;
        im.addEventListener('error', () => fig.remove());
        const cap = el('figcaption', 'hint');
        cap.append(t('Foto:') + ' ', link(img.page, img.author || 'Wikimedia Commons'), ', ', img.licenseUrl ? link(img.licenseUrl, img.license) : img.license);
        fig.replaceChildren(im, cap);
      };
      btn.addEventListener('click', () => { photos = true; root.document.querySelectorAll('#results .aphoto').forEach(f => f.smShow?.()); });
      fig.smShow = () => { if (fig.querySelector('button')) show(); };
      fig.append(btn, el('p', 'hint', t('Dabei wird deine IP-Adresse an die Wikimedia-Stiftung übertragen.')));
      box.append(fig);
      if (photos) show();
    }
    if (text && text.text) {
      const p = el('p', 'adesc', text.text + ' ');
      p.append(link(text.url, t('Wikipedia')), el('span', 'hint', ' (CC BY-SA 4.0)'));
      box.append(p);
    }
    return box;
  }

  // data = app.data(), ranked = die gezeigten Viertel in Kartenreihenfolge. Nur für vorab geladene Städte.
  root.SMInfo = function (data, ranked) {
    const run = ++seq, doc = root.document;
    if (!data || !data.snapshot) return Promise.resolve();
    return load(data.q).then(d => {
      if (run !== seq || !d) return; // inzwischen neu gezeichnet
      ranked.forEach((a, i) => {
        const more = doc.querySelector(`#area-${i} details.more`);
        const x = more && !more.querySelector('.areainfo') && d.areas.find(e => e.name === a.name && root.StayMatch.distM(a, e) <= NEAR);
        const box = x && block(doc, x, a.name);
        if (box) more.querySelector('summary').after(box);
      });
    }).catch(e => console.debug(e)); // ohne Angaben bleibt die Karte wie bisher
  };
})(typeof window !== 'undefined' ? window : globalThis);
