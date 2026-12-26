// StayMatch – Erinnerungs-Karte nach der Reise (/erinnerung). Alles bleibt im Browser: die Einträge in localStorage (sm_memories),
// Fotos nur im Arbeitsspeicher dieser Seite. Die App verlinkt hierher mit „#c=Stadt&a=Viertel&v=Art&d=Datum“ (der Teil hinter # geht an keinen Server).
(function (root) {
  const STORE = 'sm_memories', MAX = 200;
  const VIBES = {
    party: ['Party-Viertel', 'party quarter'], chill: ['Chill-Viertel', 'chill quarter'], sights: ['Sightseeing-Viertel', 'sightseeing quarter'],
    food: ['Food-Viertel', 'foodie quarter'], arts: ['Kultur-Viertel', 'culture quarter'], shop: ['Shopping-Viertel', 'shopping quarter'], mixed: ['gemischtes Viertel', 'mixed quarter'],
  };
  const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  function cleanEntry(e) {
    if (!e || typeof e !== 'object') return null;
    const city = clean(e.city, 60), area = clean(e.area, 60), date = /^\d{4}-\d\d-\d\d$/.test(e.date) ? e.date : '';
    if (!city || !area || !date) return null;
    const stars = Math.floor(+e.stars);
    return { city, area, date, vibe: Object.hasOwn(VIBES, e.vibe) ? e.vibe : 'mixed', stars: stars >= 1 && stars <= 5 ? stars : 0, note: clean(e.note, 120) };
  }
  const key = e => `${e.city}|${e.area}|${e.date}`.toLowerCase();
  const cleanList = v => (Array.isArray(v) ? v : []).map(cleanEntry).filter(Boolean).slice(-MAX);
  // Derselbe Ort am selben Tag ersetzt den alten Eintrag
  const addEntry = (list, e) => { const c = cleanEntry(e); return c ? [...list.filter(x => key(x) !== key(c)), c].slice(-MAX) : list; };
  function fromHash(hash) {
    const p = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    return { city: clean(p.get('c'), 60), area: clean(p.get('a'), 60), vibe: Object.hasOwn(VIBES, p.get('v')) ? p.get('v') : '', date: /^\d{4}-\d\d-\d\d$/.test(p.get('d')) ? p.get('d') : '' };
  }
  const starText = n => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '');

  // Jahresrückblick aus den gemerkten Orten; null, wenn es im Jahr keine gibt
  function wrapped(list, year) {
    const mine = cleanList(list).filter(e => e.date.startsWith(year + '-'));
    if (!mine.length) return null;
    const count = f => [...mine.reduce((m, e) => m.set(f(e), (m.get(f(e)) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
    const rated = mine.filter(e => e.stars);
    return {
      year: String(year), places: mine.length, cities: count(e => e.city), vibes: count(e => e.vibe),
      stars: rated.length ? Math.round(10 * rated.reduce((n, e) => n + e.stars, 0) / rated.length) / 10 : 0,
      best: [...rated].sort((a, b) => b.stars - a.stars || b.date.localeCompare(a.date))[0] || null,
    };
  }
  function wrappedLines(w, en) {
    const [vibe, n] = w.vibes[0], name = VIBES[vibe][en ? 1 : 0];
    const out = [
      en ? `You stayed ${n}× in a ${name}` : `Du warst ${n}× in: ${name}`,
      en ? `${w.places} ${w.places === 1 ? 'stay' : 'stays'} in ${w.cities.length} ${w.cities.length === 1 ? 'city' : 'cities'}` : `${w.places} ${w.places === 1 ? 'Aufenthalt' : 'Aufenthalte'} in ${w.cities.length} ${w.cities.length === 1 ? 'Stadt' : 'Städten'}`,
      en ? `Most often: ${w.cities[0][0]}` : `Am häufigsten: ${w.cities[0][0]}`,
      ...w.vibes.slice(1, 3).map(([v, c]) => `${c}× ${VIBES[v][en ? 1 : 0]}`),
    ];
    if (w.stars) out.push(en ? `Average rating ${w.stars} of 5` : `Im Schnitt ${String(w.stars).replace('.', ',')} von 5 Sternen`);
    if (w.best) out.push(en ? `Favourite: ${w.best.area}, ${w.best.city}` : `Liebling: ${w.best.area}, ${w.best.city}`);
    return out;
  }

  const api = { VIBES, cleanEntry, cleanList, addEntry, fromHash, starText, wrapped, wrappedLines };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  const en = !/^de\b/i.test(navigator.language || 'de');
  const EN = { head: 'Trip memory card', intro: 'Where did you stay and how was it? Everything stays in this browser; photos are neither saved nor uploaded.', city: 'City', area: 'Neighbourhood', date: 'Arrival', vibe: 'Kind of quarter', stars: 'Rating', note: 'What stays with you?', save: 'Remember', list: 'Remembered places', empty: 'Nothing yet. In the neighbourhood search every area has “Remember after the trip”.', card: 'Make a card', wrapped: 'Your year in travel', year: 'Year', makeYear: 'Draw review', photos: 'Photos (up to 4)', make: 'Draw card', download: 'Save as image' };
  const say = (d, e) => (en ? e : d);
  const $ = id => document.getElementById(id);
  const el = (tag, text) => { const x = document.createElement(tag); if (text != null) x.textContent = text; return x; };
  if (en) {
    document.documentElement.lang = 'en'; document.title = 'Trip memory card · StayMatch';
    for (const e of document.querySelectorAll('[data-t]')) e.textContent = EN[e.dataset.t];
  }
  const vibeName = v => VIBES[v][en ? 1 : 0];
  const read = () => { try { return cleanList(JSON.parse(localStorage.getItem(STORE))); } catch { return []; } };
  const write = l => { try { localStorage.setItem(STORE, JSON.stringify(l)); return true; } catch { return false; } };
  let list = read();
  const dateText = d => new Date(d + 'T12:00:00').toLocaleDateString(en ? 'en-GB' : 'de');

  for (const v of Object.keys(VIBES)) $('vibe').add(new Option(vibeName(v), v));
  $('vibe').value = 'mixed';
  $('stars').add(new Option(say('keine', 'none'), '0'));
  for (let i = 5; i >= 1; i--) $('stars').add(new Option(starText(i), String(i)));
  function prefill() {
    const h = fromHash(location.hash);
    for (const [id, v] of [['city', h.city], ['area', h.area], ['vibe', h.vibe], ['date', h.date]]) if (v) $(id).value = v;
  }
  prefill(); addEventListener('hashchange', prefill);

  function render() {
    $('empty').hidden = !!list.length;
    $('entries').textContent = '';
    for (const e of [...list].sort((a, b) => b.date.localeCompare(a.date))) {
      const li = el('li', `${e.area}, ${e.city} · ${dateText(e.date)} · ${vibeName(e.vibe)}${e.stars ? ' · ' + starText(e.stars) : ''}${e.note ? ' · „' + e.note + '“' : ''} `);
      const del = el('button', say('Löschen', 'Delete')); del.type = 'button'; del.setAttribute('aria-label', say(`${e.area} löschen`, `Delete ${e.area}`));
      del.onclick = () => { list = list.filter(x => x !== e); write(list); render(); };
      li.append(del); $('entries').append(li);
    }
    const cities = [...new Set(list.map(e => e.city))], sel = $('cardCity'), was = sel.value;
    sel.textContent = ''; for (const c of cities) sel.add(new Option(c, c));
    if (cities.includes(was)) sel.value = was;
    $('cardBox').hidden = !list.length;
    const years = [...new Set(list.map(e => e.date.slice(0, 4)))].sort().reverse(), ys = $('year'), wasY = ys.value;
    ys.textContent = ''; for (const y of years) ys.add(new Option(y, y));
    if (years.includes(wasY)) ys.value = wasY;
    $('yearBox').hidden = !list.length; showYear();
  }
  function showYear() {
    const w = wrapped(list, $('year').value), ul = $('yearList');
    ul.textContent = ''; $('yearCanvas').hidden = true; $('yearSave').hidden = true;
    for (const line of w ? wrappedLines(w, en) : []) ul.append(el('li', line));
  }
  $('year').onchange = showYear;
  $('yearMake').onclick = () => {
    const w = wrapped(list, $('year').value); if (!w) return;
    const title = say(`Mein Reisejahr ${w.year}`, `My ${w.year} in travel`), lines = wrappedLines(w, en);
    const ok = paint($('yearCanvas'), title, lines.map(l => [l, '']), []);
    $('yearCanvas').hidden = !ok; $('yearSave').hidden = !ok; $('yearCanvas').setAttribute('aria-label', `${title}: ${lines.join(', ')}`);
  };
  $('yearSave').onclick = () => download($('yearCanvas'), 'staymatch-reisejahr.png');
  $('add').addEventListener('submit', ev => {
    ev.preventDefault();
    const entry = cleanEntry(Object.fromEntries(['city', 'area', 'date', 'vibe', 'stars', 'note'].map(id => [id, $(id).value])));
    if (!entry) return;
    list = addEntry(list, entry);
    $('msg').textContent = write(list) ? say('Gemerkt.', 'Saved.') : say('Der Browser speichert gerade nichts.', 'Your browser is not saving anything right now.');
    render(); $('cardCity').value = entry.city;
  });

  // ---------- Bild zeichnen (1080 × 1350) ----------
  const fit = (g, text, max) => { let s = String(text); while (s.length > 1 && g.measureText(s).width > max) s = s.slice(0, -2) + '…'; return s; };
  function paint(canvas, title, lines, images) {
    const g = canvas.getContext('2d'); if (!g) return false;
    const W = canvas.width, H = canvas.height;
    g.fillStyle = '#121216'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#9d8cff'; g.font = '600 34px sans-serif'; g.fillText('StayMatch', 60, 90);
    g.fillStyle = '#f4f4f6'; g.font = '700 70px sans-serif'; g.fillText(fit(g, title, W - 120), 60, 185);
    let y = 250;
    const size = images.length > 1 ? 470 : 960, high = images.length > 2 ? 310 : 520;
    images.forEach((img, i) => {
      const w = images.length === 1 ? 960 : size, x = 60 + (images.length > 1 ? (i % 2) * 490 : 0), top = y + Math.floor(i / 2) * (high + 20);
      const scale = Math.max(w / img.width, high / img.height), sw = w / scale, sh = high / scale; // zuschneiden statt verzerren
      g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, top, w, high);
    });
    if (images.length) y += Math.ceil(images.length / 2) * (high + 20) + 20;
    for (const [head, sub] of lines) {
      if (y > H - 120) break;
      g.fillStyle = '#f4f4f6'; g.font = '600 40px sans-serif'; g.fillText(fit(g, head, W - 120), 60, y + 40);
      g.fillStyle = '#9a9aa4'; g.font = '30px sans-serif'; if (sub) g.fillText(fit(g, sub, W - 120), 60, y + 84);
      y += sub ? 112 : 70;
    }
    g.fillStyle = '#9a9aa4'; g.font = '26px sans-serif'; g.fillText('staymatch.pro', 60, H - 40);
    return true;
  }
  function download(canvas, name) {
    canvas.toBlob(b => {
      if (!b) return;
      const a = el('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, 'image/png');
  }
  $('make').onclick = async () => {
    const city = $('cardCity').value, mine = list.filter(e => e.city === city).sort((a, b) => a.date.localeCompare(b.date));
    if (!mine.length) return;
    const images = [];
    for (const f of [...$('photos').files].slice(0, 4)) { try { images.push(await createImageBitmap(f)); } catch {} } // kein <img>: die CSP bleibt ohne blob:
    const lines = mine.slice(-6).map(e => [`${e.area} ${starText(e.stars)}`.trim(), [dateText(e.date), vibeName(e.vibe), e.note].filter(Boolean).join(' · ')]);
    const ok = paint($('canvas'), say(`Wir waren in ${city}`, `We were in ${city}`), lines, images);
    $('canvas').hidden = !ok; $('save').hidden = !ok;
    $('canvas').setAttribute('aria-label', `${city}: ${lines.map(l => l[0]).join(', ')}`);
    $('cardMsg').textContent = ok ? '' : say('Dein Browser kann das Bild nicht zeichnen.', 'Your browser cannot draw the image.');
  };
  $('save').onclick = () => download($('canvas'), 'staymatch-erinnerung.png');
  render();
})(typeof window !== 'undefined' ? window : globalThis);
