#!/usr/bin/env node
// Erzeugt web/feed.xml (Atom) und web/neu.html („Was ist neu“) aus CHANGELOG.md: ein Eintrag je Abschnitt „## [Version] - JJJJ-MM-TT“.
// Kein Tracking (keine Parameter in Links), keine Abhängigkeiten, deterministisch: Datum nur aus den Überschriften,
// nie aus der Uhr oder aus git, damit --check auf jedem Rechner dasselbe Ergebnis liefert.
// Aufruf: node scripts/build-feed.mjs [--check]   (--check: schreibt nichts, prüft nur, ob beide Dateien aktuell sind)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://staymatch.pro';
const SOURCE = 'https://github.com/Pschmetzer/staymatch/blob/main/CHANGELOG.md';
const OUT = path.join(root, 'web', 'feed.xml');
const NEWS = path.join(root, 'web', 'neu.html');

const xml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const html = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Inline-Markdown: nur `Code` und **fett**; alles andere bleibt Text
const inline = s => html(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');

// Kleines Markdown → HTML für Abschnitte des CHANGELOG (### Überschrift, - Liste, Absatz)
export function mdToHtml(md) {
  const out = []; let list = false, para = [];
  const flushPara = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } };
  const closeList = () => { if (list) { out.push('</ul>'); list = false; } };
  for (const line of md.split('\n')) {
    const t = line.trim();
    if (!t) { flushPara(); closeList(); continue; }
    const h = /^###\s+(.*)$/.exec(t);
    if (h) { flushPara(); closeList(); out.push(`<h3>${inline(h[1])}</h3>`); continue; }
    const li = /^[-*]\s+(.*)$/.exec(t);
    if (li) { flushPara(); if (!list) { out.push('<ul>'); list = true; } out.push(`<li>${inline(li[1])}</li>`); continue; }
    if (list && /^\s+/.test(line)) { out[out.length - 1] = out[out.length - 1].replace(/<\/li>$/, ` ${inline(t)}</li>`); continue; } // Fortsetzungszeile
    closeList(); para.push(t);
  }
  flushPara(); closeList();
  return out.join('\n');
}

// Abschnitte „## [Name] - Datum“ bis zur nächsten Überschrift zweiter Ebene; Link-Definitionen am Ende zählen nicht dazu
export function parseChangelog(text) {
  const entries = [], errors = [];
  const parts = text.split(/^## /m).slice(1);
  for (const part of parts) {
    const [head, ...rest] = part.split('\n');
    const m = /^\[([^\]]+)\](?:\s+-\s+(\d{4}-\d{2}-\d{2}))?\s*$/.exec(head.trim());
    if (!m) { errors.push(`Überschrift nicht verstanden: „## ${head.trim()}“`); continue; }
    if (!m[2]) { errors.push(`Abschnitt „${m[1]}“ ohne Datum (Format: ## [${m[1]}] - JJJJ-MM-TT)`); continue; }
    const body = rest.filter(l => !/^\[[^\]]+\]:\s*\S+/.test(l)).join('\n').trim();
    entries.push({ name: m[1], date: m[2], body });
  }
  return { entries, errors };
}

export function renderFeed(text) {
  const { entries, errors } = parseChangelog(text);
  if (errors.length) throw new Error(errors.join('\n'));
  if (!entries.length) throw new Error('CHANGELOG.md hat keine Abschnitte');
  const stamp = d => `${d}T00:00:00Z`;
  const updated = entries.map(e => e.date).sort().at(-1);
  const slug = n => n.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9.]+/g, '-').replace(/^-|-$/g, '');
  const title = e => /^\d/.test(e.name) ? `StayMatch ${e.name}` : `StayMatch: ${e.name} (Stand ${e.date})`;
  // Atom-IDs müssen eindeutig sein: gleichnamige Abschnitte („Unveröffentlicht“) werden von unten gezählt, ältere IDs bleiben so stabil
  const seen = new Map(), ids = entries.map(() => '');
  for (let i = entries.length - 1; i >= 0; i--) {
    const base = slug(entries[i].name), n = (seen.get(base) || 0) + 1;
    seen.set(base, n); ids[i] = n > 1 ? `${base}-${n}` : base;
  }
  const items = entries.map((e, i) => `  <entry>
    <title>${xml(title(e))}</title>
    <id>tag:staymatch.pro,2026:changelog:${xml(ids[i])}</id>
    <updated>${stamp(e.date)}</updated>
    <link rel="alternate" type="text/html" href="${xml(SOURCE)}"/>
    <content type="html">${xml(mdToHtml(e.body))}</content>
  </entry>`).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- GENERIERT aus CHANGELOG.md – nicht bearbeiten! Neu erzeugen: node scripts/build-feed.mjs -->
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="de">
  <title>StayMatch: Änderungen</title>
  <subtitle>Neue Funktionen und Korrekturen an Plugin, Viertel-Finder und Website</subtitle>
  <id>tag:staymatch.pro,2026:changelog</id>
  <updated>${stamp(updated)}</updated>
  <link rel="self" type="application/atom+xml" href="${BASE}/feed.xml"/>
  <link rel="alternate" type="text/html" href="${BASE}/"/>
  <author><name>StayMatch</name></author>
  <icon>${BASE}/favicon.svg</icon>
