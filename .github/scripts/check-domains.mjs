// Prüft, dass Manifest, bridge.js und APP_URL (extension/core.js, früher popup.js) zusammenpassen und alle Dateien existieren,
// und dass Seiten und Texte nur die Website-Adresse aus APP_URL nennen.
// Mit --store zusätzlich die Regeln für die Einreichung im Chrome Web Store (localhost ist dann ein Fehler).
// Aufruf: node .github/scripts/check-domains.mjs [--store] [ordner|paket.zip]   (Standard: extension; .zip braucht "unzip")
import { readFileSync, existsSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const store = args.includes('--store');
let dir = args.find((a) => !a.startsWith('--')) || 'extension';
if (dir.endsWith('.zip')) {
  const tmp = mkdtempSync(join(tmpdir(), 'sm-store-'));
  process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
  try { execFileSync('unzip', ['-q', dir, '-d', tmp], { stdio: 'pipe' }); }
  catch (e) { console.error(`ZIP ${dir} nicht lesbar (fehlt oder "unzip" ist nicht installiert): ${e.message}`); process.exit(1); }
  dir = tmp;
}

const errors = [];
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
const src = ['core.js', 'popup.js'].map((f) => join(dir, f)).filter(existsSync).map((f) => readFileSync(f, 'utf8')).join('\n');
const appUrl = /const APP_URL\s*=\s*'([^']+)'/.exec(src)?.[1];
if (!appUrl) errors.push('APP_URL in extension/core.js oder popup.js nicht gefunden');
const appHost = appUrl ? new URL(appUrl).hostname : null;

const scripts = manifest.content_scripts || [];
const bridge = scripts.find((s) => (s.js || []).includes('bridge.js'));
if (!bridge) errors.push('Kein content_script mit bridge.js im Manifest');
// Übergang: die alte Vercel-Adresse darf die Bridge noch bekommen, bis staymatch.pro überall angekommen ist
const LEGACY_HOST = 'staymatch-tau.vercel.app';
const hostOf = (pattern) => /^https?:\/\/([^/:]+)/.exec(pattern)?.[1];

if (bridge && appHost) {
  const hosts = bridge.matches.map(hostOf);
  if (!hosts.includes(appHost)) errors.push(`bridge.js läuft nicht auf ${appHost} (APP_URL), nur auf: ${hosts.join(', ')}`);
  for (const h of hosts) if (h !== appHost && h !== 'localhost' && h !== LEGACY_HOST) errors.push(`bridge.js darf nicht auf ${h} laufen (nur APP_URL-Host und localhost)`);
  if (!store && hosts.includes('localhost')) console.warn('Hinweis: localhost steht im Manifest (nur für Entwicklung; das Store-ZIP aus npm run build enthält es nicht).');
}
for (const s of scripts.filter((s) => s !== bridge)) {
  for (const p of s.matches) {
    if (!/^https:\/\/www\.airbnb\.[a-z.]+\/\*$/.test(p)) errors.push(`Unerwartetes Muster für Airbnb-Skripte: ${p}`);
    if (hostOf(p) === appHost) errors.push(`Airbnb-Skripte dürfen nicht auf der App-Domain laufen: ${p}`);
  }
}
const files = [
  ...scripts.flatMap((s) => s.js || []),
  manifest.action?.default_popup,
  ...Object.values(manifest.icons || {}),
  ...Object.values(manifest.action?.default_icon || {}),
].filter(Boolean);
for (const f of new Set(files)) if (!existsSync(join(dir, f))) errors.push(`Im Manifest genannt, fehlt aber: ${f}`);
if (!/^\d+\.\d+\.\d+$/.test(manifest.version || '')) errors.push(`Manifest-Version "${manifest.version}" ist nicht x.y.z`);

if (store) checkStore();
if (appHost && !args.some((a) => !a.startsWith('--'))) checkSiteUrls();

