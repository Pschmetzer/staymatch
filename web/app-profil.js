// StayMatch – Abzeichen (IDEEN 320) und Reise-DNA (IDEEN 321). Alles wird aus dem gerechnet, was ohnehin in diesem Browser liegt: keine Konten, nichts wird gesendet.
(function (root) {
  const HISTORY = 'sm_history', MAX = 50;
  const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  // Verlauf der Suchen: eine Reise je Stadt und Anreisetag, die neueste gewinnt. Kaputte Einträge fallen weg.
  const cleanHistory = h => (Array.isArray(h) ? h : []).filter(e => e && typeof e.q === 'string' && typeof e.d === 'string' && e.w && typeof e.w === 'object').slice(-MAX);
  const record = (h, e) => [...cleanHistory(h).filter(x => x.q !== e.q || x.d !== e.d), e].slice(-MAX);
  // { cities, votes, reviews } aus den gespeicherten Ständen
  function counts({ history, fav, game, ballot, reviews, me }) {
    const cities = new Set(cleanHistory(history).map(e => e.q)).size;
    let votes = Object.values(obj(fav)).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0);
    if (me && game && Object.hasOwn(obj(game.t), me)) votes++;
    const b = obj(ballot);
    votes += Object.entries(b).filter(([k, v]) => k !== 'me' && Object.hasOwn(obj(v), b.me)).length;
    return { cities, votes, reviews: Array.isArray(reviews) ? reviews.length : 0 };
  }
  // [Schlüssel, Zähler, Schwelle]; Texte stehen in der Oberfläche
  const BADGES = [['city1', 'cities', 1], ['city3', 'cities', 3], ['city8', 'cities', 8], ['vote1', 'votes', 1], ['vote10', 'votes', 10], ['review1', 'reviews', 1], ['review5', 'reviews', 5]];
  const badges = c => BADGES.map(([id, k, min]) => ({ id, have: Math.min(c[k], min), min, won: c[k] >= min }));
  // Reise-DNA: Schnitt der Gewichte über alle Reisen. Erst ab 3 Reisen, vorher wäre es nur die letzte Laune.
  const MIN_TRIPS = 3;
  function dna(history) {
    const h = cleanHistory(history);
    if (h.length < MIN_TRIPS) return null;
    const keys = [...new Set(h.flatMap(e => Object.keys(e.w)))];
    const w = Object.fromEntries(keys.map(k => [k, Math.round(h.reduce((n, e) => n + (+e.w[k] || 0), 0) / h.length * 100) / 100]));
    const pos = keys.filter(k => w[k] > 0).sort((a, b) => w[b] - w[a]), sum = pos.reduce((n, k) => n + w[k], 0);
    return { trips: h.length, w, top: pos.slice(0, 4).map(k => ({ k, pct: Math.round(w[k] / sum * 100) })), dislikes: keys.filter(k => w[k] <= -0.25).sort((a, b) => w[a] - w[b]) };
  }
  const api = { cleanHistory, record, counts, badges, dna, MIN_TRIPS };
  root.StayMatchProfil = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  const A = root.SMApp, after = typeof document !== 'undefined' && document.getElementById('excluded');
  if (!A || !after) return;
  const { t } = root.StayMatchI18n;
  const $ = id => document.getElementById(id);
  const el = (tag, attrs = {}, text = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.textContent = text; return e; };
  const NAMES = {
    city1: [t('🧳 Erste Reise'), t('Suche Viertel in einer Stadt.')], city3: [t('🚆 Städtehüpfer'), t('Suche in 3 verschiedenen Städten.')], city8: [t('🌍 Weltenbummler'), t('Suche in 8 verschiedenen Städten.')],
    vote1: [t('🗳️ Mitbestimmt'), t('Markiere ein Viertel mit ♥ oder stimme ab.')], vote10: [t('📣 Stammwähler'), t('10 Stimmen oder Favoriten.')],
    review1: [t('⭐ Erste Bewertung'), t('Bewerte ein Viertel, in dem du warst.')], review5: [t('🏅 Viertelkenner'), t('Bewerte 5 Viertel.')],
  };
  const me = () => A.store.get('sm_me', '') || (A.people()[0] || {}).name || '';
  const box = el('details', { id: 'profil', class: 'xbox' }), sum = el('summary'), body = el('div', { class: 'body' });
  box.append(sum, body);
  after.parentElement.append(box);

  const dnaBox = el('details', { id: 'dna', class: 'xbox' }), dnaSum = el('summary', {}, t('🧬 Deine Reise-DNA')), dnaBody = el('div', { class: 'body' });
  dnaBox.append(dnaSum, dnaBody);
  after.parentElement.append(dnaBox);
  const label = k => t(root.StayMatch.CATEGORIES[k].label);
  function renderDna() {
    const history = cleanHistory(A.store.get(HISTORY, [])), d = dna(history);
    dnaBox.hidden = !history.length;
    dnaBody.textContent = '';
    if (!d) { dnaBody.append(el('p', { class: 'hint' }, t('Noch {n} Reisen, dann steht dein Profil.', { n: MIN_TRIPS - history.length }))); return; }
    const ul = el('ul');
    for (const x of d.top) ul.append(el('li', {}, t('{label}: {pct} %', { label: label(x.k), pct: x.pct })));
    dnaBody.append(el('p', {}, t('Aus {n} Reisen:', { n: d.trips })), ul);
    if (d.dislikes.length) dnaBody.append(el('p', {}, t('Stört dich: {list}', { list: d.dislikes.map(label).join(', ') })));
    const use = el('button', { type: 'button', class: 'link', id: 'dnaUse' }, t('Als meine Wünsche übernehmen'));
    use.onclick = () => {
      const people = A.people(), i = Math.max(0, people.findIndex(p => p.name === me()));
      A.offerUndo(t('Reise-DNA übernommen.'));
      A.setPeople(people.map((p, j) => j === i ? { ...p, custom: root.StayMatch.cleanWeights(d.w) } : p));
    };
    const reset = el('button', { type: 'button', class: 'link', id: 'dnaReset' }, t('Verlauf löschen'));
    reset.onclick = () => { A.store.set(HISTORY, []); render(); renderDna(); };
    dnaBody.append(use, reset, el('p', { class: 'hint' }, t('Der Verlauf (Stadt, Anreisetag, Gewichte) bleibt in diesem Browser.')));
  }
  function render() {
    const c = counts({ history: A.store.get(HISTORY, []), fav: A.store.get('sm_fav', {}), game: A.store.get('sm_game', null), ballot: A.store.get('sm_abstimmung', {}), reviews: A.store.get('sm_reviews', []), me: me() });
    const list = badges(c);
    box.hidden = !list.some(b => b.won);
    sum.textContent = t('Deine Abzeichen ({n} von {m})', { n: list.filter(b => b.won).length, m: list.length });
    const ul = el('ul');
    for (const b of list) {
      const [name, how] = NAMES[b.id];
      ul.append(el('li', { class: b.won ? 'won' : 'muted' }, b.won ? name : `🔒 ${name}: ${how} (${b.have}/${b.min})`));
    }
    body.textContent = '';
    body.append(ul, el('p', { class: 'hint' }, t('Nur in diesem Browser gezählt.')));
    renderDna();
  }
  function remember() {
    const d = A.data(), v = A.view();
    if (!d || !v) return;
    const p = v.ppl.find(x => x.name === me()) || v.ppl[0];
    A.store.set(HISTORY, record(A.store.get(HISTORY, []), { q: d.q, city: v.geo.name, d: $('checkin').value, w: p.w }));
  }
  root.addEventListener('staymatch:render', () => { remember(); render(); });
  root.addEventListener('staymatch:tip', render);
  $('results').addEventListener('click', () => setTimeout(render, 0)); // ♥ zählt sofort
  render();
})(typeof window !== 'undefined' ? window : globalThis);
