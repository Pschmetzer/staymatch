// R7-693: die Inseratsbeschreibung als 3 Stichpunkte zu Lage, Betten und Regeln (Summarizer API).
(function (root) {
  const C = root.StayMatchPrompts?.common || require('./common.js');
  const CONTEXT = 'This is the description of a holiday rental. Give 3 short key points: location, beds, house rules. Use only what the text says. If the text says nothing about one of them, leave it out.';
  const MAX_INPUT = 6000, MAX_LEN = 200;

  // data: { text: string }
  const build = (data, lang) => ({ options: C.summaryOptions(lang, 'key-points', CONTEXT), input: String(data.text).slice(0, MAX_INPUT) });
  // Höchstens 3 Zeilen; Zeilen mit Zahlen, die nicht in der Beschreibung stehen, fallen weg
  function parse(raw, data) {
    const points = String(raw).split('\n').map(l => C.line(l.replace(/^\s*(?:[-*•]|\d+\.)\s*/, '').replace(/\*\*/g, '')))
      .filter(l => l && l.length <= MAX_LEN && C.onlyKnownNumbers(l, data.text)).slice(0, 3);
    return points.length ? points : null;
  }

  const api = { api: 'Summarizer', CONTEXT, build, parse };
  root.StayMatchPrompts = { ...root.StayMatchPrompts, descriptionPoints: api };
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