// R5-144: Die Adresse der Website steht fest in vielen Seiten und Texten. Zentrale Konstante ist APP_URL (shared/core.js):
// Jede andere StayMatch-Adresse ist ein Fehler, außer der alten dort, wo die Bridge sie noch braucht.
function checkSiteUrls() {
  const legacyOk = /(^|\/)(core\.js|manifest\.json|check-domains\.mjs)$/;
  const skip = /^(IDEEN|ENTSCHEIDUNGEN)/; // Backlog und Protokolle nennen alte Adressen zu Recht
  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (['vendor', 'data', 'media', 'node_modules'].includes(e.name) ? [] : walk(`${d}/${e.name}`)) : [`${d}/${e.name}`]);
  const all = [...['web', 'extension', 'shared', 'scripts', '.github', 'docs'].filter((d) => existsSync(d)).flatMap(walk),
    ...readdirSync('.').filter((f) => f.endsWith('.md') && !skip.test(f))];
  for (const f of all.filter((n) => /\.(html|js|mjs|json|sh|md|xml|txt|yml|webmanifest)$/.test(n))) {
    for (const [, host] of readFileSync(f, 'utf8').matchAll(/https?:\/\/([a-z0-9.-]*staymatch[a-z0-9-]*\.[a-z][a-z0-9.-]*[a-z])/gi)) {
      if (host !== appHost && !(host === LEGACY_HOST && legacyOk.test(f))) errors.push(`${f}: Adresse ${host} statt ${appHost} (APP_URL)`);
    }
  }
}

// Regeln aus STORE.md: kein localhost, Name ≤75 und Kurzbeschreibung ≤132 Zeichen (in jeder Sprache), Icons 16/48/128
function checkStore() {
  for (const f of ['manifest.json', 'core.js']) {
    if (existsSync(join(dir, f)) && /localhost|127\.0\.0\.1/.test(readFileSync(join(dir, f), 'utf8'))) errors.push(`Entwicklungs-Adresse (localhost) in ${f}: das gebaute ZIP einreichen, nicht den Ordner`);
  }
  // R6-479: feste Datenschutz-URLs, kein „falls live, sonst …“
  if (existsSync('STORE.md')) {
    const doc = readFileSync('STORE.md', 'utf8');
    for (const [label, path] of [['Datenschutz-URL', '/datenschutz'], ['Privacy policy URL', '/en/privacy']]) {
      const got = new RegExp(`^\\*\\*${label}:\\*\\*(.*)$`, 'm').exec(doc)?.[1].trim();
      const want = `https://${appHost}${path}`;
      if (got !== want) errors.push(`STORE.md: „${label}“ muss genau ${want} sein (ist: ${got ?? 'fehlt'})`);
    }
  }
  const root = join(dir, '_locales');
  const locales = existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
  if (manifest.default_locale && !locales.includes(manifest.default_locale)) errors.push(`default_locale "${manifest.default_locale}" fehlt in _locales`);
  for (const lang of locales.length ? locales : [null]) {
    const messages = lang ? JSON.parse(readFileSync(join(root, lang, 'messages.json'), 'utf8')) : {};
    for (const [field, max] of [['name', 75], ['description', 132]]) {
      const raw = manifest[field] || '';
      const key = /^__MSG_(\w+)__$/.exec(raw)?.[1];
      const text = key ? messages[key]?.message || '' : raw;
      const where = `${field}${lang ? ` (${lang})` : ''}`;
      if (!text) errors.push(`${where} fehlt`);
      else if (text.length > max) errors.push(`${where}: ${text.length} Zeichen, höchstens ${max}`);
    }
  }
  for (const size of [16, 48, 128]) {
    const file = manifest.icons?.[size];
    if (!file || !existsSync(join(dir, file))) { errors.push(`Icon ${size}×${size} fehlt`); continue; }
    const png = readFileSync(join(dir, file));
    // PNG: Breite und Höhe stehen im IHDR-Block ab Byte 16
    const ok = png.length >= 24 && png.toString('latin1', 1, 4) === 'PNG' && png.readUInt32BE(16) === size && png.readUInt32BE(20) === size;
    if (!ok) errors.push(`${file} ist kein PNG mit ${size}×${size} Pixeln`);
  }
}

if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`Domains und Dateien ok (App: ${appHost}, Version ${manifest.version})${store ? ', bereit für den Store' : ''}`);
