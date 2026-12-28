// R7-691: Pro und Contra zweier Inserate, nur aus den Zeilen der Vergleichstabelle (compareRows).
(function (root) {
  const C = root.StayMatchPrompts?.common || require('./common.js');
  const SYSTEM = `You compare two holiday rentals, A and B, for a traveller.
You get a table: one line per feature, with the value for A and for B. "–" means unknown.
Write up to 3 pros and up to 3 cons for A and for B, each one full sentence in {language}.
Rules:
- Use only what the table says. Never add facts, guesses or general knowledge.
- Every point names the table feature it comes from in "row", copied exactly.
- Do not judge unknown values.
- If the table supports fewer points, write fewer.`;
  const MAX_LEN = 180;

  // data: { titles: [a, b], rows: [{ label, a, b }] }
  function build(data, lang) {
    const point = { type: 'object', additionalProperties: false, required: ['row', 'text'], properties: { row: { type: 'string', enum: data.rows.map(r => r.label) }, text: { type: 'string' } } };
    const side = { type: 'object', additionalProperties: false, required: ['pro', 'con'], properties: { pro: { type: 'array', maxItems: 3, items: point }, con: { type: 'array', maxItems: 3, items: point } } };
    return {
      options: { ...C.modelOptions(lang), initialPrompts: [{ role: 'system', content: SYSTEM.replace('{language}', C.langName(lang)) }] },
      input: [`A: ${data.titles[0]}`, `B: ${data.titles[1]}`, '', ...data.rows.map(r => `${r.label} | A: ${r.a} | B: ${r.b}`)].join('\n'),
      promptOptions: { responseConstraint: { type: 'object', additionalProperties: false, required: ['a', 'b'], properties: { a: side, b: side } } },
    };
  }
  // Punkte ohne passende Zeile oder mit Zahlen, die in dieser Zeile nicht stehen, fallen weg
  function parse(raw, data) {
    const o = C.json(raw);
    if (!o) return null;
    const rows = new Map(data.rows.map(r => [r.label, `${r.a} ${r.b}`]));
    const points = list => (Array.isArray(list) ? list : []).map(p => ({ row: p?.row, text: C.line(p?.text) }))
      .filter(p => p.text && p.text.length <= MAX_LEN && rows.has(p.row) && C.onlyKnownNumbers(p.text, rows.get(p.row))).slice(0, 3);
    const out = ['a', 'b'].map(k => ({ pro: points(o[k]?.pro), con: points(o[k]?.con) }));
    return out.some(s => s.pro.length || s.con.length) ? out : null;
  }

  const api = { api: 'LanguageModel', SYSTEM, build, parse };
  root.StayMatchPrompts = { ...root.StayMatchPrompts, prosCons: api };
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
