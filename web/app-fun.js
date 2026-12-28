// StayMatch Viertel-Finder: Spielereien für die Gruppe (I-304 Glücksrad, I-305 Viertel-Bingo, IDEEN 686 Konfetti). Eigenes Modul, weil app.js an der Größengrenze liegt.
// Zugriff auf den App-Zustand nur über window.SMApp. Kein Netz, alles bleibt im Browser.
(function (root) {
  const t = (k, v) => root.StayMatchI18n.t(k, v);
  const COLORS = ['#f4b942', '#5bb5a2', '#e8788a'];
  // Zufälliges Feld (alle gleich wahrscheinlich) und der Drehwinkel, bei dem es oben unter dem Zeiger steht; dreht immer vorwärts
  function spin(n, from = 0, rnd = Math.random) {
    const i = Math.min(n - 1, Math.floor(rnd() * n));
    return { i, deg: (Math.ceil(from / 360) + 6) * 360 - (i + 0.5) * 360 / n };
  }
  // Bingo: [Kategorie, die es im Viertel geben muss (null = immer möglich), Aufgabe]. Mindestens 9 gehen immer.
  const TASKS = [
    ['food', () => t('Probiert ein Gericht, das ihr nicht kennt')], ['food', () => t('Esst dort, wo keine Karte mit Fotos aushängt')], ['party', () => t('Stoßt mit einem lokalen Getränk an')],
    ['chill', () => t('Sitzt 20 Minuten im Park oder Café, ohne aufs Handy zu schauen')], ['sights', () => t('Findet ein Detail an einem Gebäude, das allen anderen entgeht')],
    ['transit', () => t('Fahrt eine Station, ohne vorher auf die Karte zu schauen')], ['shop', () => t('Kauft ein Mitbringsel für unter 5 Euro')], ['arts', () => t('Fotografiert das schönste Plakat')],
    [null, () => t('Grüßt jemanden in der Landessprache')], [null, () => t('Findet eine bemalte Tür oder Wand')], [null, () => t('Gruppenfoto, auf dem niemand in die Kamera schaut')],
    [null, () => t('Lasst jemand anderen den nächsten Weg wählen')], [null, () => t('Entdeckt eine Katze oder einen Hund im Fenster')], [null, () => t('Probiert etwas aus einer Bäckerei')],
    [null, () => t('Findet das älteste Schild der Straße')], [null, () => t('Fragt Einheimische nach ihrem Lieblingsort')], [null, () => t('Geht eine Straße bis zum Ende, die keiner kennt')],
    [null, () => t('Zählt drei Balkone mit Pflanzen')],
  ];
  // Neun Aufgaben (Nummern in TASKS), fest je Viertel und Runde: beim Neuladen bleibt die Karte gleich
  function card(key, counts = {}, round = 0) {
    let h = 2166136261;
    for (const c of `${key}#${round}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    const pool = TASKS.map((x, i) => i).filter(i => !TASKS[i][0] || counts[TASKS[i][0]] > 0), out = [];
    while (out.length < 9) { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; out.push(...pool.splice((h >>> 8) % pool.length, 1)); }
    return out;
  }
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const bingos = done => LINES.filter(l => l.every(i => done.includes(i))).length;
  // Konfetti (IDEEN 686): mindestens zwei Personen, und im besten Viertel liegt jede über 70
  const allAbove = scores => scores.length > 1 && scores.every(n => n > 70);
  if (typeof module !== 'undefined' && module.exports) module.exports = { spin, card, bingos, allAbove, TASKS };

  const doc = root.document, SM = root.StayMatch, A = root.SMApp;
  if (!doc || !SM || !A || !doc.getElementById('results')) return;
  const $ = id => doc.getElementById(id), esc = SM.escapeHtml;

  const box = doc.createElement('div'); box.id = 'fun'; box.className = 'xbox'; box.hidden = true;
  box.innerHTML = `<details id="wheelBox"><summary>🎡 ${t('Ihr könnt euch nicht einigen? Glücksrad')}</summary>
    <div class="wheel-wrap" aria-hidden="true"><span class="wheel-pin">▼</span><div class="wheel" id="wheel"></div></div>
    <ol id="wheelList" class="wheel-list"></ol>
    <button type="button" class="btn" id="wheelSpin">${t('Rad drehen')}</button>
    <p id="wheelMsg" role="status" aria-live="polite"></p></details>
    <details id="bingoBox"><summary>🎯 ${t('Viertel-Bingo für die Reise')}</summary>
    <label>${t('Viertel')} <select id="bingoArea"></select></label>
    <div id="bingoGrid" class="bingo"></div>
    <p id="bingoMsg" role="status" aria-live="polite"></p>
    <button type="button" class="link" id="bingoNew">${t('Neue Karte')}</button></details>`;
  $('more').after(box);

  let names = [], deg = 0, timer;
  const still = () => !root.matchMedia || root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function fill(v) {
    const next = v.ppl.length > 1 ? v.ranked.slice(0, 3).map(a => a.name) : [];
    if (next.join('\n') === names.join('\n')) return;
    names = next; deg = 0; clearTimeout(timer);
    $('wheelBox').hidden = names.length < 2; $('wheelSpin').disabled = false; $('wheelMsg').textContent = '';
    if (names.length < 2) return;
    const w = $('wheel'), part = 360 / names.length;
    w.style.transition = 'none'; w.style.transform = '';
    w.style.background = `conic-gradient(${names.map((_, i) => `${COLORS[i]} ${i * part}deg ${(i + 1) * part}deg`).join(', ')})`;
    $('wheelList').innerHTML = names.map((n, i) => `<li><span class="dot" data-i="${i}" aria-hidden="true"></span>${esc(n)}</li>`).join('');
    for (const d of $('wheelList').querySelectorAll('.dot')) d.style.background = COLORS[+d.dataset.i];
  }
  $('wheelSpin').onclick = () => {
    const r = spin(names.length, deg), w = $('wheel'), now = still();
    deg = r.deg;
    w.style.transition = now ? 'none' : 'transform 3s cubic-bezier(.2,.8,.2,1)';
    w.style.transform = `rotate(${deg}deg)`;
    $('wheelMsg').textContent = ''; $('wheelSpin').disabled = true;
    const done = () => { $('wheelSpin').disabled = false; $('wheelMsg').textContent = t('Das Rad sagt: {name}', { name: names[r.i] }); };
    if (now) done(); else timer = setTimeout(done, 3100);
  };

  // Stand je Viertel: { r: Runde, d: [abgehakte Felder] }; nur die letzten 20 Viertel
  const read = () => { const s = A.store.get('sm_bingo', {}); return s && typeof s === 'object' ? s : {}; };
  const entry = key => { const e = read()[key]; return { r: Number.isInteger(e?.r) ? e.r : 0, d: Array.isArray(e?.d) ? e.d : [] }; };
  const put = (key, e) => A.store.set('sm_bingo', Object.fromEntries([...Object.entries(read()).filter(([k]) => k !== key), [key, e]].slice(-20)));
  const current = () => A.view()?.ranked.find(a => A.areaKey(a) === $('bingoArea').value);
  function drawBingo(focus) {
    const a = current(); if (!a) return;
    const key = A.areaKey(a), e = entry(key);
    $('bingoGrid').replaceChildren(...card(key, a.counts, e.r).map((task, i) => {
      const b = doc.createElement('button');
      b.type = 'button'; b.textContent = TASKS[task][1](); b.setAttribute('aria-pressed', String(e.d.includes(i)));
      b.onclick = () => { put(key, { r: e.r, d: e.d.includes(i) ? e.d.filter(x => x !== i) : [...e.d, i] }); drawBingo(i); };
      return b;
    }));
    const n = bingos(e.d);
    $('bingoMsg').textContent = n ? t('Bingo! Volle Reihen: {n}', { n }) : '';
    if (focus != null) $('bingoGrid').children[focus].focus();
  }
  function fillBingo(v) {
    const sel = $('bingoArea'), old = sel.value, list = v.ranked.slice(0, 5);
    sel.innerHTML = list.map(a => `<option value="${esc(A.areaKey(a))}">${esc(a.name)}</option>`).join('');
    if (list.some(a => A.areaKey(a) === old)) sel.value = old;
    drawBingo();
  }
  $('bingoArea').onchange = () => drawBingo();
  $('bingoNew').onclick = () => { const a = current(); if (!a) return; const key = A.areaKey(a); put(key, { r: entry(key).r + 1, d: [] }); drawBingo(); };

  // Einmal je Stadt und Viertel; nur Zierde (aria-hidden, keine Klicks), bei „weniger Bewegung“ gar nicht
  const cheered = new Set();
  function confetti() {
    const c = doc.createElement('canvas'), ctx = c.getContext && c.getContext('2d');
    if (!ctx) return;
    const W = c.width = root.innerWidth, H = c.height = root.innerHeight;
    c.id = 'confetti'; c.setAttribute('aria-hidden', 'true');
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '9999' });
    doc.body.append(c);
    const bits = Array.from({ length: 140 }, (_, i) => ({ x: Math.random() * W, y: -Math.random() * H * 0.6, vx: Math.random() * 2 - 1, vy: 2 + Math.random() * 3, a: Math.random() * 6.3, col: COLORS[i % COLORS.length] }));
    let start = null;
    const frame = now => {
      if (start === null) start = now;
      if (now - start > 3000) { c.remove(); return; }
      ctx.clearRect(0, 0, W, H);
      for (const b of bits) { b.x += b.vx; b.y += b.vy; b.a += 0.1; ctx.fillStyle = b.col; ctx.fillRect(b.x, b.y, 8, 4 + 4 * Math.abs(Math.sin(b.a))); }
      root.requestAnimationFrame(frame);
    };
    root.requestAnimationFrame(frame);
  }
  function cheer(v) {
    const best = v.ranked[0];
    if (still() || !allAbove(best.group.scores)) return;
    const key = `${v.geo?.name}|${A.areaKey(best)}`;
    if (cheered.has(key)) return;
    cheered.add(key); confetti();
  }

  function render() {
    const v = A.view();
    box.hidden = !v?.ranked?.length;
    if (!box.hidden) { fill(v); fillBingo(v); cheer(v); }
  }
  root.addEventListener('staymatch:render', render);
  render();
})(typeof window !== 'undefined' ? window : globalThis);
