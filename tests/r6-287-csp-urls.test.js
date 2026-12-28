// R6-287: Jede https://-Adresse in web/*.js und web/*.html ist eingeordnet: entweder wird sie abgerufen (dann muss die CSP
// aus web/vercel.json sie erlauben) oder sie ist nur ein Link bzw. Text. Ein neuer Host lässt den Test scheitern, bevor der
// Browser die Seite blockiert.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const vercel = require('../web/vercel.json');

// Abgerufene Hosts: Richtlinie und Seiten, auf denen der Abruf passiert. core.js trägt die Adressen auch auf /vergleich
// und /widget mit sich, abgerufen werden sie dort nicht (dort gibt es nur Vorab-Daten).
const APP = ['/app', '/en/app'];
const FETCHED = {
  'nominatim.openstreetmap.org': ['connect-src', APP],
  'overpass-api.de': ['connect-src', APP],
  'overpass.kumi.systems': ['connect-src', APP],
  'overpass.private.coffee': ['connect-src', APP],
  'tile.openstreetmap.org': ['img-src', APP],
  'api.open-meteo.com': ['connect-src', APP],
  'archive-api.open-meteo.com': ['connect-src', APP],
  'date.nager.at': ['connect-src', APP],
  'photon.komoot.io': ['connect-src', APP],
  'de.wikipedia.org': ['connect-src', APP],
  'en.wikipedia.org': ['connect-src', APP],
  'www.wikidata.org': ['connect-src', APP],
  'commons.wikimedia.org': ['connect-src', APP],
  'upload.wikimedia.org': ['img-src', APP],
};
// Nur Links, Weiterleitungsziele, Metadaten oder Text: die CSP muss sie nicht kennen
const LINK_ONLY = new Set(['insideairbnb.com', 'creativecommons.org', 'www.booking.com', 'www.vrbo.com', 'www.hostelworld.com', 'foundation.wikimedia.org', 'github.com', 'opendatacommons.org', 'opensource.org', 'schema.org', 'staymatch.pro', 'staymatch-tau.vercel.app',
  'www.openstreetmap.org', 'www.google.com', 'maps.apple.com', 'osmfoundation.org', 'kumi.systems', 'private.coffee', 'duckduckgo.com', 'open-meteo.com', 'www.airbnb.de', 'www.airbnb.com', 'www.airbnb.co.uk', 'www.airbnb.at', 'www.airbnb.ch',
  'www.getyourguide.com', 'www.viator.com', 'www.eea.europa.eu', 'open.spotify.com', 'www.esn.org',
  'vercel.com', 'streetcomplete.app']);

const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!['vendor', 'data', 'fonts', 'media'].includes(e.name)) walk(p); }
    else if (/\.(js|html)$/.test(e.name)) files.push(p);
  }
})(web);
const rel = f => path.relative(web, f).replace(/\\/g, '/');
// Zusammengesetzte Adressen (`https://www.${domain}`) haben hier keinen festen Host und werden übersprungen.
// Die Airbnb-Domain der Schnellsuche (home-page.js, planen-core.js) wird erst zur Laufzeit gewählt: ein Link, kein fester Host, daher vorher entfernt
const hostsIn = text => [...text.replace(/https:\/\/www\.(airbnb\.)?\$\{[^}]*\}/g, '').matchAll(/https:\/\/([a-z0-9][a-z0-9.-]*[a-z0-9])(?![a-z0-9.-]*\$\{)/gi)].map(m => m[1].toLowerCase());

// CSP der Regel, die auf den Pfad passt
function directive(page, name) {
  const rule = vercel.headers.find(r => new RegExp(`^${r.source}$`).test(page) && r.headers.some(h => h.key === 'Content-Security-Policy'));
  assert.ok(rule, `keine CSP für ${page}`);
  const all = Object.fromEntries(rule.headers.find(h => h.key === 'Content-Security-Policy').value.split(';').map(d => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  return all[name] || all['default-src'] || [];
}
const pageOf = f => '/' + rel(f).replace(/\.html$/, '').replace(/(^|\/)index$/, '');
const allows = (page, name, host) => directive(page, name).includes(`https://${host}`);

test('jeder https-Host im Quelltext ist als „abgerufen“ oder „nur Link“ eingeordnet', () => {
  const unknown = [];
  for (const f of files) for (const h of hostsIn(fs.readFileSync(f, 'utf8'))) if (!(h in FETCHED) && !LINK_ONLY.has(h)) unknown.push(`${rel(f)}: ${h}`);
  assert.deepEqual([...new Set(unknown)], [], 'Neuen Host in diesem Test einordnen; wird er abgerufen, auch in web/vercel.json und PRIVACY.md');
});

test('abgerufene Hosts stehen auf ihren Seiten in der CSP und kommen im Quelltext noch vor', () => {
  const seen = new Set(files.filter(f => f.endsWith('.js')).flatMap(f => hostsIn(fs.readFileSync(f, 'utf8'))));
  for (const [host, [name, pages]] of Object.entries(FETCHED)) {
    assert.ok(seen.has(host), `${host} steht nicht mehr im Skript: Eintrag entfernen`);
    for (const p of pages) assert.ok(allows(p, name, host), `${p}: ${name} erlaubt ${host} nicht`);
  }
});

test('fest eingebundene Ressourcen und Formularziele im HTML passen zur CSP der Seite', () => {
  const TAGS = [[/<script\b[^>]*?\ssrc="(https:[^"]+)"/g, 'script-src'], [/<img\b[^>]*?\ssrc="(https:[^"]+)"/g, 'img-src'],
    [/<iframe\b[^>]*?\ssrc="(https:[^"]+)"/g, 'frame-src'], [/<link\b(?=[^>]*rel="stylesheet")[^>]*?\shref="(https:[^"]+)"/g, 'style-src'],
    [/<form\b[^>]*?\saction="(https:[^"]+)"/g, 'form-action']];
  const bad = [];
  for (const f of files.filter(x => x.endsWith('.html'))) {
    const html = fs.readFileSync(f, 'utf8');
    for (const [re, name] of TAGS) for (const m of html.matchAll(re)) for (const h of hostsIn(m[1])) if (!allows(pageOf(f), name, h)) bad.push(`${rel(f)}: ${name} ${h}`);
  }
  assert.deepEqual(bad, []);
});

test('fetch() mit fester Adresse nur zu abgerufenen Hosts', () => {
  for (const f of files.filter(x => x.endsWith('.js'))) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/\bfetch\(\s*['"`](https:\/\/[^'"`/]+)/g)) {
      for (const h of hostsIn(m[1])) assert.ok(FETCHED[h]?.[0] === 'connect-src', `${rel(f)}: fetch zu ${h} ohne connect-src`);
    }
  }
});
