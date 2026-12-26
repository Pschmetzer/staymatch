// StayMatch – Chromes Übersetzer und Spracherkennung (Translator, LanguageDetector). Alles läuft auf dem Gerät.
// Wie in ai.js: ein Sprachpaket wird nie ungefragt geladen, erst fragt die Fläche nach.
(function (root) {
  const supported = () => typeof root.Translator?.create === 'function' && typeof root.Translator?.availability === 'function';
  const base = l => String(l || '').trim().toLowerCase().split(/[-_]/)[0];
  // „deine Sprache“: die erste Browser-Sprache
  const userLang = () => base(root.navigator?.languages?.[0] || root.navigator?.language) || 'de';
  const MIN_CONFIDENCE = 0.5;

  // → { status: 'unavailable' | 'confirm' | 'done' | 'error', value: [{ i, from, text }] }
  // Texte, die schon in der Zielsprache sind, deren Sprache unklar ist oder für die es kein Paket gibt, fehlen in value.
  // from: feste Quellsprache (dann ohne Erkennung).
  async function translate(texts, to, { consent = false, from } = {}) {
    const D = root.LanguageDetector;
    if (!supported() || (!from && typeof D?.create !== 'function')) return { status: 'unavailable' };
    const open = [];
    try {
      let sources;
      if (from) sources = texts.map(() => from);
      else {
        const av = await D.availability();
        if (av === 'unavailable') return { status: 'unavailable' };
        if (av !== 'available' && !consent) return { status: 'confirm' };
        const detector = await D.create();
        open.push(detector);
        sources = [];
        for (const text of texts) {
          const [best] = await detector.detect(text);
          sources.push(best && best.confidence >= MIN_CONFIDENCE && best.detectedLanguage !== 'und' ? base(best.detectedLanguage) : null);
        }
      }
      const pairs = new Map(); // Quellsprache → Stand des Pakets
      for (const s of new Set(sources.filter(s => s && s !== to))) pairs.set(s, await root.Translator.availability({ sourceLanguage: s, targetLanguage: to }));
      const usable = [...pairs].filter(([, av]) => av !== 'unavailable');
      if (pairs.size && !usable.length) return { status: 'unavailable' };
      if (!consent && usable.some(([, av]) => av !== 'available')) return { status: 'confirm' };
      const translators = new Map();
      for (const [s] of usable) {
        const tr = await root.Translator.create({ sourceLanguage: s, targetLanguage: to });
        open.push(tr);
        translators.set(s, tr);
      }
      const value = [];
      for (const [i, text] of texts.entries()) {
        const tr = translators.get(sources[i]);
        if (tr) value.push({ i, from: sources[i], text: String(await tr.translate(text)) });
      }
      return { status: 'done', value };
    } catch (e) {
      console.debug('StayMatch Übersetzung:', e);
      return { status: 'error' };
    } finally {
      for (const s of open) { try { s.destroy?.(); } catch {} }
    }
  }

  // R7-684: Kopiertext zeilenweise übersetzen. Links, Leerzeilen und die Namen der Unterkünfte bleiben, wie sie sind.
  async function translateShare({ text, titles, from, to }, opts = {}) {
    const lines = text.split('\n');
    const parts = lines.map(line => {
      if (/^\s*(https?:\/\/\S+)?\s*$/.test(line)) return { keep: line, rest: '' };
      const title = titles.find(x => x && new RegExp(`^\\d+\\. ${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( – |$)`).test(line));
      if (!title) return { keep: '', rest: line };
      const at = line.indexOf(title) + title.length;
      const dash = line.startsWith(' – ', at) ? ' – ' : '';
      return { keep: line.slice(0, at) + dash, rest: line.slice(at + dash.length) };
    });
    const todo = parts.filter(p => p.rest);
    const r = await translate(todo.map(p => p.rest), to, { ...opts, from });
    if (r.status !== 'done') return r;
    for (const x of r.value) todo[x.i].rest = x.text;
    return { status: 'done', value: parts.map(p => p.keep + p.rest).join('\n') };
  }

  root.StayMatchTranslate = { supported, translateShare, translate, userLang, base };
  if (typeof module === 'object' && module.exports) module.exports = root.StayMatchTranslate;
})(typeof window !== 'undefined' ? window : globalThis);
