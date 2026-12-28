// R7-686: eine Frage, beantwortet nur aus dem Seitentext. Ohne wörtliches Zitat gilt: „steht nicht drin“.
(function (root) {
  const C = root.StayMatchPrompts?.common || require('./common.js');
  const SYSTEM = `You answer one question about a holiday rental using only the listing text you are given.
If the text answers it: "found" is true, "answer" is one short sentence in {language}, and "quote" is the passage that answers it, copied exactly as written.
If the text does not answer it: "found" is false. Never use general knowledge and never guess.`;
  const MAX_INPUT = 8000, MAX_QUESTION = 200;

  // data: { question: string, text: string }
  function build(data, lang) {
    return {
      options: { ...C.modelOptions(lang), initialPrompts: [{ role: 'system', content: SYSTEM.replace('{language}', C.langName(lang)) }] },
      input: `Listing text:\n${String(data.text).slice(0, MAX_INPUT)}\n\nQuestion: ${String(data.question).slice(0, MAX_QUESTION)}`,
      promptOptions: { responseConstraint: { type: 'object', additionalProperties: false, required: ['found'], properties: { found: { type: 'boolean' }, answer: { type: 'string', maxLength: 200 }, quote: { type: 'string', maxLength: 300 } } } },
    };
  }
  // Ein erfundenes Zitat oder erfundene Zahlen machen aus der Antwort „steht nicht drin“
  function parse(raw, data) {
    const o = C.json(raw);
    if (!o || typeof o.found !== 'boolean') return null;
    const answer = C.line(o.answer), quote = C.line(o.quote), text = String(data.text).slice(0, MAX_INPUT);
    const ok = o.found && answer && C.quoted(quote, text) && C.onlyKnownNumbers(answer, `${quote} ${data.question}`);
    return ok ? { found: true, answer, quote } : { found: false };
  }

  const api = { api: 'LanguageModel', SYSTEM, build, parse };
  root.StayMatchPrompts = { ...root.StayMatchPrompts, askListing: api };
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
