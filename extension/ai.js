// StayMatch – Chromes eingebaute KI (LanguageModel, Summarizer). Alles läuft auf dem Gerät, nur auf Klick.
// Was gefragt wird, steht je Funktion in prompts/*.js. Alles aus dem Modell trägt das Zeichen MARK.
// Ein Modell wird nie ungefragt geladen: ist es noch nicht da, fragt die Fläche erst nach.
(function (root) {
  const I18n = root.StayMatchI18n || (typeof require === 'function' ? require('./i18n.js') : null);
  const t = (k, v) => I18n.t(k, v);
  const MARK = '🤖';
  const TIMEOUT_MS = 90000;

  const supported = api => typeof root[api]?.create === 'function' && typeof root[api]?.availability === 'function';
  async function availability(api, options) {
    if (!supported(api)) return 'unavailable';
    try { return await root[api].availability(options); } catch { return 'unavailable'; }
  }
  // → { status: 'unavailable' | 'confirm' | 'done' | 'error', value }. consent: Laden des Modells wurde erlaubt.
  async function ask(prompt, data, { consent = false } = {}) {
    const { options, input, promptOptions } = prompt.build(data, I18n.lang());
    const av = await availability(prompt.api, options);
    if (av === 'unavailable') return { status: 'unavailable' };
    if (av !== 'available' && !consent) return { status: 'confirm' };
    let session;
    try {
      const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout && av === 'available' ? AbortSignal.timeout(TIMEOUT_MS) : undefined;
      session = await root[prompt.api].create({ ...options, ...(signal ? { signal } : {}) });
      const run = prompt.api === 'Summarizer' ? session.summarize : session.prompt;
      const raw = await run.call(session, input, { ...(promptOptions || {}), ...(signal ? { signal } : {}) });
      const value = prompt.parse(String(raw ?? ''), data);
      return value == null ? { status: 'error' } : { status: 'done', value };
    } catch (e) {
      console.debug('StayMatch KI:', e);
      return { status: 'error' };
    } finally {
      try { session?.destroy?.(); } catch {}
    }
  }

  // Fläche im Panel: Knopf → (Nachfrage vor dem Laden) → Ergebnis. Der Stand überlebt das Neuzeichnen des Panels.
  const states = new Map();
  function box({ h, id, label, prompt, data, view, run = (d, o) => ask(prompt, d, o), auto = false }) {
    const key = `${id}|${I18n.lang()}|${JSON.stringify(data)}`;
    let s = states.get(key);
    if (!s) states.set(key, s = { status: 'idle' });
    const el = h('div', { class: 'sm-ai' });
    const paint = () => {
      const target = s.el;
      const go = consent => async () => {
        s.status = 'run'; paint();
        Object.assign(s, await run(data, { consent }));
        paint();
      };
      const muted = x => h('div', { class: 'muted', role: 'status' }, `${MARK} ${x}`);
      target.replaceChildren(...[
        s.status === 'idle' ? h('button', { 'data-key': id, onclick: go(false) }, `${MARK} ${label}`) : null,
        s.status === 'run' ? muted(t('ai.working')) : null,
        s.status === 'unavailable' ? muted(t('ai.unavailableFor', { label })) : null,
        s.status === 'confirm' ? muted(t('ai.download')) : null,
        s.status === 'confirm' ? h('button', { onclick: go(true) }, t('ai.downloadOk')) : null,
        s.status === 'error' ? muted(t('ai.failed')) : null,
        s.status === 'error' ? h('button', { onclick: go(false) }, t('ai.retry')) : null,
        s.status === 'done' ? h('div', {}, view(s.value), h('div', { class: 'muted' }, `${MARK} ${t('ai.note')}`)) : null,
      ].filter(Boolean));
    };
    s.el = el;
    paint();
    // auto: der Klick ist schon passiert (z. B. „Fragen“), darum ohne zweiten Knopf loslegen
    if (auto && s.status === 'idle') { s.status = 'run'; paint(); run(data, { consent: false }).then(r => { Object.assign(s, r); paint(); }); }
    return el;
  }
  // R7-697: eine Zeile statt einer stillen Lücke. Fragt beide Schnittstellen nach ihrem Stand (lädt nichts);
  // bleibt leer und unsichtbar, solange alles geht oder sich laden lässt.
  const known = new Map(); // Schnittstelle|Sprache → Stand, damit das Neuzeichnen nicht jedes Mal fragt
  function notice(h) {
    const C = root.StayMatchPrompts?.common, lang = I18n.lang();
    const el = h('div', { class: 'muted sm-ai-none' });
    const checks = [['LanguageModel', () => C.modelOptions(lang)], ['Summarizer', () => C.summaryOptions(lang, 'key-points', '')]];
    const state = ([api, options]) => {
      const key = `${api}|${lang}`;
      if (!known.has(key)) known.set(key, availability(api, options()));
      return known.get(key);
    };
    el.hidden = true;
    Promise.all(checks.map(state)).then(all => {
      const gone = all.filter(x => x === 'unavailable').length;
      if (!gone) return;
      el.textContent = `${MARK} ${t(gone === all.length ? 'ai.none' : 'ai.partly')}`;
      el.hidden = false;
    });
    return el;
  }

  root.StayMatchAI = { MARK, supported, availability, ask, box, notice };
  if (typeof module === 'object' && module.exports) module.exports = root.StayMatchAI;
})(typeof window !== 'undefined' ? window : globalThis);
