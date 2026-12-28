// StayMatch Viertel-Finder: weitere Gruppen-Funktionen. Reine Funktionen (StayMatchPlus, in Node testbar) und die Oberfläche in der App.
// Zugriff auf den App-Zustand nur über window.SMApp. Kein Netz, nichts wird gesendet.
(function (root) {
  if (!root.StayMatch && typeof require === 'function') require('./scoring.js');
  const { t } = root.StayMatchI18n || require('./i18n.js');
  const B = root.StayMatchBallot || require('./ballot.js');
  const SM = root.StayMatch;

  // ---- Persönlichkeits-Quiz: fünf Fragen statt Typ wählen. Jede Antwort gibt Punkte für Typen aus core.js. ----
  const QUIZ = [
    { q: t('Freitag, 23 Uhr, du bist …'), a: [[t('im Club'), { party: 2 }], [t('noch beim langen Abendessen'), { foodie: 2 }], [t('in einer ruhigen Bar'), { chill: 1, party: 1 }], [t('im Bett, morgen geht es früh raus'), { chill: 2 }]] },
    { q: t('Samstagvormittag am liebsten …'), a: [[t('ins Museum'), { culture: 2 }], [t('Altstadt und Sehenswürdigkeiten'), { sights: 2 }], [t('eine Runde Sport'), { sport: 2 }], [t('lange frühstücken'), { chill: 1, foodie: 1 }]] },
    { q: t('Was bringst du mit nach Hause?'), a: [[t('viele Fotos'), { sights: 1, culture: 1 }], [t('etwas Leckeres vom Markt'), { foodie: 2 }], [t('etwas Neues zum Anziehen'), { shopping: 2 }], [t('Geschichten von der letzten Nacht'), { party: 2 }]] },
    { q: t('Mittagspause am liebsten …'), a: [[t('im Park oder am Wasser'), { nature: 2 }], [t('Streetfood auf die Hand'), { foodie: 2 }], [t('im Straßencafé Leute beobachten'), { chill: 1, culture: 1 }], [t('beim Bummeln durch Läden'), { shopping: 2 }]] },
    { q: t('Was würde dich am meisten stören?'), a: [[t('abends ist nichts los'), { party: 2 }], [t('Lärm in der Nacht'), { chill: 2 }], [t('es gibt nichts zu sehen'), { sights: 2 }], [t('weit und breit kein Grün'), { nature: 2 }]] },
  ];
  // answers: je Frage der Index der Antwort. Ergebnis { type, type2? } oder null, solange nicht alles beantwortet ist.
  function quizResult(answers) {
    if (!Array.isArray(answers) || QUIZ.some((x, i) => !x.a[answers[i]])) return null;
    const pts = new Map();
    QUIZ.forEach((x, i) => { for (const [k, n] of Object.entries(x.a[answers[i]][1])) pts.set(k, (pts.get(k) || 0) + n); });
    const [first, second] = [...pts].sort((a, b) => b[1] - a[1]); // Gleichstand: die frühere Antwort gewinnt
    return second && second[1] >= 2 && second[1] * 2 >= first[1] ? { type: first[0], type2: second[0] } : { type: first[0] };
  }

  // ---- Gruppen-Profil: Anteil der Typen. Jede Person zählt gleich viel, ein Mischtyp nach seinem Anteil, eigene Regler als „eigene Mischung“.
  const PROFILE_SLOTS = 6; // so viele unterscheidbare Farben; mehr Typen werden zu „andere“ zusammengefasst
  function groupProfile(people) {
    if (!people.length) return [];
    const sum = new Map(), add = (k, n) => sum.set(k, (sum.get(k) || 0) + n);
    for (const p of people) {
      if (SM.isQuiet(p)) add('quiet', 1);
      else if (p.custom) add('custom', 1);
      else if (p.type2) { const m = (p.mix || 50) / 100; add(p.type, 1 - m); add(p.type2, m); } // mix = Anteil des zweiten Typs
      else add(p.type, 1);
    }
    let parts = [...sum].map(([key, n]) => ({ key, share: n / people.length })).sort((a, b) => b.share - a.share);
    if (parts.length > PROFILE_SLOTS) parts = [...parts.slice(0, PROFILE_SLOTS - 1), { key: 'other', share: parts.slice(PROFILE_SLOTS - 1).reduce((x, e) => x + e.share, 0) }];
    // ganze Prozent, die zusammen 100 ergeben (größte Reste zuerst)
    const out = parts.map(e => ({ key: e.key, pct: Math.floor(e.share * 100 + 1e-9), rest: (e.share * 100) % 1 }));
    let left = 100 - out.reduce((x, e) => x + e.pct, 0);
    for (const e of [...out].sort((a, b) => b.rest - a.rest)) if (left-- > 0) e.pct++;
    return out.map(({ key, pct }) => ({ key, pct }));
  }

  // Wertung einer Aufteilung: je Person ihr Wert dort, wo sie ist; zusammengerechnet wie groupScore (Fairness × Unzufriedenste + Schnitt)
  function combine(scores, ppl, fairness) {
    const f = SM.cleanFairness(fairness), weight = ppl.reduce((n, p) => n + (p.times || 1), 0);
    return Math.round(f * SM.lowScore(scores) + (1 - f) * scores.reduce((a, s, i) => a + s * (ppl[i].times || 1), 0) / weight);
  }
  const best = areas => areas.reduce((b, a) => (!b || a.group.total > b.group.total ? a : b), null);

  // ---- Split-Stay: zwei Unterkünfte in zwei nahen Vierteln, wenn kein gemeinsames Viertel gut ist ----
  // „Nicht gut“: jemand liegt im besten Viertel unter 70 oder gibt 20 Punkte gegenüber dem eigenen besten Viertel her. In den Stadtdaten selten.
  const WEAK = 70, LOSS = 20, SPLIT_GAIN = 8, SPLIT_MIN_M = 300, SPLIT_MAX_M = 1500;
  function splitStay(areas, ppl, fairness = 0.6) {
    if (ppl.length < 2 || areas.length < 2) return null;
    const top = best(areas);
    const gives = top.group.scores.some((s, i) => Math.max(...areas.map(a => a.group.scores[i])) - s >= LOSS);
    if (Math.min(...top.group.scores) >= WEAK && !gives) return null; // das beste Viertel passt allen: nicht trennen
    const pool = new Set([...areas].sort((a, b) => b.group.total - a.group.total).slice(0, 15));
    ppl.forEach((_, i) => [...areas].sort((a, b) => b.group.scores[i] - a.group.scores[i]).slice(0, 5).forEach(a => pool.add(a)));
    const list = [...pool];
    let out = null;
    for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
      const a = list[x], b = list[y], m = SM.distM(a, b);
      if (m < SPLIT_MIN_M || m > SPLIT_MAX_M) continue;
      const inB = a.group.scores.map((s, i) => b.group.scores[i] > s);
      if (inB.every(Boolean) || !inB.some(Boolean)) continue;
      const total = combine(a.group.scores.map((s, i) => Math.max(s, b.group.scores[i])), ppl, fairness);
      if (total < top.group.total + SPLIT_GAIN || (out && total <= out.total)) continue;
      out = { a, b, total, from: top.group.total, m: Math.round(m), min: SM.walkMin(m), names: [false, true].map(side => ppl.filter((_, i) => inB[i] === side).map(p => p.name)) };
    }
    return out;
  }

  // ---- Hälfte-Hälfte: die ganze Gruppe zieht nach der Hälfte der Nächte um, etwa vom Party- ins ruhige Viertel ----
  const HALF_GAIN = 10;
  const addDays = (day, n) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  function halfAndHalf(areas, ppl, fairness, checkin, nights) {
    if (ppl.length < 2 || !areas.length || !(nights >= 2) || !/^\d{4}-\d{2}-\d{2}$/.test(checkin || '')) return null;
    const clash = SM.groupConflicts(ppl, 1)[0];
    if (!clash) return null; // niemand will das Gegenteil: ein Viertel reicht
    const wants = ppl.map(p => ((p.w || SM.weightsOf(p))[clash.key] || 0) >= 0.5);
    const camps = [true, false].map(side => ppl.filter((_, i) => wants[i] === side));
    if (camps.some(c => !c.length)) return null;
    const score = (a, camp) => SM.groupScore(a.norm, camp, fairness).total;
    const picks = camps.map(camp => areas.reduce((b, a) => (!b || score(a, camp) > score(b, camp) ? a : b), null));
    if (picks[0] === picks[1]) return null;
    const mid = best(areas), gain = camps.map((camp, i) => score(picks[i], camp) - score(mid, camp));
    if (Math.max(...gain) < HALF_GAIN) return null; // das gemeinsame Viertel ist für beide Seiten fast so gut: Umziehen lohnt nicht
    const first = Math.ceil(nights / 2), change = addDays(checkin, first);
    return [[checkin, change, first], [change, addDays(checkin, nights), nights - first]].map(([i, o, n], j) => ({ area: picks[j], checkin: i, checkout: o, nights: n, names: camps[j].map(p => p.name) }));
  }

  const api = { QUIZ, quizResult, groupProfile, splitStay, halfAndHalf };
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
    return `<input ${attr} type="number" min="0" max="${B.BUDGET}" value="${v}" aria-label="${pts}">`;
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

  const quiz = document.createElement('details');
  quiz.id = 'quiz';
  const Q = { sum: t('Nicht sicher? 5 Fragen statt Typ wählen'), who: t('Für wen?'), apply: t('Typ übernehmen') };
  quiz.innerHTML = `<summary>${Q.sum}</summary><div class="body"><label for="quizWho">${Q.who}</label> <select id="quizWho"></select>
    ${QUIZ.map((x, i) => `<fieldset><legend>${esc(x.q)}</legend>${x.a.map((a, j) => `<label class="cmp"><input type="radio" name="quiz${i}" value="${j}"> ${esc(a[0])}</label>`).join('')}</fieldset>`).join('')}
    <button type="button" class="link" id="quizGo">${Q.apply}</button><p class="hint" id="quizMsg" role="status" aria-live="polite"></p></div>`;
  $('addPerson').closest('.tools').after(quiz);
  const fillWho = () => {
    const who = $('quizWho'), keep = who.value;
    who.innerHTML = A.people().map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join('');
    if (keep && +keep < A.people().length) who.value = keep;
  };
  quiz.addEventListener('toggle', fillWho); quiz.addEventListener('focusin', e => { if (e.target.id !== 'quizWho') fillWho(); });
  fillWho();
  $('quizGo').onclick = () => {
    const picks = QUIZ.map((x, i) => { const c = quiz.querySelector(`input[name="quiz${i}"]:checked`); return c ? +c.value : -1; });
    const r = quizResult(picks), i = +$('quizWho').value;
    if (!r) { $('quizMsg').textContent = t('Bitte alle fünf Fragen beantworten.'); return; }
    const people = A.people().map(p => ({ ...p })), p = people[i] || people[0];
    delete p.custom; delete p.type2; delete p.mix; Object.assign(p, r);
    A.offerUndo(t('Typ aus dem Quiz übernommen.'));
    A.setPeople(people);
    const type = [r.type, r.type2].filter(Boolean).map(k => t(SM.PRESETS[k].label)).join(' + ');
    $('quizMsg').textContent = '✅ ' + t('{name} ist jetzt: {type}', { name: p.name, type });
    quiz.querySelectorAll('input:checked').forEach(c => { c.checked = false; });
  };

  const profile = box('groupProfile');
  const typeName = k => k === 'quiet' ? t('🤫 Ruhig') : k === 'custom' ? t('eigene Mischung') : k === 'other' ? t('andere') : t(SM.PRESETS[k].label);
  function renderProfile() {
    const v = A.view(), parts = v && A.people().length > 1 ? groupProfile(A.people()) : [];
    profile.hidden = !parts.length;
    if (!parts.length) { profile.textContent = ''; return; }
    const list = parts.map(e => `${e.pct} % ${typeName(e.key)}`).join(', ');
    const bars = parts.map((e, i) => `<span class="${e.key === 'other' ? 'gsx' : 'gs' + i}" data-w="${e.pct}" title="${esc(`${typeName(e.key)}: ${e.pct} %`)}"></span>`).join('');
    const keys = parts.map((e, i) => `<li><span class="swatch ${e.key === 'other' ? 'gsx' : 'gs' + i}" aria-hidden="true"></span>${esc(typeName(e.key))} <b>${e.pct} %</b></li>`).join('');
    const head = t('Gruppen-Profil'), say = t('Eure Gruppe ist {list}.', { list });
    profile.innerHTML = `<h2>${head}</h2><p>${esc(say)}</p><div class="profilebar" aria-hidden="true">${bars}</div><ul class="profilekey">${keys}</ul>`;
    // Breiten per CSSOM: style-Attribute verbieten CSP und Trusted Types
    for (const el of profile.querySelectorAll('.profilebar span')) el.style.flexGrow = el.dataset.w;
  }

  const link = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
  const split = box('splitStay');
  function renderSplit() {
    const v = A.view(), r = v && splitStay(v.okAreas, v.ppl, A.fair());
    split.hidden = !r;
    if (!r) { split.textContent = ''; return; }
    const head = t('Split-Stay: zwei Unterkünfte nah beieinander'), why = t('Kein Viertel passt euch allen gut. Zu Fuß {min} Min. ({m} m) auseinander: Wertung {total} statt {from}.', r);
    const rows = [r.a, r.b].map((area, i) => {
      const text = t('{names} in {area}', { names: r.names[i].join(', '), area: area.name }), go = t('Airbnb für {n}', { n: r.names[i].length });
      return `<li>${esc(text)} · ${link(A.airbnbUrl(area, { adults: r.names[i].length }), go)}</li>`;
    }).join('');
    const f = A.form(), kidsNote = t('Kinder stehen in keinem der beiden Links, bitte auf Airbnb ergänzen.'), kids = f.k + f.y ? `<p class="hint">${esc(kidsNote)}</p>` : '';
    const price = t('Das Budget ist nach Köpfen aufgeteilt. Zwei Unterkünfte können zusammen mehr kosten als eine.');
    split.innerHTML = `<h2>${head}</h2><p>${esc(why)}</p><ul>${rows}</ul>${kids}<p class="hint">${price}</p>`;
  }

  const half = box('halfStay');
  function renderHalf() {
    const v = A.view(), r = v && halfAndHalf(v.okAreas, v.ppl, A.fair(), A.form().checkin, A.nights());
    half.hidden = !r;
    if (!r) { half.textContent = ''; return; }
    const dmy = d => d.split('-').reverse().join((root.StayMatchI18n && root.StayMatchI18n.lang()) === 'en' ? '/' : '.');
    const head = t('Hälfte-Hälfte: einmal umziehen'), why = t('Statt eines Kompromisses bekommt jede Seite ihr Viertel für einen Teil der Reise.');
    const rows = r.map(x => {
      const o = { area: x.area.name, names: x.names.join(', '), from: dmy(x.checkin), to: dmy(x.checkout), n: x.nights };
      const text = x.nights === 1 ? t('1 Nacht in {area} ({from} bis {to}), nach dem Geschmack von {names}', o) : t('{n} Nächte in {area} ({from} bis {to}), nach dem Geschmack von {names}', o);
      const go = t('Airbnb für diesen Zeitraum');
      return `<li>${esc(text)} · ${link(A.airbnbUrl(x.area, { checkin: x.checkin, checkout: x.checkout }), go)}</li>`;
    }).join('');
    const note = t('Kurze Aufenthalte sind oft teurer, und manche Unterkünfte verlangen eine Mindestdauer.');
    half.innerHTML = `<h2>${head}</h2><p>${esc(why)}</p><ol>${rows}</ol><p class="hint">${note}</p>`;
  }

  const renderers = [renderProfile, renderSplit, renderHalf, renderVote];
  const renderAll = () => { for (const f of renderers) try { f(); } catch (e) { console.debug(e); } };
  addEventListener('staymatch:render', renderAll);
  renderAll();
})(typeof window !== 'undefined' ? window : globalThis);