${items}
</feed>
`;
}

// Lange Adressen und Namen in `Code` dürfen am Handy umbrechen, sonst läuft die Seite bei 320 px über
const wrapCode = s => s.replace(/<code>[^<]*(?:<(?!\/code>)[^<]*)*<\/code>/g, c => c.replace(/([^<\/])([\/_])(?=[^>\/])/g, '$1$2<wbr>'));

// Seite „Was ist neu“: dieselben Abschnitte wie der Feed. Gleiche Überschriften (Name und Datum) werden zusammengelegt,
// interne Backlog-Nummern am Ende der Zwischenüberschriften fallen weg.
export function renderNews(text) {
  const { entries, errors } = parseChangelog(text);
  if (errors.length) throw new Error(errors.join('\n'));
  if (!entries.length) throw new Error('CHANGELOG.md hat keine Abschnitte');
  const css = createHash('sha256').update(readFileSync(path.join(root, 'web', 'legal.css'))).digest('hex').slice(0, 8);
  const groups = new Map();
  for (const e of entries) {
    const d = e.date.split('-').reverse().join('.');
    const head = /^\d/.test(e.name) ? `Version ${e.name} (${d})` : e.name === 'Unveröffentlicht' ? `Noch ohne Versionsnummer (Stand ${d})` : `${e.name} (${d})`;
    const body = e.body.replace(/^(###\s.*?)\s*\((?:IDEEN|I-\d|R\d|Backlog)[^()]*\)\s*$/gm, '$1');
    groups.set(head, [...(groups.get(head) || []), body]);
  }
  const sections = [...groups].map(([head, bodies]) => `<h2>${html(head)}</h2>\n${wrapCode(mdToHtml(bodies.join('\n\n')))}`).join('\n');
  return `<!doctype html>
<!-- GENERIERT aus CHANGELOG.md – nicht bearbeiten! Neu erzeugen: node scripts/build-feed.mjs -->
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Was ist neu · StayMatch</title>
<meta name="description" content="Neue Funktionen und Korrekturen an Plugin, Viertel-Finder und Website von StayMatch.">
<meta name="theme-color" content="#fbfaf8">
<link rel="canonical" href="${BASE}/neu">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="alternate" type="application/atom+xml" title="StayMatch: Änderungen" href="/feed.xml">
<link rel="preload" href="/fonts/inter-4.001-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/legal.css?v=${css}">
<script src="/theme-legal.js"></script>
</head><body>
<a class="skip" href="#inhalt">Zum Inhalt springen</a>
<header class="site"><nav aria-label="Hauptnavigation"><a class="logo" href="/"><i><svg viewBox="0 0 24 24" width="18" height="18" fill="#fff" aria-hidden="true"><path d="M12 3 2 11h3v9h5v-6h4v6h5v-9h3z"/></svg></i>StayMatch</a><ul><li><a href="/app">Viertel-Finder</a></li><li><a href="/staedte">Städte</a></li></ul></nav></header>
<main id="inhalt">
<h1>Was ist neu</h1>
<p>Neue Funktionen und Korrekturen an Plugin, Viertel-Finder und Website. Ohne Mailadresse abonnieren: <a href="/feed.xml">Atom-Feed</a>.</p>
${sections}
</main>
<footer><a href="/datenschutz">Datenschutz</a> · <a href="/impressum">Impressum</a> · <a href="/">Startseite</a></footer></body></html>
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let outputs;
  try {
    const log = readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
    outputs = [[OUT, renderFeed(log)], [NEWS, renderNews(log)]];
  } catch (e) { console.error(e.message); process.exit(1); }
  for (const [file, content] of outputs) {
    const name = path.relative(root, file);
    if (!check) { writeFileSync(file, content); console.log(`${name} erzeugt`); }
    else if (!existsSync(file) || readFileSync(file, 'utf8') !== content) { console.error(`${name} veraltet (node scripts/build-feed.mjs)`); process.exitCode = 1; }
    else console.log(`${name} aktuell`);
  }
}
