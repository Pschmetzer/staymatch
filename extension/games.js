// StayMatch – Spiele auf der Suchseite (R7-651 „Rate den Preis“, R7-653 „Paarweises Duell“). Rechenteil ohne DOM, Oberfläche über SMC.overlay.
// Alles lokal; nichts wird gesendet.
(root => {
  const I18n = root.StayMatchI18n || (typeof require === 'function' ? require('./i18n.js') : null);
  const t = (k, v) => I18n.t(k, v);
  const ROUNDS = 10, MIN_ITEMS = 3;

  function shuffle(list, rng = Math.random) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // Runden: nur Unterkünfte mit verlässlichem Nachtpreis, höchstens zehn
  function priceRounds(list, nights, perNight, rng) {
    const usable = list.filter(l => !l.priceImplausible && l.priceWord !== false)
      .map(l => ({ l, price: Math.round(perNight(l, nights) ?? 0) })).filter(x => x.price > 0);
    return usable.length < MIN_ITEMS ? [] : shuffle(usable, rng).slice(0, ROUNDS);
  }
  const deviation = (guess, actual) => Math.round((guess - actual) / actual * 100);
  // Mittlerer Abstand und Richtung (im Schnitt zu hoch oder zu niedrig getippt)
  function summary(devs) {
    const n = devs.length;
    return n ? { n, off: Math.round(devs.reduce((s, d) => s + Math.abs(d), 0) / n), bias: Math.round(devs.reduce((s, d) => s + d, 0) / n) } : null;
  }

  // Eckdaten ohne Preis
  function facts(l, h) {
    const bits = [l.kind, l.locality,
      l.bedrooms != null && t('game.bedrooms', { n: l.bedrooms }), l.beds != null && t('game.beds', { n: l.beds }),
      l.rating != null && `★ ${I18n.dec(String(l.rating))}${l.reviewCount ? ` (${l.reviewCount})` : ''}`].filter(Boolean);
    return [h('b', {}, l.title || l.kind || t('search.place')), h('div', { class: 'muted' }, bits.join(' · '))];
  }

  // ---------- R7-653: Duell. Aus den Entscheidungen werden die Gewichte für Preis, Sterne und Lage geschätzt ----------
  const KEYS = ['price', 'rating', 'area'];
  const EPS = 0.05; // kleinere Unterschiede eines Teils sagen nichts aus
  const diff = (a, b) => KEYS.map(k => (a[k] != null && b[k] != null ? a[k] - b[k] : 0));

  // Zehn Paare, bevorzugt mit Zielkonflikt (jeder ist irgendwo besser); jede Unterkunft höchstens dreimal
  function duelPairs(list, rng = Math.random) {
    const usable = shuffle(list.filter(l => !l.rank.disliked && l.rank.parts.price != null && l.rank.parts.rating != null).slice(0, 30), rng);
    const all = [];
    for (let i = 0; i < usable.length; i++) for (let j = i + 1; j < usable.length; j++) {
      const d = diff(usable[i].rank.parts, usable[j].rank.parts);
      if (d.some(x => Math.abs(x) > EPS)) all.push({ pair: [usable[i], usable[j]], conflict: Math.max(...d) > EPS && Math.min(...d) < -EPS });
    }
    const uses = new Map(), out = [];
    for (const { pair } of shuffle(all, rng).sort((a, b) => b.conflict - a.conflict)) {
      if (out.length >= ROUNDS) break;
      if (pair.some(l => (uses.get(l.id) || 0) >= 3)) continue;
      for (const l of pair) uses.set(l.id, (uses.get(l.id) || 0) + 1);
      out.push(shuffle(pair, rng));
    }
    return out.length >= MIN_ITEMS ? out : [];
  }

  // picks: [{ win: parts, lose: parts }] → Regler-Faktoren 0,5 bis 2 (wie im Panel) oder null, wenn zu wenig Aussagekraft.
  // Kleine logistische Regression: Welche Gewichte erklären die Wahl am besten?
  function estimateWeights(picks, base) {
    const data = picks.map(p => diff(p.win, p.lose));
    const used = KEYS.map((_, i) => data.filter(d => Math.abs(d[i]) > EPS).length >= 2);
    const w = [0, 0, 0];
    for (let step = 0; step < 500; step++) {
      const grad = w.map(x => -0.1 * x);
      for (const d of data) {
        const miss = 1 / (1 + Math.exp(d.reduce((s, x, i) => s + x * w[i], 0)));
        d.forEach((x, i) => { grad[i] += miss * x; });
      }
      grad.forEach((g, i) => { if (used[i]) w[i] += 0.5 * g; });
    }
    const pos = w.map(x => Math.max(0, x)), sum = pos.reduce((a, b) => a + b, 0);
    if (used.filter(Boolean).length < 2 || !sum) return null;
    const baseSum = KEYS.reduce((s, k, i) => s + (used[i] ? base[k] : 0), 0);
    return Object.fromEntries(KEYS.map((k, i) => [k, used[i] ? Math.round(Math.max(0.5, Math.min(2, (pos[i] / sum) / (base[k] / baseSum))) * 4) / 4 : null])
      .filter(([, f]) => f != null));
  }

  // { list, nights, perNight, money, photo, returnFocus, base, apply(factors) }
  function openDuel({ list, nights, perNight, money, photo, returnFocus, base, apply, rng }) {
    const SMC = root.StayMatchContent, h = SMC.h;
    const { body, close } = SMC.overlay(t('game.duel.title'), returnFocus);
    const pairs = duelPairs(list, rng), picks = [];
    if (!pairs.length) { body.replaceChildren(h('p', {}, t('game.duel.empty'))); return; }
    const card = (l, choose) => {
      const night = perNight(l, nights);
      return h('div', { class: 'game-item' }, photo?.(l), facts(l, h),
        night != null ? h('div', {}, t('game.duel.night', { p: money(night, l.currency) })) : null,
        l.rank.area ? h('div', { class: 'muted' }, t('game.duel.area', { name: l.rank.area.name, s: Math.round(l.rank.area.total) })) : null,
        h('button', { 'data-pick': l.id, 'aria-label': t('game.duel.pick.aria', { title: l.title || l.kind || t('search.place') }), onclick: choose }, t('game.duel.pick')));
    };
    const show = i => {
      if (i >= pairs.length) return end();
      const [a, b] = pairs[i];
      const pick = (win, lose) => () => { picks.push({ win: win.rank.parts, lose: lose.rank.parts }); show(i + 1); };
      body.replaceChildren(h('div', { class: 'muted', role: 'status' }, t('game.round', { i: i + 1, n: pairs.length })),
        h('div', { class: 'game-cards' }, card(a, pick(a, b)), card(b, pick(b, a))),
        h('button', { 'data-skip': '1', onclick: () => show(i + 1) }, t('game.duel.skip')));
      body.querySelector('[data-pick]').focus();
    };
    const end = () => {
      const factors = estimateWeights(picks, base);
      if (!factors) {
        const done = h('button', { onclick: close }, t('game.done'));
        body.replaceChildren(h('p', { role: 'status' }, t('game.duel.unclear')), done);
        return done.focus();
      }
      const use = h('button', { 'data-apply': '1', onclick: () => { close(); apply(factors); } }, t('game.duel.apply'));
      body.replaceChildren(h('p', { role: 'status' }, t('game.duel.result')),
        h('ul', {}, KEYS.map(k => h('li', {}, `${t(`search.part.${k}`)}: ${factors[k] != null ? `× ${I18n.dec(String(factors[k]))}` : t('game.duel.noData')}`))),
        h('p', { class: 'muted' }, t('game.duel.hint')), use, ' ', h('button', { onclick: close }, t('game.duel.discard')));
      use.focus();
    };
    show(0);
  }

  // { list, nights, perNight, money, photo(l) → img | null, returnFocus }
  function openPriceGame({ list, nights, perNight, money, photo, returnFocus, rng }) {
    const SMC = root.StayMatchContent, h = SMC.h;
    const { body, close } = SMC.overlay(t('game.price.title'), returnFocus);
    const rounds = priceRounds(list, nights, perNight, rng), devs = [];
    if (!rounds.length) { body.replaceChildren(h('p', {}, t('game.price.empty', { n: MIN_ITEMS }))); return; }
    const show = i => {
      const { l, price } = rounds[i];
      const input = h('input', { type: 'number', min: '1', step: 'any', inputmode: 'decimal', required: '', 'aria-label': l.currency ? t('game.price.input', { cur: l.currency }) : t('game.price.inputPlain') });
      const result = h('p', { role: 'status', 'aria-live': 'polite' });
      const submit = h('button', { type: 'submit' }, t('game.price.check'));
      const form = h('form', {}, input, l.currency ? ` ${l.currency} ` : ' ', submit);
      form.onsubmit = e => {
        e.preventDefault();
        const guess = Number(input.value);
        if (!(guess > 0) || input.disabled) return;
        const d = deviation(guess, price);
        devs.push(d);
        input.disabled = submit.disabled = true;
        result.textContent = t(d === 0 ? 'game.price.exact' : d > 0 ? 'game.price.high' : 'game.price.low', { p: money(price, l.currency), d: Math.abs(d) });
        const last = i + 1 === rounds.length;
        const next = h('button', { 'data-next': '1', onclick: () => (last ? end() : show(i + 1)) }, t(last ? 'game.price.end' : 'game.next'));
        form.after(result, next);
        next.focus();
      };
      body.replaceChildren(h('div', { class: 'muted' }, t('game.round', { i: i + 1, n: rounds.length })),
        h('div', { class: 'game-cards' }, h('div', { class: 'game-item' }, photo?.(l), facts(l, h))), form);
      input.focus();
    };
    const end = () => {
      const s = summary(devs);
      const done = h('button', { onclick: close }, t('game.done'));
      body.replaceChildren(h('p', { role: 'status' }, t('game.price.summary', { off: s.off, n: s.n })),
        h('p', { class: 'muted' }, t(s.bias > 5 ? 'game.price.biasHigh' : s.bias < -5 ? 'game.price.biasLow' : 'game.price.biasNone')), done);
      done.focus();
    };
    show(0);
  }

  root.StayMatchGames = { shuffle, priceRounds, deviation, summary, openPriceGame, duelPairs, estimateWeights, openDuel };
})(typeof window !== 'undefined' ? window : globalThis);
