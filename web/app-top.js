// Aktionen rund um die besten Viertel (IDEEN 674–682). Eigenes Modul, weil app.js an der Größengrenze liegt; Zugriff nur über window.SMApp.
(function () {
  const SM = window.StayMatch, A = window.SMApp;
  if (!SM || !A || !document.getElementById('results')) return;
  const { t } = window.StayMatchI18n;
  const $ = id => document.getElementById(id), esc = SM.escapeHtml;
  const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.innerHTML = html; return e; };

  // ---------- IDEEN 674: ausgefilterte Viertel (zu wenige Orte) auf Wunsch ----------
  const THIN_MAX = 12;
  const thinLbl = esc(t('Auch Viertel mit wenig Daten zeigen'));
  const thinWrap = el('label', { id: 'thinWrap' }, '<input type="checkbox" id="showThin"> ' + thinLbl + ' (<span id="thinCount">0</span>)');
  thinWrap.hidden = true;
  $('reshead').append(thinWrap);
  const thinBox = el('div', { id: 'thinList' });
  thinBox.hidden = true;
  $('excluded').after(thinBox); // unter der Liste, wie die ausgeschlossenen
  const places = a => Object.values(a.counts).reduce((x, y) => x + y, 0);
  function thinAreas(v) {
    const maxC = (+$('maxcenter').value || 0) * 1000;
    const listed = new Set(SM.eligibleAreas(v.data.areas, v.ppl, maxC).withData);
    return v.data.areas.filter(a => !listed.has(a) && (!maxC || a.centerDist <= maxC) && !(a.vetoes || []).length)
      .sort((a, b) => places(b) - places(a));
  }
  function renderThin() {
    const v = A.view(), list = v ? thinAreas(v) : [];
    thinWrap.hidden = !list.length;
    $('thinCount').textContent = String(list.length);
    thinBox.hidden = !list.length || !$('showThin').checked;
    if (thinBox.hidden) { thinBox.innerHTML = ''; return; }
    const abnb = t('Unterkünfte hier auf Airbnb ansehen →');
    const item = a => {
      const n = places(a), why = n < SM.minPlaces(A.view().data.areas) ? t('Wenig Daten: nur {n} Orte im Umkreis.', { n }) : t('Wenig Daten: kaum Orte, die ihr sucht.');
      const score = t('{n}/100', { n: a.group.total }), url = esc(A.airbnbFor(a));
      return '<li><b>' + esc(a.name) + '</b> · ' + score + '<br>' + why + '<br><a href="' + url + '" target="_blank" rel="noopener">' + abnb + '</a></li>';
    };
    const head = t('Viertel mit wenig Daten'), intro = t('Diese Viertel fehlen in der Liste oben. Die Wertung ist hier unsicher.');
    const more = t('Die {n} mit den meisten Orten von {all}.', { n: THIN_MAX, all: list.length });
    thinBox.innerHTML = '<h3>' + head + '</h3><p class="muted">' + intro + '</p><ul class="excl">' + list.slice(0, THIN_MAX).map(item).join('') + '</ul>'
      + (list.length > THIN_MAX ? '<p class="muted">' + more + '</p>' : '');
  }
  $('showThin').addEventListener('change', renderThin);
  addEventListener('staymatch:render', renderThin);
  addEventListener('staymatch:links', renderThin);

  // ---------- IDEEN 680: auf dem Handy das Teilen-Menü des Systems ----------
  // Nur mit grobem Zeiger: am Rechner ist die Zwischenablage der kürzere Weg
  const canShare = () => !!navigator.share && window.matchMedia('(pointer: coarse)').matches;
  // 'shared' | 'cancel' (Menü zugemacht) | '' (nicht möglich: der Aufrufer kopiert)
  async function send(data) {
    if (!canShare()) return '';
    try { await navigator.share(await data); return 'shared'; }
    catch (e) { return e && e.name === 'AbortError' ? 'cancel' : ''; }
  }
  window.SMShare = {
    async link(url, named, out) {
      const sent = await send(Promise.resolve(url).then(u => ({ url: u })));
      if (sent === 'shared') out.textContent = named ? t('✅ Geteilt. Der Link enthält die Namen der Mitreisenden.') : t('✅ Geteilt.');
      return sent;
    },
  };
  if (canShare()) $('share').textContent = t('🔗 Link teilen');

  // ---------- IDEEN 682: das im Link mitgeschickte Ergebnis sofort zeigen, die Suche läuft nebenher ----------
  let preview = null; // Zustand aus dem Link, solange seine Liste steht
  const sharedBox = el('div', { id: 'sharedTop', class: 'card' });
  sharedBox.hidden = true;
  $('loader').before(sharedBox);
  const dropPreview = () => { preview = null; sharedBox.hidden = true; sharedBox.innerHTML = ''; };
  const otherCity = c => A.cityId(c) !== A.cityId(preview.form.c);
  function showPreview() {
    const s = window.SMShared;
    window.SMShared = null;
    if (!s) return;
    dropPreview();
    if (!s.results.length) return;
    preview = s;
    const extra = { city: s.form.c, cc: SM.cityCountry(s.form.c), radius: +s.form.r || 800, adults: s.people.length };
    const head = t('Ergebnis aus dem Link: {city}', { city: s.form.c }), intro = t('Stand beim Teilen. Die neue Suche ersetzt diese Liste.'), abnb = t('Unterkünfte hier auf Airbnb ansehen →');
    const item = a => {
      const score = t('{n}/100', { n: a.total }), url = esc(A.airbnbFor(a, extra));
      const each = s.people.length > 1 ? '<br><span class="muted">' + a.scores.map((v, i) => esc(s.people[i].name) + ' ' + v).join(' · ') + '</span>' : '';
      return '<li><b>' + esc(a.name) + '</b> · ' + score + each + '<br><a href="' + url + '" target="_blank" rel="noopener">' + abnb + '</a></li>';
    };
    sharedBox.innerHTML = '<h2>' + esc(head) + '</h2><p class="muted">' + intro + '</p><ol>' + s.results.map(item).join('') + '</ol>';
    sharedBox.hidden = false;
    // Am Handy steht das Formular davor: ohne Sprung sähe man die Liste nicht
    if (window.matchMedia('(max-width:900px)').matches) sharedBox.scrollIntoView({ block: 'start' });
  }
  addEventListener('staymatch:shared', showPreview);
  addEventListener('staymatch:render', () => { const d = A.data(); if (preview && d && A.view() && !otherCity(d.label)) dropPreview(); }); // frische Liste derselben Stadt
  addEventListener('staymatch:run', () => { if (preview && otherCity($('city').value)) dropPreview(); }); // andere Stadt gesucht
  showPreview(); // ungepackte Links sind schon gelesen, bevor dieses Skript läuft

  // ---------- IDEEN 681: QR-Code für den Teilen-Link ----------
  const qrBtn = el('button', { type: 'button', id: 'qrBtn', class: 'link' }, esc(t('📱 QR-Code zeigen')));
  $('share').after(qrBtn);
  const dlg = document.createElement('dialog');
  dlg.id = 'qrBox';
  dlg.setAttribute('aria-labelledby', 'qrHead');
  const qrHead = el('h2', { id: 'qrHead' }, esc(t('QR-Code zum Teilen'))), qrHint = el('p', { class: 'hint' });
  const canvas = el('canvas', { role: 'img' });
  canvas.setAttribute('aria-label', t('QR-Code mit dem Teilen-Link'));
  const close = el('button', { type: 'button', id: 'qrClose' }, esc(t('Schließen')));
  dlg.append(qrHead, canvas, qrHint, close);
  document.body.append(dlg);
  const hide = () => { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); qrBtn.focus(); };
  close.onclick = hide;
  // Schwarz auf Weiß mit Rand, unabhängig vom Theme: sonst lesen viele Kameras den Code nicht
  function draw(code) {
    const quiet = 4, n = code.size + 2 * quiet, px = Math.max(2, Math.floor(720 / n)), g = canvas.getContext('2d');
    if (!g) return false;
    canvas.width = canvas.height = n * px;
    g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = '#000';
    for (let y = 0; y < code.size; y++) for (let x = 0; x < code.size; x++) if (code.dark(x, y)) g.fillRect((x + quiet) * px, (y + quiet) * px, px, px);
    return true;
  }
  qrBtn.onclick = async () => {
    let { anon, initials, link } = A.shareUrl(), url = await link;
    if (url.length > 700) url = await A.shareUrl(true).link; // ohne Ergebnis: gröbere Punkte liest die Kamera leichter
    const code = window.StayMatchQR?.(url);
    canvas.hidden = !code || !draw(code);
    const named = !anon && !initials && A.people().length > 1;
    qrHint.textContent = canvas.hidden ? t('Für diese Suche geht kein QR-Code. Nimm den Link.')
      : named ? t('Mit der Handy-Kamera scannen. Der Code enthält die Namen der Mitreisenden.') : t('Mit der Handy-Kamera scannen.');
    if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
  };

  // ---------- Leiste für die besten drei ----------
  const bar = el('div', { id: 'topActions', class: 'choices', role: 'group' });
  bar.setAttribute('aria-label', t('Die besten drei'));
  bar.hidden = true;
  const msg = el('p', { id: 'topMsg', class: 'hint', role: 'status' });
  $('results').before(bar, msg);
  const top3 = () => { const v = A.view(); return v && $('results').children.length ? v.ranked.slice(0, 3) : []; };

  // IDEEN 675: ein Kartenausschnitt um alle drei (je Viertel der gewählte Umkreis)
  const mapLink = el('a', { id: 'topMap', class: 'btn', target: '_blank', rel: 'noopener' }, esc(t('Top 3 auf einer Airbnb-Karte')));
  bar.append(mapLink);
  function topBox(list, r) {
    const dLat = r / 111320, dLon = a => r / (111320 * Math.cos(a.lat * Math.PI / 180));
    return [Math.min(...list.map(a => a.lat - dLat)), Math.min(...list.map(a => a.lon - dLon(a))), Math.max(...list.map(a => a.lat + dLat)), Math.max(...list.map(a => a.lon + dLon(a)))];
  }
  // IDEEN 676: je Viertel ein Tab. Browser lassen ohne Erlaubnis oft nur den ersten durch: dann bleiben die übrigen als Links stehen
  const tabs = el('button', { type: 'button', id: 'topTabs' }, esc(t('Top 3 in Tabs öffnen')));
  bar.append(tabs);
  tabs.onclick = () => {
    const blocked = [];
    for (const a of top3()) {
      const url = A.airbnbFor(a), win = window.open('', '_blank');
      if (!win) { blocked.push({ a, url }); continue; }
      win.opener = null; // die Zielseite bekommt keinen Zugriff auf diese
      win.location.href = url;
    }
    msg.textContent = blocked.length ? t('Dein Browser hat Tabs blockiert. Erlaube Pop-ups oder öffne sie hier:') : '';
    for (const { a, url } of blocked) {
      const l = el('a', { href: url, target: '_blank', rel: 'noopener' });
      l.textContent = a.name;
      msg.append(' ', l);
    }
  };
  // IDEEN 679: fertiger Text für den Gruppenchat. „Ohne Namen“ und „nur Initialen“ gelten wie beim Teilen-Link
  const chat = el('button', { type: 'button', id: 'topText' }, esc(canShare() ? t('Text für den Gruppenchat teilen') : t('Text für den Gruppenchat kopieren')));
  bar.append(chat);
  const day = s => new Date(s).toLocaleDateString(window.StayMatchI18n.locale(), { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
  function chatText() {
    const v = A.view(), list = top3(), anon = !!$('shareAnon')?.checked, initials = !anon && !!$('shareInit')?.checked;
    const name = (p, i) => (anon ? '' : initials ? SM.initialsOf(p.name) : p.name) || t('Person {n}', { n: i + 1 });
    const from = $('checkin').value, to = $('checkout').value, dated = from && to && !$('flexOn').checked;
    const title = t('StayMatch: die besten Viertel in {city}', { city: v.geo.name }) + (dated ? ` (${day(from)}–${day(to)})` : '');
    const areas = list.map((a, i) => `${i + 1}. ${a.name}: ${t('{n}/100', { n: a.group.total })}\n${A.airbnbFor(a)}`);
    const people = v.ppl.length < 2 ? [] : ['', ...v.ppl.map((p, j) => `${name(p, j)}: ${list.map(a => `${a.name} ${a.group.scores[j]}`).join(' · ')}`)];
    return [title, '', ...areas, ...people, '', t('Daten: © OpenStreetMap-Mitwirkende')].join('\n');
  }
  // Teilen-Menü, sonst Zwischenablage; geht beides nicht, steht der Text markiert in einem Feld
  async function giveText(text) {
    $('topBox')?.remove();
    const sent = await send({ text });
    if (sent) { if (sent === 'shared') msg.textContent = t('✅ Geteilt.'); return; }
    try { await navigator.clipboard.writeText(text); msg.textContent = t('✅ Text kopiert. Füge ihn in den Gruppenchat ein.'); }
    catch {
      const box = el('textarea', { id: 'topBox', readonly: '', rows: '8', class: 'linkbox' });
      box.setAttribute('aria-label', t('Text für den Gruppenchat'));
      box.value = text;
      msg.after(box); box.select();
      msg.textContent = t('Kopieren nicht möglich. Kopiere den Text aus dem Feld.');
    }
  }
  chat.onclick = () => giveText(chatText());
  function renderBar() {
    const list = top3();
    bar.hidden = !list.length;
    mapLink.hidden = tabs.hidden = list.length < 2; // bei einem Viertel bleibt nur der Text
    msg.textContent = '';
    $('topBox')?.remove();
    if (bar.hidden) return;
    mapLink.href = A.airbnbFor(list[0], { name: '', box: topBox(list, A.view().r) });
  }
  addEventListener('staymatch:render', renderBar);
  addEventListener('staymatch:links', renderBar);

  // ---------- IDEEN 677: Karte im Vollbild ----------
  // Eigene Überlagerung statt Fullscreen-API: die kann das iPhone für solche Elemente nicht
  const section = $('mapSection'), fullBtn = el('button', { type: 'button', id: 'mapFull', class: 'link', 'aria-pressed': 'false' });
  const fullOn = esc(t('Vollbild')), fullOff = esc(t('Vollbild beenden'));
  let leaflet = null;
  fullBtn.innerHTML = fullOn;
  fullBtn.hidden = true;
  section.querySelector('.mapbar').append(fullBtn);
  addEventListener('staymatch:map', e => { leaflet = e.detail; fullBtn.hidden = false; });
  function setFull(on) {
    if (section.classList.contains('full') === on) return;
    section.classList.toggle('full', on);
    document.documentElement.classList.toggle('mapfull', on);
    fullBtn.innerHTML = on ? fullOff : fullOn;
    fullBtn.setAttribute('aria-pressed', String(on));
    if (!leaflet) return;
    const touch = !!(window.L && window.L.Browser.mobile); // im Vollbild scrollt nichts darunter: ein Finger darf die Karte schieben
    if (touch) leaflet.dragging?.[on ? 'enable' : 'disable']();
    leaflet.scrollWheelZoom?.[on ? 'enable' : 'disable']();
    setTimeout(() => leaflet.invalidateSize(), 0);
  }
  fullBtn.onclick = () => setFull(!section.classList.contains('full'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && section.classList.contains('full')) { setFull(false); fullBtn.focus(); } });
  // Sprung zu einer Ergebniskarte (Klick auf einen Pin, Tab-Taste): zurück zur Seite, sonst läge sie unsichtbar dahinter
  document.addEventListener('focusin', e => { if (!section.contains(e.target)) setFull(false); });
})();
