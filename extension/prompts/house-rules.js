// R7-685: freien Hausregel-Text in feste Felder. Nur Zusatz-Anzeige („KI-Vermutung“), houseRules und Punkte bleiben.
(function (root) {
  const C = root.StayMatchPrompts?.common || require('./common.js');
  const SYSTEM = `You read the house rules of a holiday rental.
For each field say what the rules state, and copy the sentence or phrase that says it into "quote", exactly as written.
Fields: quietHours, parties, smoking, visitors, minAge.
- quietHours: "value" is the time range, with the times as written in the rules.
- parties, smoking, visitors: "value" is "allowed", "forbidden" or "limited".
- minAge: "value" is the minimum age as a number.
Leave out every field the rules do not mention. Never guess.`;
  const FIELDS = ['quietHours', 'parties', 'smoking', 'visitors', 'minAge'];
  const STATES = ['allowed', 'forbidden', 'limited'];
  const MAX_INPUT = 4000;

  // data: { rules: string }
  function build(data, lang) {
    const field = { type: 'object', additionalProperties: false, required: ['value', 'quote'], properties: { value: { type: 'string', maxLength: 40 }, quote: { type: 'string', maxLength: 200 } } };
    return {
      options: { ...C.modelOptions(lang), initialPrompts: [{ role: 'system', content: SYSTEM }] },
      input: String(data.rules).slice(0, MAX_INPUT),
      promptOptions: { responseConstraint: { type: 'object', additionalProperties: false, properties: Object.fromEntries(FIELDS.map(k => [k, field])) } },
    };
  }
  // Ein Feld zählt nur mit Zitat aus dem Text; Zahlen (Uhrzeit, Alter) müssen im Zitat stehen
  function parse(raw, data) {
    const o = C.json(raw);
    if (!o) return null;
    const source = String(data.rules).slice(0, MAX_INPUT);
    const out = [];
    for (const key of FIELDS) {
      const value = C.line(o[key]?.value), quote = C.line(o[key]?.quote);
      if (!value || value.length > 40 || !C.quoted(quote, source)) continue;
      if (['parties', 'smoking', 'visitors'].includes(key) ? !STATES.includes(value) : !/\d/.test(value) || !C.onlyKnownNumbers(value, quote)) continue;
      out.push({ key, value, quote });
    }
    return out; // leer heißt: nichts Belegbares gefunden
  }

  const api = { api: 'LanguageModel', SYSTEM, build, parse };
  root.StayMatchPrompts = { ...root.StayMatchPrompts, houseRules: api };
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
