// R7-692: die Gründe von scoreListing als ein Satz (nur Umformulierung, Summarizer API).
(function (root) {
  const C = root.StayMatchPrompts?.common || require('./common.js');
  const CONTEXT = 'These are the reasons why a holiday rental fits a traveller. Rephrase them as ONE natural sentence. Keep every number exactly. Add nothing that is not in the list.';
  const MAX_LEN = 320;

  // data: { reasons: [string] }
  const source = data => data.reasons.map(r => `- ${r}`).join('\n');
  const build = (data, lang) => ({ options: C.summaryOptions(lang, 'tldr', CONTEXT), input: source(data) });
  // Ein Satz, keine neuen Zahlen; sonst lieber nichts zeigen (die Gründe stehen ohnehin darüber)
  function parse(raw, data) {
    const s = C.line(raw.replace(/^\s*[-*•]\s*/, ''));
    return s && s.length <= MAX_LEN && !/\s[*•]\s/.test(s) && C.onlyKnownNumbers(s, source(data)) ? s : null;
  }

  const api = { api: 'Summarizer', CONTEXT, build, parse };
  root.StayMatchPrompts = { ...root.StayMatchPrompts, reasonSentence: api };
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
