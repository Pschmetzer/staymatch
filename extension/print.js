// StayMatch – druckbare Top 3 und Bild-Export. Liest nur den lokal gespeicherten Stand (printTop) und zeigt ihn als Text; keine Anfragen, kein HTML aus fremden Texten.
(() => {
  const I18n = window.StayMatchI18n, t = (k, v) => I18n.t(k, v);
  const $ = id => document.getElementById(id);
  const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v); for (const k of kids.flat()) if (k != null) e.append(k instanceof Node ? k : String(k)); return e; };
  const safeUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : null; } catch { return null; } };
  // Bild „Unsere Top 3“ für den Gruppenchat: nur Text auf dem Canvas, keine Fotos, keine Links, keine Anfragen
  const W = 1080, PAD = 56, CARD = 250, FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  // höchstens max Zeilen; was nicht passt, endet mit „…“ (auch ein einzelnes überlanges Wort)
  function wrap(g, text, width, max) {
    const out = [];
    let line = '';
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (g.measureText(next).width <= width) { line = next; continue; }
      if (line) out.push(line);
      line = word;
    }
    if (line) out.push(line);
    const fit = (s, more) => {
      if (!more && g.measureText(s).width <= width) return s;
      const chars = Array.from(s);
      while (chars.length && g.measureText(chars.join('') + '…').width > width) chars.pop();
      return chars.join('') + '…';
    };
    return out.slice(0, max).map((s, i) => fit(s, i === max - 1 && out.length > max));
  }
  function draw(p, noPrices) {
    const items = p.items.slice(0, 5), cv = document.createElement('canvas'), g = cv.getContext && cv.getContext('2d');
    if (!g) return null;
    cv.width = W; cv.height = 220 + items.length * CARD + 100;
    const write = (s, x, y, size, color, weight = 400, align = 'left') => { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); };
    const line = (s, x, y, width, size, color, weight = 400) => { g.font = `${weight} ${size}px ${FONT}`; write(wrap(g, s, width, 1)[0], x, y, size, color, weight); };
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, cv.height);
    write(t(p.people === 1 ? 'print.img.titleSolo' : 'print.img.titleGroup', { n: items.length }), PAD, 110, 64, '#1d1d1f', 700);
    write([p.people ? t('print.people', { n: p.people }) : null, p.nights ? t('print.nights', { n: p.nights }) : null].filter(Boolean).join(' · '), PAD, 168, 34, '#6b6b70');
    items.forEach((it, i) => {
      const top = 210 + i * CARD, x = PAD + 96, width = W - x - PAD;
      g.fillStyle = '#d8d6d0'; g.fillRect(PAD, top, W - 2 * PAD, 2);
      g.fillStyle = '#5b47d6'; g.beginPath(); g.arc(PAD + 34, top + 62, 34, 0, 2 * Math.PI); g.fill();
      write(String(it.rank ?? i + 1), PAD + 34, top + 75, 36, '#ffffff', 700, 'center');
      write(String(it.score), W - PAD, top + 78, 56, '#5b47d6', 700, 'right');
      write(t('print.img.points'), W - PAD, top + 112, 26, '#6b6b70', 400, 'right');
      g.font = `700 38px ${FONT}`;
      const title = wrap(g, it.title || t('print.stay'), width - 150, 2); // rechts stehen die Punkte
      title.forEach((s, n) => write(s, x, top + 60 + n * 46, 38, '#1d1d1f', 700));
      let y = top + 60 + title.length * 46;
      const where = [it.area, it.rating != null ? `★ ${I18n.dec(String(it.rating))}` : null].filter(Boolean).join(' · ');
      if (where) { line(where, x, y, width - 150, 30, '#6b6b70'); y += 42; }
      const price = noPrices ? null : it.perHead || it.price;
      if (price) { line(price, x, y, width, 34, '#1d1d1f', 600); y += 40; }
      if (it.flag) line(it.flag, x, y, width, 26, '#9a5b00');
    });
    write(`StayMatch · ${I18n.date(p.at)}`, PAD, cv.height - 40, 28, '#6b6b70');
    return cv;
  }
  const toFile = cv => new Promise(res => cv.toBlob(b => res(b ? new File([b], 'staymatch-top.png', { type: 'image/png' }) : null), 'image/png'));
  function offerImage(p, noPrices) {
    const info = $('imgInfo');
    const file = async () => { try { const cv = draw(p, noPrices); return cv ? await toFile(cv) : null; } catch { return null; } };
    const save = f => {
      const a = el('a', { href: URL.createObjectURL(f), download: f.name });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      info.textContent = t('print.img.saved');
    };
    $('imgSave').hidden = false;
    $('imgSave').onclick = async () => { const f = await file(); if (f) save(f); else info.textContent = t('print.img.failed'); };
    let shareable = false;
    try { shareable = !!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }); } catch {}
    $('imgShare').hidden = !shareable;
    $('imgShare').onclick = async () => {
      const f = await file();
      if (!f) { info.textContent = t('print.img.failed'); return; }
      // abgebrochener Dialog: nichts tun; geht Teilen nicht, speichern
      try { await navigator.share({ files: [f] }); } catch (e) { if (e?.name !== 'AbortError') save(f); }
    };
  }

  function render(p, noPrices) {
    const list = $('list');
    list.replaceChildren();
    if (!p || !Array.isArray(p.items) || !p.items.length) { $('meta').textContent = t('print.empty'); return; }
    $('meta').textContent = [I18n.date(p.at), p.people ? t('print.people', { n: p.people }) : null, p.nights ? t('print.nights', { n: p.nights }) : null, p.count ? t('print.rated', { n: p.count }) : null].filter(Boolean).join(' · ');
    offerImage(p, noPrices); // „ohne Preise“ aus dem Popup gilt auch fürs Bild
    const items = p.items.slice(0, 5); // Panel liefert 3 oder 5 (topN)
    if (items.length > 3) for (const e of [document.querySelector('title'), document.querySelector('h1')]) for (const n of e?.childNodes || []) if (n.nodeType === 3) n.textContent = n.textContent.replace('Top 3', `Top ${items.length}`);
    for (const it of items) {
      const url = safeUrl(it.url);
      list.append(el('article', {},
        el('h2', {}, el('span', { class: 'rank' }, it.rank), it.title || t('print.stay'), el('span', { class: 'score' }, `${it.score}/100`)),
        el('div', { class: 'muted' }, [it.kind, it.locality, it.rating != null ? `★ ${I18n.dec(it.rating)}${it.reviewCount ? ` (${it.reviewCount})` : ''}` : null, it.price].filter(Boolean).join(' · ')),
        (it.why || []).length || (it.warn || []).length ? el('ul', {}, (it.why || []).map(w => el('li', {}, w)), (it.warn || []).map(w => el('li', { class: 'warn' }, el('span', { 'aria-hidden': 'true' }, '⚠ '), el('span', { class: 'sr' }, t('panel.warnPrefix')), w))) : null,
        url ? el('div', { class: 'muted' }, el('a', { href: url, rel: 'noopener' }, url)) : null));
    }
  }
  $('printBtn').onclick = () => window.print();
  chrome.storage.local.get(['printTop', 'settings']).then(r => { I18n.setLang(r.settings?.lang); I18n.apply(document); render(r.printTop, !!r.settings?.share?.noPrices); }).catch(() => render(null));
})();
