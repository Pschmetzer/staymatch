// Der eine Befehl vor dem Push: nur die Prüfungen und Tests zu den geänderten Dateien.
// Grün: eine Zeile. Rot: höchstens 60 Zeilen. Vergleich mit origin/main (anders: BASIS=<Ref>), samt ungesicherter Dateien.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_LINES = 60;
const TSC = 'tests/node_modules/typescript/bin/tsc', ESLINT = 'tests/node_modules/eslint/bin/eslint.js';
// Erzeugungs-Skript je Prüfung und die Dateien, aus denen es liest oder die es schreibt
const RULES = [
  ['scripts/sync-core.mjs', /^(shared\/|web\/data\/ferien\/|(web|extension)\/(core|i18n|glossary|ferien)\.js$)/],
  ['scripts/build-city-pages.mjs', /^(shared\/|PRIVACY\.md$|web\/(data\/|staedte|en\/|core\.js|scoring\.js|media\/staedte\/|(index|en|methodik|datenschutz)\.html|sitemap\.xml|llms\.txt|page404\.js|[^/]+\.css)|scripts\/(build-city-pages|info-pages|holidays)\.mjs|scripts\/(cities|city-patrons)\.json)/],
  ['scripts/build-feed.mjs', /^(CHANGELOG\.md|web\/(feed\.xml|neu\.html)|scripts\/build-feed\.mjs)$/],
  ['scripts/build-twins.mjs', /^(shared\/|web\/(data\/|core\.js|scoring\.js|plan\.js|twins\.json)|scripts\/build-twins\.mjs)/],
  ['scripts/build-app-en.mjs', /^(web\/app\.html|web\/en\/app\.html|scripts\/(build-app-en\.mjs|i18n-html-en\.json))$/],
  ['.github/scripts/check-domains.mjs', /^(shared\/core\.js|extension\/|web\/[^/]+\.html)/],
  ['scripts/check-data.mjs', /^(web\/data\/|scripts\/check-data\.mjs)/],
  ['.github/scripts/check-links.mjs', /\.md$/],
];
const isJs = (f) => /\.(js|mjs)$/.test(f) && !/(^|\/)(vendor|node_modules)\//.test(f);

// Tests zu den geänderten Dateien: geänderte Testdateien und alle, die den Dateinamen nennen
export function testsFor(files, tests) {
  const names = files.filter((f) => !f.startsWith('tests/') && !/^(web\/(staedte|en\/cities)\/|docs\/)/.test(f)).map((f) => path.basename(f));
  if (files.some((f) => /^web\/(staedte|en\/cities)\//.test(f))) names.push('staedte', 'cities');
  const res = names.map((n) => new RegExp(`(^|[^\\w.-])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`));
  return Object.entries(tests).filter(([file, text]) => files.includes(file) || res.some((re) => re.test(text))).map(([file]) => file);
}

// Liste der Aufrufe [Name, Argumente für node]
export function plan(files, { exists = (f) => existsSync(path.join(root, f)), tests = {} } = {}) {
  const steps = [];
  if (exists(TSC)) steps.push(['Typprüfung', [TSC, '-p', 'tsconfig.json']]);
  const js = files.filter((f) => isJs(f) && exists(f));
  for (const f of js) steps.push([`Syntax ${f}`, ['--check', f]]);
  if (js.length && exists(ESLINT)) steps.push(['ESLint', [ESLINT, '--no-warn-ignored', ...js]]);
  for (const [script, re] of RULES) {
    if (files.some((f) => re.test(f))) steps.push([path.basename(script, '.mjs'), /(build|sync)-/.test(script) ? [script, '--check'] : [script]]);
  }
  const run = testsFor(files, tests);
  if (run.length) steps.push(['Tests', ['--test', '--test-reporter=tap', ...run]]);
  return steps;
}

// Aus der TAP-Ausgabe nur die roten Fälle mit Fehlertext und Ort
export function shorten(name, output) {
  const lines = output.split('\n').filter((l) => l.trim());
  if (name !== 'Tests') return lines;
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*not ok /.test(lines[i])) continue;
    out.push(lines[i].trim());
    for (let j = i + 1; j < lines.length && !/^\s*(not )?ok |^\s*# /.test(lines[j]); j++) {
      const m = /^\s*(location|error): (.*)$/.exec(lines[j]);
      if (m) out.push(`  ${m[1]}: ${m[2] === '|-' ? (lines[j + 1] || '').trim() : m[2]}`);
    }
  }
  return out.length ? out : lines;
}

// Jede rote Prüfung bekommt ihren Anteil, zusammen nie mehr als max Zeilen
export function report(failed, max = MAX_LINES) {
  const head = `vor-push: ROT (${failed.map((f) => f.name).slice(0, 5).join(', ')}${failed.length > 5 ? ', …' : ''})`;
  const share = Math.max(2, Math.floor((max - 1) / failed.length));
  const out = [head];
  for (const { name, lines } of failed) {
    out.push(`— ${name}`);
    out.push(...lines.slice(0, share - 1).map((l) => l.slice(0, 200)));
  }
  return out.slice(0, max).join('\n');
}

function changedFiles() {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
  const [base] = git('merge-base', process.env.BASIS || 'origin/main', 'HEAD');
  return [...new Set([...git('diff', '--name-only', base), ...git('ls-files', '--others', '--exclude-standard')])];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const started = Date.now(), files = changedFiles();
  const tests = Object.fromEntries(readdirSync(path.join(root, 'tests')).filter((f) => f.endsWith('.test.js'))
    .map((f) => [`tests/${f}`, readFileSync(path.join(root, 'tests', f), 'utf8')]));
  const steps = plan(files, { tests }), failed = [];
  for (const [name, args] of steps) {
    const r = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
    if (r.status !== 0) failed.push({ name, lines: shorten(name, `${r.stdout}\n${r.stderr}`) });
  }
  if (failed.length) { console.log(report(failed)); process.exit(1); }
  const testFiles = steps.find(([n]) => n === 'Tests');
  const missing = existsSync(path.join(root, 'tests/node_modules')) ? '' : ' (ohne Typprüfung und ESLint: npm ci --prefix tests)';
  console.log(`vor-push: grün – ${files.length} geänderte Dateien, ${steps.length} Prüfungen, ${testFiles ? testFiles[1].length - 2 : 0} Testdateien, ${Math.round((Date.now() - started) / 1000)} s${missing}`);
}
