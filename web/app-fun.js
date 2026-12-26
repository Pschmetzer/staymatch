// StayMatch Viertel-Finder: Spielereien für die Gruppe (I-304 Glücksrad). Eigenes Modul, weil app.js an der Größengrenze liegt.
// Zugriff auf den App-Zustand nur über window.SMApp. Kein Netz, alles bleibt im Browser.
(function (root) {
  const COLORS = ['#f4b942', '#5bb5a2', '#e8788a'];
  // Zufälliges Feld (alle gleich wahrscheinlich) und der Drehwinkel, bei dem es oben unter dem Zeiger steht; dreht immer vorwärts
  function spin(n, from = 0, rnd = Math.random) {
    const i = Math.min(n - 1, Math.floor(rnd() * n));
    return { i, deg: (Math.ceil(from / 360) + 6) * 360 - (i + 0.5) * 360 / n };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { spin };

  const doc = root.document, SM = root.StayMatch, A = root.SMApp;
  if (!doc || !SM || !A || !doc.getElementById('results')) return;
  const { t } = root.StayMatchI18n;
  const $ = id => doc.getElementById(id), esc = SM.escapeHtml;

  const box = doc.createElement('div'); box.id = 'fun'; box.className = 'xbox'; box.hidden = true;
  box.innerHTML = `<details id="wheelBox"><summary>🎡 ${t('Ihr könnt euch nicht einigen? Glücksrad')}</summary>
    <div class="wheel-wrap" aria-hidden="true"><span class="wheel-pin">▼</span><div class="wheel" id="wheel"></div></div>
    <ol id="wheelList" class="wheel-list"></ol>
    <button type="button" class="btn" id="wheelSpin">${t('Rad drehen')}</button>
    <p id="wheelMsg" role="status" aria-live="polite"></p></details>`;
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

  function render() {
    const v = A.view();
    box.hidden = !v?.ranked?.length;
    if (!box.hidden) fill(v);
  }
  root.addEventListener('staymatch:render', render);
  render();
})(typeof window !== 'undefined' ? window : globalThis);
