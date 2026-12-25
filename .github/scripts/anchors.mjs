// Anker, wie GitHub sie aus Markdown-Überschriften bildet (für check-links.mjs).
export const slug = (heading) => heading
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // Link/Bild: nur der Text zählt
  .replace(/[`*]/g, '')
  .replace(/(?<![\p{L}\p{N}])_+(?=\S)(.*?\S)_+(?![\p{L}\p{N}])/gu, '$1') // _kursiv_, aber price_max bleibt
  .trim().toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
  .replace(/ /g, '-');

// Alle Anker einer Datei; doppelte Überschriften bekommen -1, -2, …; „# …“ in Codeblöcken zählt nicht
export function anchorsIn(markdown) {
  const seen = new Set();
  const text = markdown.replace(/^ {0,3}(```|~~~)[\s\S]*?^ {0,3}\1.*$/gm, '');
  for (const [, heading] of text.matchAll(/^ {0,3}#{1,6}[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*\r?$/gm)) {
    const base = slug(heading);
    let id = base;
    for (let n = 1; seen.has(id); n++) id = `${base}-${n}`;
    seen.add(id);
  }
  return seen;
}
