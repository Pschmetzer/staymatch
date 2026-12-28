// StayMatch – Kurzvideo der Top-3-Viertel für den Gruppenchat (IDEEN 325). Gezeichnet auf ein Canvas und im Browser aufgenommen
// (MediaRecorder), 9:16, ohne Ton, ohne Server. Im Video stehen keine Namen und keine Reisedaten.
(function (root) {
  const W = 720, H = 1280, SCENE_MS = 2600;
  const TYPES = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  const mimeType = supports => TYPES.find(supports) || '';
  // Szenen in Countdown-Reihenfolge: Titel, Platz 3, 2, 1. card = SM.shareCardData; cards[0] ist Platz 1.
  const scenes = (city, cards) => [{ kind: 'intro', city, n: cards.length }, ...cards.map((c, i) => ({ kind: 'area', place: i + 1, ...c })).reverse()];
  const api = { mimeType, scenes, SCENE_MS };
  root.StayMatchReel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  const A = root.SMApp, SM = root.StayMatch, head = typeof document !== 'undefined' && document.getElementById('reshead');
  if (!A || !SM || !head || !root.MediaRecorder || !document.createElement('canvas').captureStream) return;
  const { t } = root.StayMatchI18n;
  const el = (tag, attrs = {}, text = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.textContent = text; return e; };
  const go = el('button', { type: 'button', class: 'link', id: 'reelGo' }, t('🎬 Kurzvideo der Top 3'));
  const msg = el('span', { class: 'hint', id: 'reelMsg', role: 'status' });
  head.append(go, msg);

  function draw(g, s, p, col) { // p: 0..1 innerhalb der Szene
    const ease = Math.min(1, p * 4), y0 = (1 - ease) * 60;
    g.fillStyle = col.bg; g.fillRect(0, 0, W, H);
    g.fillStyle = col.accent; g.fillRect(0, 0, W, 16);
    g.globalAlpha = ease; g.textAlign = 'left';
    const text = (str, y, size, color, weight = 500) => { g.font = `${weight} ${size}px system-ui,sans-serif`; g.fillStyle = color; g.fillText(str, 56, y + y0, W - 112); };
    if (s.kind === 'intro') {
      text('StayMatch', 420, 44, col.accent, 700);
      text(s.city, 560, 92, col.text, 800);
      text(t('Unsere Top {n} Viertel', { n: s.n }), 660, 46, col.muted);
    } else {
      text(t('Platz {n}', { n: s.place }), 260, 56, col.accent, 800);
      text(s.title.replace(/^\d+\.\s*/, ''), 370, 72, col.text, 800);
      text(s.sub, 440, 36, col.muted);
      s.bars.forEach(([label, pct], j) => {
        const y = 540 + j * 100;
        text(label, y, 34, col.text);
        g.fillStyle = col.line; g.fillRect(56, y + 18 + y0, W - 112, 24);
        g.fillStyle = col.accent; g.fillRect(56, y + 18 + y0, (W - 112) * pct / 100 * Math.min(1, p * 2), 24);
      });
      text(s.line, 1100, 32, col.muted);
    }
    g.globalAlpha = 1;
    g.font = '28px system-ui,sans-serif'; g.fillStyle = col.muted; g.fillText('staymatch.pro', 56, H - 60);
  }
  function record(list, type, col) {
    return new Promise((resolve, reject) => {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d');
      if (!g) { reject(new Error('kein Canvas')); return; }
      const stream = cv.captureStream(30), rec = new root.MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 3e6 }), parts = [];
      let timer = null;
      const end = () => { clearInterval(timer); stream.getTracks().forEach(x => x.stop()); };
      rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
      rec.onstop = () => { end(); resolve(new root.Blob(parts, { type: type.split(';')[0] })); };
      rec.onerror = e => { end(); reject(e.error || new Error('Aufnahme')); };
      const t0 = root.performance.now();
      const frame = () => {
        const ms = root.performance.now() - t0, i = Math.floor(ms / SCENE_MS);
        if (i >= list.length) { if (rec.state === 'recording') rec.stop(); return; }
        draw(g, list[i], (ms - i * SCENE_MS) / SCENE_MS, col);
      };
      frame();
      rec.start();
      timer = setInterval(frame, 33); // nicht requestAnimationFrame: das steht in einem verdeckten Tab still
    });
  }
  go.onclick = async () => {
    const v = A.view(), d = A.data(); if (!v || !d || !v.byTotal.length) return;
    const type = mimeType(x => root.MediaRecorder.isTypeSupported(x));
    if (!type) { msg.textContent = t('Dein Browser kann kein Video aufnehmen.'); return; }
    const css = getComputedStyle(document.documentElement), col = Object.fromEntries([['bg', '#fff'], ['accent', '#0a7'], ['text', '#111'], ['muted', '#666'], ['line', '#ddd']].map(([k, f]) => [k, css.getPropertyValue('--' + k).trim() || f]));
    const top = v.ranked.slice(0, 3).map((a, i) => SM.shareCardData(a, i, d.geo.name, v.ppl));
    const list = scenes(d.geo.name, top);
    go.disabled = true;
    msg.textContent = t('Video wird aufgenommen, etwa {s} Sekunden. Bitte den Tab offen lassen.', { s: Math.ceil(list.length * SCENE_MS / 1000) });
    try {
      const blob = await record(list, type, col);
      const name = `staymatch-top3.${type.startsWith('video/mp4') ? 'mp4' : 'webm'}`;
      // Fertiges Video mit eigenem Knopf: Teilen braucht einen frischen Klick, der erste ist nach der Aufnahme verfallen
      msg.textContent = '';
      const url = root.URL.createObjectURL(blob), dl = el('a', { href: url, download: name }, t('Video speichern'));
      msg.append(dl);
      const file = new root.File([blob], name, { type: blob.type });
      if (root.navigator.canShare && root.navigator.canShare({ files: [file] })) {
        const share = el('button', { type: 'button', class: 'link' }, t('Video teilen'));
        share.onclick = () => root.navigator.share({ files: [file], title: d.geo.name }).catch(() => {});
        msg.append(' ', share);
      }
    } catch (e) { console.debug(e); msg.textContent = t('Die Aufnahme hat nicht geklappt.'); }
    finally { go.disabled = false; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
