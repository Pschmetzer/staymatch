// StayMatch – Spiele auf der Suchseite (R7-651 „Rate den Preis“). Rechenteil ohne DOM, Oberfläche über SMC.overlay.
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

  // { list, nights, perNight, money, photo(l) → img | null, returnFocus }
  function openPriceGame({ list, nights, perNight, money, photo, returnFocus, rng }) {
    const SMC = root.StayMatchContent, h = SMC.h;
    const { body, close } = SMC.overlay(t('game.price.title'), returnFocus);
    const rounds = priceRounds(list, nights, perNight, rng), devs = [];
    if (!rounds.length) { body.replaceChildren(h('p', {}, t('game.price.empty', { n: MIN_ITEMS }))); return; }
    const show = i => {
      const { l, price } = rounds[i];
      const input = h('input', { type: 'number', min: '1', step: 'any', inputmode: 'decimal', required: '', 'aria-label': t('game.price.input', { cur: l.currency || '€' }) });
      const result = h('p', { role: 'status', 'aria-live': 'polite' });
      const submit = h('button', { type: 'submit' }, t('game.price.check'));
      const form = h('form', {}, input, ' ', l.currency || '€', ' ', submit);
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

  root.StayMatchGames = { shuffle, priceRounds, deviation, summary, openPriceGame };
})(typeof window !== 'undefined' ? window : globalThis);
