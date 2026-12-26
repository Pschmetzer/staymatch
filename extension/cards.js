// StayMatch – Moodboard und Steckbrief je Unterkunft (cards.html). Liest nur den lokalen Stand, stellt selbst keine Anfragen: Die Bilder stehen als Verweise
// auf das Airbnb-CDN in der erzeugten Datei und werden erst beim Öffnen dieser Datei geladen (die Seiten des Plugins dürfen keine fremden Bilder laden).
(() => {
  const I18n = window.StayMatchI18n, t = (k, v) => I18n.t(k, v);
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const url = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x : null; } catch { return null; } };
  const cdnImage = u => { const x = url(u); if (!x || !(x.hostname === 'muscache.com' || x.hostname.endsWith('.muscache.com'))) return null; if (x.searchParams.has('im_w')) x.searchParams.set('im_w', '720'); return x.href; };
  const roomUrl = u => { const x = url(u); return x && /(^|\.)airbnb\.[a-z.]+$/.test(x.hostname) && x.pathname.startsWith('/rooms/') ? x.origin + x.pathname : null; };
  const save = f => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  const canShare = type => { try { return !!navigator.canShare?.({ files: [new File([''], 'a', { type })] }); } catch { return false; } };
  // abgebrochener Dialog: nichts tun; geht Teilen nicht, speichern
  const share = async f => { try { await navigator.share({ files: [f] }); } catch (e) { if (e?.name !== 'AbortError') save(f); } };

  function moodboardHtml(items) {
    const tiles = items.map(i => {
      const link = roomUrl(i.url), name = esc(i.title || i.kind || t('cards.stay')), img = `<img src="${esc(cdnImage(i.image))}" alt="${name}" referrerpolicy="no-referrer">`;
      return `<figure>${link ? `<a href="${esc(link)}" rel="noopener noreferrer">${img}</a>` : img}<figcaption>${name}${i.locality ? ` · ${esc(i.locality)}` : ''}</figcaption></figure>`;
    }).join('\n');
    return `<!doctype html>
<html lang="${I18n.lang()}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https://*.muscache.com https://muscache.com; style-src 'unsafe-inline'">
<meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t('cards.mood.title'))}</title>
<style>body{margin:0;padding:16px;font:14px/1.4 system-ui;background:#111;color:#eee}main{columns:3 220px;gap:12px}figure{margin:0 0 12px;break-inside:avoid}img{width:100%;border-radius:12px;display:block}figcaption{padding:4px 2px;overflow-wrap:anywhere}a{color:inherit}</style></head>
<body><h1>${esc(t('cards.mood.title'))}</h1><main>
${tiles}
</main><p>${esc(t('cards.mood.foot'))}</p></body></html>
`;
  }

  // Steckbrief als Bild: nur Text auf dem Canvas, aus dem, was lokal gespeichert ist
  function facts(l, all) {
    const R = window.StayMatchRank, last = all.lastSearch, trip = all.trip;
    const top = last?.top?.find(x => x.id === l.id);
    const people = last?.people || trip?.people?.length || null, nights = last?.nights || trip?.nights || null;
    const total = top?.stay ?? l.stayTotal ?? (l.pricePerNight && nights ? l.pricePerNight * nights : null);
    const area = R.areaFor(l, trip?.areas);
    const warn = [...(top?.warn || []), ...(window.StayMatchHints?.warnings(l.hints) || []), ...(l.scamSignals || [])].map(w => String(w).replace(/^⚠️\s*/, ''));
    return { title: l.title || l.kind || t('cards.stay'), locality: l.locality || null, people, nights, total, currency: l.currency,
      beds: l.beds ?? null, bedrooms: l.bedrooms ?? null, area: area ? { name: area.name, total: area.total } : null, warn: [...new Set(warn)].slice(0, 5) };
  }
  const W = 1080, H = 1350, PAD = 64, FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  function wrap(g, text, width, max) {
    const out = [''];
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
      const i = out.length - 1, next = out[i] ? `${out[i]} ${word}` : word;
      if (!out[i] || g.measureText(next).width <= width) out[i] = next; else out.push(word);
    }
    const lines = out.slice(0, max), cut = s => { const c = Array.from(s); while (c.length && g.measureText(c.join('') + '…').width > width) c.pop(); return c.join('') + '…'; };
    return lines.map((s, i) => (g.measureText(s).width > width || (i === max - 1 && out.length > max) ? cut(s) : s));
  }
  function draw(f, noPrices) {
    const cv = document.createElement('canvas'), g = cv.getContext && cv.getContext('2d');
    if (!g) return null;
    cv.width = W; cv.height = H;
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
    let y = 110;
    const text = (s, size, color, weight = 400, lines = 1, gap = 14) => {
      g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = 'left';
      for (const line of wrap(g, s, W - 2 * PAD, lines)) { g.fillText(line, PAD, y); y += size + gap; }
    };
    text(f.title, 56, '#1d1d1f', 700, 3);
    if (f.locality) text(f.locality, 34, '#6b6b70');
    y += 30;
    const money = v => window.StayMatchRank.money(v, f.currency);
    if (!noPrices) {
      if (f.total != null) {
        if (f.people > 1) text(t('cards.card.perHead', { p: money(f.total / f.people) }), 72, '#5b47d6', 700);
        text(t('cards.card.total', { p: money(f.total) }), 36, '#1d1d1f');
      } else text(t('cards.card.noPrice'), 36, '#6b6b70');
    }
    const trip = [f.people && t('cards.card.people', { n: f.people }), f.nights && t('cards.card.nights', { n: f.nights })].filter(Boolean).join(' · ');
    if (trip) text(trip, 34, '#6b6b70');
    y += 30;
    const beds = [f.beds != null && t('cards.card.beds', { n: f.beds }), f.bedrooms != null && t('cards.card.bedrooms', { n: f.bedrooms })].filter(Boolean).join(' · ');
    text(beds || t('cards.card.bedsUnknown'), 42, '#1d1d1f', 600);
    text(f.area ? t('cards.card.area', f.area) : t('cards.card.noArea'), f.area ? 42 : 32, '#1d1d1f', f.area ? 600 : 400, 2);
    y += 30;
    if (f.warn.length) {
      text(t('cards.card.warn'), 38, '#9a5b00', 700);
      for (const w of f.warn) if (y < H - 170) text(`• ${w}`, 32, '#9a5b00', 400, 2, 10);
    } else text(t('cards.card.noWarn'), 32, '#6b6b70');
    y = H - 50;
    text('StayMatch', 30, '#6b6b70');
    return cv;
  }
  const cardFile = (l, all) => new Promise(res => {
    try {
      const cv = draw(facts(l, all), !!all.settings?.share?.noPrices);
      if (!cv) return res(null);
      cv.toBlob(b => res(b ? new File([b], `staymatch-${String(l.id).replace(/[^\w-]/g, '')}.png`, { type: 'image/png' }) : null), 'image/png');
    } catch { res(null); }
  });
  const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) if (k.startsWith('on')) e[k] = v; else e.setAttribute(k, v); e.append(...kids.filter(x => x != null)); return e; };
  function row(l, all) {
    const info = el('span', { class: 'muted', role: 'status' }), name = l.title || l.kind || t('cards.stay');
    const run = use => async () => { const f = await cardFile(l, all); if (f) await use(f); info.textContent = f ? t('cards.card.saved') : t('cards.card.failed'); };
    return el('li', {}, el('div', {}, `${l.vote === 1 ? '👍 ' : ''}${name}`),
      el('button', { type: 'button', 'data-card': l.id, 'aria-label': `${t('cards.card.btn')}: ${name}`, onclick: run(save) }, t('cards.card.btn')),
      canShare('image/png') ? el('button', { type: 'button', 'aria-label': `${t('cards.card.share')}: ${name}`, onclick: run(share) }, t('cards.card.share')) : null, ' ', info);
  }

  async function load() {
    const all = await chrome.storage.local.get(null);
    I18n.setLang(all.settings?.lang); I18n.apply(document);
    const listings = Object.entries(all).filter(([k, v]) => k.startsWith('l:') && v?.id).map(([, v]) => v)
      .sort((a, b) => (b.vote === 1) - (a.vote === 1) || (b.lastSeen || 0) - (a.lastSeen || 0));
    $('empty').hidden = listings.some(i => i.vote === 1);
    $('list').replaceChildren(...listings.filter(i => i.vote !== -1).slice(0, 30).map(l => row(l, all)));
    const liked = listings.filter(i => i.vote === 1 && cdnImage(i.image)).slice(0, 40);
    const file = () => new File([moodboardHtml(liked)], 'staymatch-moodboard.html', { type: 'text/html' });
    const ready = () => { if (liked.length) return true; $('moodInfo').textContent = t('cards.mood.none'); return false; };
    $('moodSave').onclick = () => { if (ready()) { save(file()); $('moodInfo').textContent = t('cards.mood.saved'); } };
    $('moodShare').hidden = !canShare('text/html');
    $('moodShare').onclick = () => { if (ready()) share(file()); };
  }
  load();
})();
