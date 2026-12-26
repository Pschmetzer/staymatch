// R7-688: kurze Bildbeschreibung eines Fotos für blinde Nutzer. Immer als „automatisch erzeugt“ gekennzeichnet.
(function (root) {
  const C = root.StayMatchPrompts?.common || require('./common.js');
  const SYSTEM = `You describe one photo of a holiday rental for a blind traveller.
Write one sentence in {language}, at most 25 words: which room or view it shows and the main things visible.
Describe only what is visible. No praise, no guesses about size, price or location. Do not describe people's appearance.`;
  const MAX_LEN = 220;

  // data: { image: ImageBitmap }
  function build(data, lang) {
    return {
      options: { expectedInputs: [{ type: 'text', languages: ['en'] }, { type: 'image' }], expectedOutputs: [{ type: 'text', languages: [lang === 'en' ? 'en' : 'de'] }], initialPrompts: [{ role: 'system', content: SYSTEM.replace('{language}', C.langName(lang)) }] },
      input: [{ role: 'user', content: [{ type: 'text', value: 'Describe this photo.' }, { type: 'image', value: data.image }] }],
      promptOptions: {},
    };
  }
  function parse(raw) {
    const out = C.line(raw).replace(/^["„“]|["“”]$/g, '');
    return out && out.length <= MAX_LEN ? out : null;
  }

  const api = { api: 'LanguageModel', SYSTEM, build, parse };
  root.StayMatchPrompts = { ...root.StayMatchPrompts, altText: api };
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
