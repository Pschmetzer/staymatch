// Backlog 412: die gelesenen Bewertungen kurz zusammenfassen (Summarizer API).
(function (root) {
  const C = root.StayMatchPrompts?.common || require('./common.js');
  const CONTEXT = 'These are guest reviews of a holiday rental, one per line. Summarize what guests praise and what they criticize. Use only what the reviews say.';
  const MAX_INPUT = 8000, MAX_LEN = 300, MAX_LINES = 8;

  // data: { reviews: [string] }
  const build = (data, lang) => ({ options: C.summaryOptions(lang, 'key-points', CONTEXT), input: data.reviews.join('\n').slice(0, MAX_INPUT) });
  // Zeilen mit Zahlen, die in keiner Bewertung stehen, fallen weg
  function parse(raw, data) {
    const source = data.reviews.join('\n');
    const points = String(raw).split('\n').map(l => C.line(l.replace(/^\s*(?:[-*•]|\d+\.)\s*/, '').replace(/\*\*/g, '')))
      .filter(l => l && l.length <= MAX_LEN && C.onlyKnownNumbers(l, source)).slice(0, MAX_LINES);
    return points.length ? points : null;
  }

  const api = { api: 'Summarizer', CONTEXT, build, parse };
  root.StayMatchPrompts = { ...root.StayMatchPrompts, reviewSummary: api };
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
