// R7-687: Ist auf dem Foto ein Schreibtisch, eine Badewanne, ein Kinderbett? Ein Foto je Anfrage, nur auf Klick.
(function (root) {
  const C = root.StayMatchPrompts?.common || require('./common.js');
  const SYSTEM = `You look at one photo of a holiday rental.
Set "desk", "bathtub" and "crib" to true only if the object is clearly visible in this photo.
A dining table or coffee table is not a desk. A shower is not a bathtub. A normal bed is not a crib. If unsure, false.`;
  const THINGS = ['desk', 'bathtub', 'crib'];

  // data: { image: ImageBitmap }
  function build(data) {
    return {
      options: { expectedInputs: [{ type: 'text', languages: ['en'] }, { type: 'image' }], expectedOutputs: [{ type: 'text', languages: ['en'] }], initialPrompts: [{ role: 'system', content: SYSTEM }] },
      input: [{ role: 'user', content: [{ type: 'text', value: 'Which of these objects are visible?' }, { type: 'image', value: data.image }] }],
      promptOptions: { responseConstraint: { type: 'object', additionalProperties: false, required: THINGS, properties: Object.fromEntries(THINGS.map(k => [k, { type: 'boolean' }])) } },
    };
  }
  // → Liste der gesehenen Dinge (auch leer); alles außer echtem true zählt nicht
  function parse(raw) {
    const o = C.json(raw);
    return o && typeof o === 'object' ? THINGS.filter(k => o[k] === true) : null;
  }

  const api = { api: 'LanguageModel', SYSTEM, THINGS, build, parse };
  root.StayMatchPrompts = { ...root.StayMatchPrompts, photoCheck: api };
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
