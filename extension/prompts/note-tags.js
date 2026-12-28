// R7-694: aus einer freien Notiz Schlagworte vorschlagen. Ohne Modell gelten die einfachen Regeln (split).
(function (root) {
  const C = root.StayMatchPrompts?.common || require('./common.js');
  const SYSTEM = `A traveller wrote a private note about a holiday rental.
Turn it into up to 5 short tags in {language}, each at most 20 characters, e.g. "far from beach", "old bathroom".
Use only what the note says. Add nothing.`;
  const MAX = 5, MAX_LEN = 20;
  const clean = list => [...new Set(list.map(x => C.line(x).replace(/[<>]/g, '').replace(/[.!]+$/, '')).filter(x => x.length >= 3 && x.length <= MAX_LEN))].slice(0, MAX);

  // data: { note: string }
  function build(data, lang) {
    return {
      options: { ...C.modelOptions(lang), initialPrompts: [{ role: 'system', content: SYSTEM.replace('{language}', C.langName(lang)) }] },
      input: String(data.note).slice(0, 1000),
      promptOptions: { responseConstraint: { type: 'object', additionalProperties: false, required: ['tags'], properties: { tags: { type: 'array', maxItems: MAX, items: { type: 'string', maxLength: MAX_LEN } } } } },
    };
  }
  function parse(raw) {
    const tags = C.json(raw)?.tags;
    const out = Array.isArray(tags) ? clean(tags.filter(x => typeof x === 'string')) : [];
    return out.length ? out : null;
  }
  // Ohne KI: an Satzzeichen und „und“ trennen, „zu “/„too “ vorn weg
  const split = note => clean(String(note).split(/[,;.!?\n]|\s(?:und|and|aber|but)\s/).map(x => x.trim().replace(/^(?:zu|too)\s+/i, '')));

  const api = { api: 'LanguageModel', SYSTEM, build, parse, split };
  root.StayMatchPrompts = { ...root.StayMatchPrompts, noteTags: api };
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
