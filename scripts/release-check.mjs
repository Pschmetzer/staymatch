// Release-Prüfung: CHANGELOG.md braucht für die Version des Tags einen datierten, nicht leeren Abschnitt.
// Dessen Text wird zum Release-Text. Aufruf: node scripts/release-check.mjs v1.2.3 [ausgabe.md]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function releaseNotes(changelog, version) {
  const lines = String(changelog).split(/\r?\n/);
  const head = `## [${version}]`;
  const start = lines.findIndex(l => l.startsWith(head));
  if (start < 0) throw new Error(`CHANGELOG.md hat keinen Abschnitt für ${version}`);
  if (!/^\s*-\s*\d{4}-\d{2}-\d{2}\s*$/.test(lines[start].slice(head.length)))
    throw new Error(`Abschnitt ${version} im CHANGELOG.md hat kein Datum (Format: ${head} - JJJJ-MM-TT)`);
  let end = lines.findIndex((l, i) => i > start && l.startsWith('## ['));
  if (end < 0) end = lines.length;
  const body = lines.slice(start + 1, end);
  // Nur Zwischenüberschriften und Link-Definitionen sind noch kein Inhalt
  if (!body.some(l => l.trim() && !/^(?:#{3,}\s|\[[^\]]+\]:\s)/.test(l))) throw new Error(`Abschnitt ${version} im CHANGELOG.md ist leer`);
  return body.join('\n').trim() + '\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [tag, out = 'release-notes.md'] = process.argv.slice(2);
  try {
    if (!tag) throw new Error('Aufruf: node scripts/release-check.mjs <Tag> [Ausgabedatei]');
    writeFileSync(out, releaseNotes(readFileSync('CHANGELOG.md', 'utf8'), tag.replace(/^v/, '')));
  } catch (e) { console.error(e.message); process.exit(1); }
}
