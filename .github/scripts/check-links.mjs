// Prüft Links in den Markdown-Dateien (Wurzelordner und web/), in den Lizenzen unter web/vendor und alle href/src in web/**/*.html.
// Immer: relative Dateien und #Anker. Mit --online zusätzlich externe Links (nur 404/410 zählen als Fehler).
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const online = process.argv.includes('--online');
const walk = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : [])
  .flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`]));
const webFiles = walk('web');
const files = [...readdirSync('.').filter((f) => f.endsWith('.md')), ...webFiles.filter((f) => f.endsWith('.md') || /^web\/vendor\/.*\/LICENSE$/.test(f))];
const pages = webFiles.filter((f) => f.endsWith('.html'));
const redirects = new Set(existsSync('web/vercel.json') ? (JSON.parse(readFileSync('web/vercel.json', 'utf8')).redirects || []).map((r) => r.source) : []);
const OWN = /^https:\/\/(?:staymatch-tau\.vercel\.app|staymatch\.pro)(\/[^?#]*)?/;
const slug = (h) => h.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
const anchors = (file) => new Set([...readFileSync(file, 'utf8').matchAll(/^#{1,6}\s+(.+?)\s*#*$/gm)].map((m) => slug(m[1].replace(/[`*_]/g, ''))));
const errors = [];
const external = new Map();

for (const f of files) {
  const text = readFileSync(f, 'utf8').replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  const urls = [...text.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map((m) => m[1]);
  urls.push(...[...text.matchAll(/(?<![("<])\bhttps?:\/\/[^\s<>)\]]+/g)].map((m) => m[0].replace(/[.,;:]+$/, '')));
  for (const u of urls) {
    if (/^https?:\/\//.test(u)) {
      // Eigene Website: gegen web/ prüfen (neue Seiten sind vor dem Deploy noch nicht live; cleanUrls: /x → web/x.html)
      const own = OWN.exec(u);
      if (own) {
        const p = (own[1] || '/').replace(/\/$/, '') || '/index';
        if (p.endsWith('.zip')) continue; // Zip entsteht erst beim Build (siehe .gitignore)
        if (![`web${p}`, `web${p}.html`, `web${p}/index.html`].some((x) => existsSync(x))) errors.push(`${f}: Seite fehlt in web/: ${u}`);
      } else if (!/^https?:\/\/(localhost|127\.0\.0\.1)/.test(u)) external.set(u, f);
    } else if (!/^(mailto:|tel:)/.test(u)) {
      const [path, hash] = u.split('#');
      const target = path ? resolve(dirname(f), decodeURIComponent(path)) : resolve(f);
      if (!existsSync(target)) errors.push(`${f}: Datei nicht gefunden: ${u}`);
      else if (hash && target.endsWith('.md') && !anchors(target).has(decodeURIComponent(hash).toLowerCase())) errors.push(`${f}: Anker nicht gefunden: ${u}`);
    }
  }
}

// HTML: jedes lokale href/src muss auf eine Datei in web/ zeigen (cleanUrls, Weiterleitungen aus vercel.json; das ZIP entsteht erst beim Build)
const isFile = (f) => existsSync(f) && statSync(f).isFile();
const ids = new Map();
const idsOf = (f) => ids.get(f) || ids.set(f, new Set([...readFileSync(f, 'utf8').matchAll(/\sid\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]))).get(f);
for (const f of pages) {
  const html = readFileSync(f, 'utf8').replace(/<!--[\s\S]*?-->|(<script\b(?:"[^"]*"|'[^']*'|[^'">])*>)[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi, (m, script) => script || '');
  for (const [, tag, attrs] of html.matchAll(/<([a-z][a-z0-9-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi)) {
    for (const [, , dq, sq] of attrs.matchAll(/\s(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      const u = (dq ?? sq).replace(/&amp;/g, '&');
      const own = OWN.exec(u);
      if (!own && /^(https?:)?\/\//i.test(u)) {
        // Airbnb-Suchlinks (hunderte auf den Stadtseiten) antworten automatischen Abrufen nicht: nicht prüfen
        if (tag.toLowerCase() === 'a' && u.startsWith('http') && !/^https:\/\/(www\.)?airbnb\./.test(u)) external.set(u, f);
        continue;
      }
      if (!u || (!own && /^[a-z][a-z0-9+.-]*:/i.test(u))) continue;
      const [ref, hash] = (own ? own[1] || '/' : u).split('#');
      const path = ref.split('?')[0];
      if (redirects.has(path) || /(^|\/)staymatch-plugin\.zip(\.sha256)?$/.test(path)) continue;
      const base = path.startsWith('/') ? `web${path}` : path ? join(dirname(f), path) : f;
      const clean = base.replace(/\/$/, '');
      const target = [clean, `${clean}.html`, `${clean}/index.html`].find(isFile);
      if (!target) errors.push(`${f}: Ziel fehlt: ${u}`);
      else if (hash && !own && target.endsWith('.html') && !idsOf(target).has(hash)) errors.push(`${f}: Anker nicht gefunden: ${u}`);
    }
  }
}

if (online) {
  const probe = async (url, method) => fetch(url, { method, redirect: 'follow', signal: AbortSignal.timeout(15_000), headers: { 'user-agent': 'staymatch-linkcheck' } });
  for (const [url, file] of external) {
    let status = 0;
    for (let i = 0; i < 2 && !status; i++) {
      try {
        let r = await probe(url, 'HEAD');
        if (r.status >= 400) r = await probe(url, 'GET');
        status = r.status;
      } catch { /* zweiter Versuch */ }
    }
    if (status === 404 || status === 410) errors.push(`${file}: toter Link (${status}): ${url}`);
    else if (!status || status >= 400) console.warn(`Warnung: ${url} nicht prüfbar (${status || 'keine Antwort'})`);
  }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`Links ok (${files.length + pages.length} Dateien, ${external.size} externe${online ? ' geprüft' : ' nicht geprüft'})`);
