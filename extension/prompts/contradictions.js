// R7-690: Bewertungen, die sich widersprechen („laut“ / „ruhig“), nebeneinander. Nur Lesehilfe, keine Punkte.
(function (root) {
  const C = root.StayMatchPrompts?.common || require('./common.js');
  const SYSTEM = `You get numbered guest reviews of a holiday rental.
Find up to 3 pairs of two different reviews that contradict each other about the same thing, e.g. one says it was loud and the other says it was quiet.
For each pair give the two review numbers, the passage from each review copied exactly as written, and the topic in {language} as one or two words.
If no reviews contradict each other, return no pairs.`;
  const MAX_REVIEWS = 20, MAX_EACH = 400;

  // data: { reviews: [string] }
  const texts = data => data.reviews.slice(0, MAX_REVIEWS).map(r => C.line(r).slice(0, MAX_EACH));
  function build(data, lang) {
    const side = { n: { type: 'integer', minimum: 1, maximum: MAX_REVIEWS }, quote: { type: 'string', maxLength: 200 } };
    const review = { type: 'object', additionalProperties: false, required: ['n', 'quote'], properties: side };
    return {
      options: { ...C.modelOptions(lang), initialPrompts: [{ role: 'system', content: SYSTEM.replace('{language}', C.langName(lang)) }] },
      input: texts(data).map((r, i) => `[${i + 1}] ${r}`).join('\n'),
      promptOptions: { responseConstraint: { type: 'object', additionalProperties: false, required: ['pairs'], properties: { pairs: { type: 'array', maxItems: 3, items: { type: 'object', additionalProperties: false, required: ['topic', 'a', 'b'], properties: { topic: { type: 'string', maxLength: 30 }, a: review, b: review } } } } } },
    };
  }
  // Beide Zitate müssen wörtlich in zwei verschiedenen Bewertungen stehen. Keine Paare ist eine gültige Antwort.
  function parse(raw, data) {
    const pairs = C.json(raw)?.pairs;
    if (!Array.isArray(pairs)) return null;
    const all = texts(data);
    const side = s => (Number.isInteger(s?.n) && C.quoted(s.quote, all[s.n - 1] || '') ? { n: s.n, quote: C.line(s.quote) } : null);
    const seen = new Set();
    return pairs.map(p => ({ topic: C.line(p?.topic).slice(0, 30), a: side(p?.a), b: side(p?.b) }))
      .filter(p => {
        if (!p.a || !p.b || p.a.n === p.b.n) return false;
        const key = [p.a.n, p.b.n].sort().join();
        return !seen.has(key) && !!seen.add(key);
      }).slice(0, 3);
  }

  const api = { api: 'LanguageModel', SYSTEM, build, parse };
  root.StayMatchPrompts = { ...root.StayMatchPrompts, contradictions: api };
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
