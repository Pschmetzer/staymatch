// Gemeinsame Helfer der Prompts: Sprache, Modell-Optionen und die Prüfungen gegen erfundene Fakten.
(function (root) {
  const NAMES = { de: 'German', en: 'English' };
  const langName = lang => NAMES[lang] || 'German';
  const code = lang => (NAMES[lang] ? lang : 'de');
  const modelOptions = lang => ({ expectedInputs: [{ type: 'text', languages: ['en', 'de'] }], expectedOutputs: [{ type: 'text', languages: [code(lang)] }] });
  const summaryOptions = (lang, type, sharedContext) => ({ type, format: 'plain-text', length: 'short', sharedContext, expectedInputLanguages: ['en', 'de'], outputLanguage: code(lang) });
  // „4,9“ und „4.9“ sind dieselbe Zahl
  const numbers = s => (String(s).match(/\d+(?:[.,]\d+)*/g) || []).map(n => n.replace(/,/g, '.'));
  // Jede Zahl der Antwort muss schon in der Vorlage stehen
  const onlyKnownNumbers = (out, source) => { const known = new Set(numbers(source)); return numbers(out).every(n => known.has(n)); };
  const json = raw => { try { return JSON.parse(String(raw).replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')); } catch { return null; } };
  const line = s => String(s ?? '').replace(/\s+/g, ' ').trim();

  // Steht das Zitat wörtlich in der Vorlage? Leerraum, Groß/Klein und Anführungszeichen dürfen abweichen.
  const flat = s => line(s).replace(/[’‘]/g, "'").replace(/[“”„«»]/g, '"').toLowerCase();
  const quoted = (quote, source) => flat(quote).length >= 4 && flat(source).includes(flat(quote));

  root.StayMatchPrompts = { ...root.StayMatchPrompts, common: { langName, modelOptions, summaryOptions, numbers, onlyKnownNumbers, json, line, quoted } };
  if (typeof module === 'object' && module.exports) module.exports = root.StayMatchPrompts.common;
})(typeof window !== 'undefined' ? window : globalThis);
