// StayMatch Viertel-Finder: weitere Gruppen-Funktionen. Reine Funktionen (StayMatchPlus, in Node testbar) und die Oberfläche in der App.
// Zugriff auf den App-Zustand nur über window.SMApp. Kein Netz, nichts wird gesendet.
(function (root) {
  if (!root.StayMatch && typeof require === 'function') require('./scoring.js');
  const { t } = root.StayMatchI18n || require('./i18n.js');
  const B = root.StayMatchBallot || require('./ballot.js');
  const SM = root.StayMatch;

  const api = {};
  root.StayMatchPlus = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  // ---------- Oberfläche (nur in der App) ----------
  if (typeof document === 'undefined' || !root.SMApp || !document.getElementById('whatif')) return;
  const A = root.SMApp, $ = id => document.getElementById(id), esc = SM.escapeHtml;
  const box = (id, tag = 'div') => { const el = document.createElement(tag); el.id = id; el.className = 'xbox'; el.hidden = true; $('whatif').before(el); return el; };

  // ---- Abstimmung über Viertel: Daumen, Rangliste oder 10 Punkte; die Stimmen reisen im Link (&w=…) mit ----
  const vote = box('areaVote', 'details');
  const allBallots = () => { const v = A.store.get('sm_ballot', null); return Object.assign(Object.create(null), v && typeof v === 'object' && !Array.isArray(v) ? v : null); };
  const ballotOf = q => {
    const b = allBallots()[q], m = b && B.METHODS.includes(b.m) ? b.m : 'thumbs';
    return { m, v: B.cleanVoters(m, b && b.v) };
  };
  const saveBallot = (q, b) => { const all = allBallots(); all[q] = b; A.store.set('sm_ballot', all); };
  const me = () => { const names = A.people().map(p => B.cleanName(p.name)), n = B.cleanName(A.store.get('sm_me', '')); return names.includes(n) ? n : names.length === 1 ? names[0] : ''; };
  const nameOf = key => key.split('@')[0];
  let pending = null; // Stimmen aus einem geöffneten Link, bis die Stadt geladen ist
  function takeLink() {
    const m = /[#&]w=([^&]*)/.exec(location.hash), o = m && B.decode(m[1]);
    if (o && B.METHODS.includes(o.m) && typeof o.c === 'string') pending = { m: o.m, c: o.c.slice(0, 80), v: B.cleanVoters(o.m, o.v) };
  }
  function usePending(q) {
    if (!pending || A.cityId(pending.c) !== q) return;
    const own = ballotOf(q), local = own.m === pending.m ? own.v : {}; // andere Methode: die alten Stimmen passen nicht mehr
    saveBallot(q, { m: pending.m, v: B.merge(local, pending.v, me()) });
    pending = null; vote.open = true;
  }
  const L = {
    sum: t('Live-Abstimmung: Daumen, Rangliste oder Punkte'), hint: t('Jede Person stimmt ab und schickt den neuen Abstimmlink weiter. Die Stimmen stehen im Link hinter dem „#“, es gibt keinen Server. „Live“ heißt: Jeder geöffnete Link rechnet das Ergebnis sofort neu.'),
    stays: t('Über Unterkünfte abstimmen (mit Kommentaren)'), whoFirst: t('Wähle zuerst, wer du bist.'), none: t('Noch keine Stimmen.'), iAm: t('Ich bin'), how: t('Art'), thumbs: t('Daumen'), rank: t('Rangliste (1. bis 3. Platz)'), points: t('10 Punkte verteilen'), copy: t('Abstimmlink mit allen Stimmen kopieren'), pick: t('Bitte wählen'),
  };
  function controls(m, mine, key) {
    const label = esc(nameOf(key)), v = mine[key] || 0, attr = `data-k="${esc(key)}"`;
    if (m === 'thumbs') return [[1, '👍', t('Daumen hoch für {name}', { name: label })], [-1, '👎', t('Daumen runter für {name}', { name: label })]]
      .map(([x, icon, aria]) => `<button type="button" ${attr} data-v="${v === x ? 0 : x}" aria-pressed="${v === x}" aria-label="${aria}">${icon}</button>`).join(' ');
    const place = t('Platz für {name}', { name: label }), pts = t('Punkte für {name}', { name: label });
    if (m === 'rank') return `<select ${attr} aria-label="${place}">${[0, 1, 2, 3].map(x => `<option value="${x}"${v === x ? ' selected' : ''}>${x ? x + '.' : '–'}</option>`).join('')}</select>`;
    return `<input ${attr} type="number" inputmode="numeric" min="0" max="${B.BUDGET}" value="${v}" aria-label="${pts}">`;
  }
  function renderVote() {
    const v = A.view(), d = A.data();
    vote.hidden = !v || !d || !v.ranked.length || A.people().length < 2;
    if (vote.hidden) { vote.textContent = ''; return; }
    usePending(d.q);
    const b = ballotOf(d.q), who = me(), mine = b.v[who] || {}, result = B.tally(b.m, b.v);
    const keys = [...new Set([...v.ranked.slice(0, 5).map(A.areaKey), ...result.slice(0, 8).map(e => e.key)])];
    const names = [...new Set(A.people().map(p => B.cleanName(p.name)).filter(Boolean))];
    const rows = keys.map(k => `<li><b>${esc(nameOf(k))}</b> <span class="votectl">${controls(b.m, mine, k)}</span></li>`).join('');
    const left = B.BUDGET - Object.values(mine).reduce((x, y) => x + y, 0);
    const scores = result.map(e => `<li><b>${esc(nameOf(e.key))}</b>: ${e.score} (${esc(e.names.join(', '))})</li>`).join('');
    vote.innerHTML = `<summary>${L.sum}</summary><p class="hint">${L.hint}</p><p><a href="/wahl">${L.stays}</a></p>
      <div class="xform"><label for="voteMe">${L.iAm}</label> <select id="voteMe">${who ? '' : `<option value="" selected>${L.pick}</option>`}${names.map(n => `<option${n === who ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <label for="voteMethod">${L.how}</label> <select id="voteMethod">${B.METHODS.map(m => `<option value="${m}"${m === b.m ? ' selected' : ''}>${L[m]}</option>`).join('')}</select></div>
      ${who ? `<ul class="votelist">${rows}</ul>${b.m === 'points' ? `<p class="hint">${t('Noch {n} Punkte übrig.', { n: left })}</p>` : ''}` : `<p class="muted">${L.whoFirst}</p>`}
      ${result.length ? `<p><b>${t('Stand')}</b></p><ol id="voteResult">${scores}</ol><button type="button" class="link" id="voteLink">${L.copy}</button><input id="voteUrl" readonly hidden aria-label="Link">` : `<p class="muted">${L.none}</p>`}
      <p class="hint" id="voteMsg" role="status" aria-live="polite"></p>`;
  }
  function setVote(key, value) {
    const d = A.data(), who = me(); if (!d || !who) return;
    const b = ballotOf(d.q), next = B.setValue(b.m, b.v[who], key, value);
    if (Object.keys(next).length) b.v[who] = next; else delete b.v[who];
    saveBallot(d.q, b);
    const tag = document.activeElement && document.activeElement.tagName;
    renderVote();
    const again = [...vote.querySelectorAll('[data-k]')].find(e => e.dataset.k === key && e.tagName === tag); if (again) again.focus({ preventScroll: true }); // Fokus bleibt beim Viertel
  }
  vote.addEventListener('change', e => {
    const d = A.data(); if (!d) return;
    if (e.target.id === 'voteMe') { if (e.target.value) A.store.set('sm_me', e.target.value); renderVote(); }
    else if (e.target.id === 'voteMethod') {
      const b = ballotOf(d.q);
      if (Object.keys(b.v).length && !confirm(t('Die Art wechseln? Die bisherigen Stimmen für diese Stadt werden gelöscht.'))) { renderVote(); return; }
      saveBallot(d.q, { m: e.target.value, v: {} }); renderVote();
    } else if (e.target.dataset.k) setVote(e.target.dataset.k, e.target.value);
  });
  vote.addEventListener('click', async e => {
    const btn = e.target.closest('button'); if (!btn) return;
    if (btn.dataset.k) { setVote(btn.dataset.k, btn.dataset.v); return; }
    if (btn.id !== 'voteLink') return;
    const d = A.data(), b = ballotOf(d.q);
    const url = location.origin + location.pathname + '#t=' + await A.shareHash() + '&w=' + B.encode({ m: b.m, c: d.geo.name, v: b.v });
    try { await navigator.clipboard.writeText(url); $('voteMsg').textContent = '✅ ' + t('Abstimmlink kopiert (mit den Namen der Mitreisenden). Schick ihn in den Gruppenchat.'); }
    catch { const o = $('voteUrl'); o.hidden = false; o.value = url; o.select(); $('voteMsg').textContent = t('Kopieren nicht möglich. Kopiere den Link aus dem Feld.'); }
  });
  addEventListener('storage', e => { if (e.key === 'sm_ballot') renderVote(); }); // zweiter Tab: sofort mitzählen
  takeLink(); addEventListener('hashchange', () => { takeLink(); renderVote(); });

  const renderers = [renderVote];
  const renderAll = () => { for (const f of renderers) try { f(); } catch (e) { console.debug(e); } };
  addEventListener('staymatch:render', renderAll);
  renderAll();
})(typeof window !== 'undefined' ? window : globalThis);
