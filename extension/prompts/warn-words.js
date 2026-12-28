// R7-695: Warnwörter aus gelesenen Bewertungen vorschlagen, die hints.js noch nicht kennt.
(function (root) {
  const C = root.StayMatchPrompts?.common || require('./common.js');
  if (!root.StayMatchHints && typeof require === 'function') require('../hints.js');
  const SYSTEM = `You read guest reviews of a holiday rental.
List up to 8 single words or very short terms from the reviews that name a problem a traveller would want to be warned about, e.g. "mould" or "drilling".
Copy each word exactly as it is written in the reviews. No praise, no names of people or places.`;
  const MAX_INPUT = 6000;

  // data: { reviews: [string] }
  function build(data, lang) {
    return {
      options: { ...C.modelOptions(lang), initialPrompts: [{ role: 'system', content: SYSTEM }] },
      input: data.reviews.join('\n---\n').slice(0, MAX_INPUT),
      promptOptions: { responseConstraint: { type: 'object', additionalProperties: false, required: ['words'], properties: { words: { type: 'array', maxItems: 8, items: { type: 'string', maxLength: 30 } } } } },
    };
  }
  // Nur Wörter, die wirklich in den Bewertungen stehen und für die es noch keinen Hinweis gibt
  function parse(raw, data) {
    const words = C.json(raw)?.words;
    if (!Array.isArray(words)) return null;
    const H = root.StayMatchHints;
    const seen = new Set();
    const out = words.filter(w => typeof w === 'string').map(C.line).filter(w => {
      const key = w.toLowerCase();
      if (w.length < 3 || w.length > 30 || /[<>\d]/.test(w) || seen.has(key)) return false;
      seen.add(key);
      return H.wordHits([w], data.reviews).length > 0 && H.reviewHintData(w).length === 0;
    }).slice(0, 8);
    return out.length ? out : null;
  }

  const api = { api: 'LanguageModel', SYSTEM, build, parse };
  root.StayMatchPrompts = { ...root.StayMatchPrompts, warnWords: api };
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
