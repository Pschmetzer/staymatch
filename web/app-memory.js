// StayMatch Viertel-Finder: Erinnerungen nach der Reise (IDEEN 306) und Jahresrückblick daraus (307). Kein Netz: Einträge in localStorage (sm_memories),
// Fotos werden nur für das Bild gelesen und nirgends gespeichert. Zugriff auf den App-Zustand nur über window.SMApp.
(function () {
  const A = window.SMApp;
  if (!A) return;
  const t = window.StayMatchI18n.t, $ = id => document.getElementById(id);
  const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const KEY = 'sm_memories', MAX = 100, MAX_PHOTOS = 4;
  const KINDS = { party: t('Party-Viertel'), chill: t('ruhiges Viertel'), sights: t('Sehenswürdigkeiten-Viertel'), food: t('Genuss-Viertel') };
  const isDay = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s));
  // Gespeichertes nie blind benutzen
  const clean = m => m && typeof m.city === 'string' && m.city.trim() && isDay(m.from) ? {
    city: m.city.trim().slice(0, 80), area: String(m.area || '').trim().slice(0, 80), from: m.from, to: isDay(m.to) && m.to >= m.from ? m.to : m.from,
    stars: Math.min(5, Math.max(0, Math.round(+m.stars) || 0)), note: String(m.note || '').trim().slice(0, 200), kind: Object.hasOwn(KINDS, m.kind) ? m.kind : '',
  } : null;
  const list = () => { const v = A.store.get(KEY, []); return (Array.isArray(v) ? v : []).map(clean).filter(Boolean).slice(0, MAX); };
  const day = s => new Date(`${s}T00:00:00Z`).toLocaleDateString(window.StayMatchI18n.locale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const range = m => m.from === m.to ? day(m.from) : `${day(m.from)} – ${day(m.to)}`;
  const starText = n => n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '';
  const title = m => m.area ? `${m.area}, ${m.city}` : m.city;

  const field = (label, el) => make('label', {}, label, el);
  const city = make('input', { id: 'memCity', maxLength: 80, autocomplete: 'off' });
  const areas = make('datalist', { id: 'memAreas' });
  const area = make('input', { id: 'memArea', maxLength: 80, autocomplete: 'off' });
  area.setAttribute('list', 'memAreas');
  const from = make('input', { id: 'memFrom', type: 'date' }), to = make('input', { id: 'memTo', type: 'date' });
  const stars = make('select', { id: 'memStars' }, make('option', { value: '0', textContent: t('keine Angabe') }),
    ...[5, 4, 3, 2, 1].map(n => make('option', { value: String(n), textContent: starText(n) })));
  const kind = make('select', { id: 'memKind' }, make('option', { value: '', textContent: t('gemischt') }),
    ...Object.entries(KINDS).map(([value, textContent]) => make('option', { value, textContent })));
  const note = make('input', { id: 'memNote', maxLength: 200, autocomplete: 'off' });
  const saveBtn = make('button', { type: 'button', className: 'link', id: 'memSave', textContent: t('Erinnerung speichern') });
  const pick = make('select', { id: 'memPick' });
  pick.setAttribute('aria-label', t('Gespeicherte Erinnerung'));
  const photos = make('input', { id: 'memPhotos', type: 'file', accept: 'image/*', multiple: true });
  const cardBtn = make('button', { type: 'button', className: 'link', id: 'memCard', textContent: t('Erinnerungs-Bild erstellen') });
  const delBtn = make('button', { type: 'button', className: 'link', id: 'memDel', textContent: t('Erinnerung löschen') });
  const msg = make('p', { className: 'hint', id: 'memMsg' });
  msg.setAttribute('role', 'status');
  const saved = make('div', { id: 'memSaved' }, pick, field(t('Fotos fürs Bild (bis zu 4, werden nicht gespeichert)'), photos), make('div', { className: 'tools' }, cardBtn, delBtn));
  const year = make('select', { id: 'memYear' }), lines = make('ul', { id: 'memWrapped' });
  const copyBtn = make('button', { type: 'button', className: 'link', id: 'memCopy', textContent: t('Rückblick kopieren') });
  const wrapped = make('div', { id: 'memYearBox' }, field(t('Dein Reisejahr'), year), lines, copyBtn);
  const body = make('div', { className: 'body' }, field(t('Stadt'), city), field(t('Viertel'), area), areas, field(t('Von'), from), field(t('Bis'), to),
    field(t('Wie war das Viertel?'), kind), field(t('Eure Bewertung'), stars), field(t('Was bleibt in Erinnerung?'), note), saveBtn, saved, wrapped, msg);
  const box = make('details', { id: 'memories' }, make('summary', { textContent: t('Reise-Erinnerungen') }), body);
  const after = $('trips') || ($('tpl') && $('tpl').closest('details'));
  if (!after) return;
  after.after(box);
  // Das Feld steht im Suchformular: Tippen hier darf die Suche weder neu rechnen noch absenden
  for (const ev of ['input', 'change']) box.addEventListener(ev, e => e.stopPropagation());
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault(); });

  const unsure = () => { delete delBtn.dataset.sure; delBtn.textContent = t('Erinnerung löschen'); };
  // ---------- Jahresrückblick ----------
  const KIND_LINES = { party: n => t('Du warst {n}× in Party-Vierteln.', { n }), chill: n => t('Du warst {n}× in ruhigen Vierteln.', { n }),
    sights: n => t('Du warst {n}× mitten in den Sehenswürdigkeiten.', { n }), food: n => t('Du warst {n}× in Genuss-Vierteln.', { n }) };
  const most = values => { const n = new Map(); for (const v of values) n.set(v, (n.get(v) || 0) + 1); return [...n].sort((x, y) => y[1] - x[1]); };
  function summary(trips) {
    if (!trips.length) return [];
    const nights = trips.reduce((n, m) => n + Math.round((Date.parse(m.to) - Date.parse(m.from)) / 86400000), 0);
    const cities = most(trips.map(m => m.city));
    const out = [t('Reisen: {trips} · Städte: {cities} · Nächte: {nights}', { trips: trips.length, cities: cities.length, nights })];
    for (const [k, n] of most(trips.map(m => m.kind).filter(Boolean))) out.push(KIND_LINES[k](n));
    if (cities[0][1] > 1) out.push(t('Am häufigsten: {city} ({n}×).', { city: cities[0][0], n: cities[0][1] }));
    const best = trips.filter(m => m.stars).sort((x, y) => y.stars - x.stars)[0];
    if (best) out.push(t('Am besten bewertet: {name} {stars}', { name: title(best), stars: starText(best.stars) }));
    return out;
  }
  // Im Januar ist der Rückblick aufs alte Jahr gefragt, sonst aufs laufende; ohne Reisen dort das jüngste vergangene Jahr
  function renderYear(all) {
    const now = new Date(), wanted = String(now.getFullYear() - (now.getMonth() === 0 ? 1 : 0)), today = now.toISOString().slice(0, 10);
    const done = all.filter(m => m.from <= today), years = [...new Set(done.map(m => m.from.slice(0, 4)))].sort().reverse(), had = year.value;
    year.replaceChildren(...years.map(y => make('option', { value: y, textContent: y })));
    year.value = [had, wanted, years[0]].find(y => years.includes(y)) || '';
    wrapped.hidden = !years.length;
    lines.replaceChildren(...summary(done.filter(m => m.from.startsWith(year.value))).map(textContent => make('li', { textContent })));
  }
  year.onchange = () => renderYear(list());
  copyBtn.onclick = async () => {
    const text = [t('Mein Reisejahr {year} mit StayMatch', { year: year.value }), ...[...lines.children].map(li => li.textContent)].join('\n');
    try { await navigator.clipboard.writeText(text); msg.textContent = t('Rückblick kopiert.'); }
    catch { msg.textContent = t('Kopieren nicht möglich in diesem Browser.'); }
  };

  function render(selected) {
    const all = list();
    pick.replaceChildren(...all.map((m, i) => make('option', { value: String(i), textContent: `${title(m)} · ${range(m)} ${starText(m.stars)}`.trim() })));
    if (selected != null) pick.value = String(selected);
    saved.hidden = !all.length;
    renderYear(all);
    unsure();
  }
  // Beim Aufklappen: Stadt, Zeitraum und Viertel aus der aktuellen Suche vorschlagen
  box.addEventListener('toggle', () => {
    if (!box.open) return;
    const d = A.data(), v = A.view();
    areas.replaceChildren(...((v && v.ranked) || []).slice(0, 20).map(a => make('option', { value: a.name })));
    if (!city.value) city.value = (d && d.geo && d.geo.name) || $('city').value.trim();
    if (!from.value) from.value = $('checkin').value;
    if (!to.value) to.value = $('checkout').value;
  });
  area.addEventListener('change', () => {
    const v = A.view(), a = v && v.ranked.find(x => x.name === area.value);
    if (!a || !a.norm) return;
    const [top, share] = Object.keys(KINDS).map(k => [k, a.norm[k] || 0]).sort((x, y) => y[1] - x[1])[0];
    kind.value = share >= 0.4 ? top : '';
  });
  saveBtn.onclick = () => {
    const m = clean({ city: city.value, area: area.value, from: from.value, to: to.value, stars: stars.value, note: note.value, kind: kind.value });
    if (!m) { msg.textContent = t('Stadt und Anreisetag fehlen.'); return; }
    const all = list(), at = all.findIndex(x => x.city === m.city && x.area === m.area && x.from === m.from);
    if (at < 0 && all.length >= MAX) { msg.textContent = t('Höchstens {n} Erinnerungen. Lösch erst eine.', { n: MAX }); return; }
    at < 0 ? all.push(m) : all.splice(at, 1, m);
    all.sort((x, y) => y.from.localeCompare(x.from));
    if (!A.store.set(KEY, all)) { msg.textContent = t('Speichern nicht möglich (privater Modus?).'); return; }
    render(all.indexOf(m));
    msg.textContent = t('Erinnerung gespeichert.');
  };
  pick.onchange = () => {
    unsure();
    const m = list()[+pick.value];
    if (!m) return;
    city.value = m.city; area.value = m.area; from.value = m.from; to.value = m.to; stars.value = String(m.stars); kind.value = m.kind; note.value = m.note;
  };
  delBtn.onclick = () => {
    const all = list(), m = all[+pick.value];
    if (!m) return;
    // Ohne confirm(): erster Klick fragt nach, zweiter löscht (wie bei „Meine Reisen“)
    if (!delBtn.dataset.sure) { delBtn.dataset.sure = '1'; delBtn.textContent = t('„{name}“ wirklich löschen?', { name: title(m) }); return; }
    all.splice(+pick.value, 1);
    A.store.set(KEY, all); render();
    msg.textContent = t('Erinnerung gelöscht.');
  };

  // ---------- Bild ----------
  function wrap(g, text, width, lines) {
    const out = [''];
    for (const word of text.split(/\s+/)) {
      const next = out[out.length - 1] ? `${out[out.length - 1]} ${word}` : word;
      if (!out[out.length - 1] || g.measureText(next).width <= width) out[out.length - 1] = next; else out.push(word);
    }
    return out.length > lines ? [...out.slice(0, lines - 1), `${out[lines - 1]}…`] : out;
  }
  function cover(g, img, x, y, w, h) {
    const s = Math.max(w / img.width, h / img.height), sw = w / s, sh = h / s;
    g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
  }
  cardBtn.onclick = async () => {
    const m = list()[+pick.value];
    if (!m) return;
    const cv = document.createElement('canvas'), g = cv.getContext && cv.getContext('2d');
    if (!g) { msg.textContent = t('Bild nicht möglich in diesem Browser.'); return; }
    const files = [...(photos.files || [])].slice(0, MAX_PHOTOS), imgs = [];
    for (const f of files) { try { imgs.push(await createImageBitmap(f)); } catch {} } // unlesbare Datei (z. B. HEIC): auslassen
    cv.width = 1080; cv.height = imgs.length ? 1350 : 648;
    const css = getComputedStyle(document.documentElement), col = (k, f) => css.getPropertyValue('--' + k).trim() || f;
    const text = (s, y, font, color) => { g.font = `${font} system-ui,sans-serif`; g.fillStyle = color; g.fillText(s, 48, y, 984); };
    g.fillStyle = col('bg', '#fff'); g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = col('accent', '#0a7'); g.fillRect(0, 0, 1080, 14);
    text(title(m), 100, '700 56px', col('text', '#111'));
    text(range(m), 150, '500 32px', col('muted', '#666'));
    if (m.stars) text(starText(m.stars), 220, '500 48px', col('accent', '#0a7'));
    g.font = '30px system-ui,sans-serif';
    if (m.note) wrap(g, m.note, 984, 4).forEach((line, i) => text(line, 290 + i * 44, '30px', col('text', '#111')));
    imgs.forEach((img, i) => {
      const cols = imgs.length === 1 ? 1 : 2, rows = imgs.length > 2 ? 2 : 1;
      const lastAlone = imgs.length === 3 && i === 2, w = cols === 1 || lastAlone ? 984 : 484, h = rows === 1 ? 784 : 384;
      cover(g, img, 48 + (i % cols) * 500, 480 + Math.floor(i / cols) * 400, w, h);
    });
    text('StayMatch · staymatch.pro', cv.height - 28, '24px', col('muted', '#666'));
    cv.toBlob(b => {
      if (!b) { msg.textContent = t('Bild nicht möglich in diesem Browser.'); return; }
      const u = URL.createObjectURL(b);
      make('a', { href: u, download: `staymatch-${title(m).replace(/[^\p{L}\p{N}-]+/gu, '_')}.png` }).click();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
      msg.textContent = imgs.length < files.length ? t('Bild gespeichert. Nicht lesbare Fotos fehlen darin.') : t('Bild gespeichert.');
    }, 'image/png');
  };
  render();
})();
