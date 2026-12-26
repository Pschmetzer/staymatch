// StayMatch – Moodboard (cards.html). Liest nur den lokalen Stand, stellt selbst keine Anfragen: Die Bilder stehen als Verweise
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

  async function load() {
    const all = await chrome.storage.local.get(null);
    I18n.setLang(all.settings?.lang); I18n.apply(document);
    const listings = Object.entries(all).filter(([k, v]) => k.startsWith('l:') && v?.id).map(([, v]) => v)
      .sort((a, b) => (b.vote === 1) - (a.vote === 1) || (b.lastSeen || 0) - (a.lastSeen || 0));
    $('empty').hidden = listings.some(i => i.vote === 1);
    const liked = listings.filter(i => i.vote === 1 && cdnImage(i.image)).slice(0, 40);
    const file = () => new File([moodboardHtml(liked)], 'staymatch-moodboard.html', { type: 'text/html' });
    const ready = () => { if (liked.length) return true; $('moodInfo').textContent = t('cards.mood.none'); return false; };
    $('moodSave').onclick = () => { if (ready()) { save(file()); $('moodInfo').textContent = t('cards.mood.saved'); } };
    $('moodShare').hidden = !canShare('text/html');
    $('moodShare').onclick = () => { if (ready()) share(file()); };
  }
  load();
})();
