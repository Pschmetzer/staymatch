// Lokaler Server für web/ auf http://localhost:8765. Setzt dieselben Header wie web/vercel.json (auch die CSP je Route),
// damit Verstöße schon lokal auffallen. Keine Abhängigkeiten, nur Node.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// ROOT=dist prüft den Build mit denselben Headern (Standard: web/)
const ROOT = process.env.ROOT ? resolve(process.env.ROOT) + '/' : fileURLToPath(new URL('../web/', import.meta.url));
const PORT = +process.env.PORT || 8765;
// Nur dieser Rechner (nicht das ganze WLAN). Für Tests am Handy: HOST=0.0.0.0 npm run dev
const HOST = process.env.HOST || '127.0.0.1';
const cfg = JSON.parse(await readFile(join(ROOT, 'vercel.json'), 'utf8'));
// Alle passenden Regeln in Reihenfolge anwenden (wie Vercel). Cache-Control nur unter /data/; sonst bleibt es lokal weg,
// damit Änderungen am Code sofort sichtbar sind
// Regeln mit `has` gelten nur für bestimmte Hosts, lokal also nie
const rules = cfg.headers.filter((r) => !r.has).map((r) => ({ re: new RegExp(`^${r.source}$`), headers: r.headers }));
const headersFor = (p) => Object.fromEntries(rules.filter((r) => r.re.test(p))
  .flatMap((r) => r.headers.filter((h) => h.key !== 'Cache-Control' || p.startsWith('/data/')).map((h) => [h.key, h.value])));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.zip': 'application/zip', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4' };

createServer(async (req, res) => {
  let path;
  let globalHeaders = headersFor('/');
  try {
    path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    globalHeaders = headersFor(path.replace(/\\/g, '/'));
  } catch {
    // kaputte %-Kodierung: 400 statt Absturz des Servers
    res.writeHead(400, { ...globalHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Ungültige Adresse');
    return;
  }
  // wie Vercel (cleanUrls, trailingSlash:false): /app.html und /en/ leiten mit 308 auf /app und /en (R6-469)
  const raw = req.url.split('?')[0];
  let clean = raw.replace(/^[/\\]+/, '/'); // nie „//fremde.seite“ als Location
  if (cfg.cleanUrls) clean = clean.replace(/\/index(\.html)?$/, '/').replace(/\.html$/, '');
  if (cfg.trailingSlash === false) clean = clean.replace(/(?!^)\/+$/, '');
  if (clean !== raw) {
    res.writeHead(308, { ...globalHeaders, Location: clean + req.url.slice(raw.length) });
    res.end();
    return;
  }
  let file = join(ROOT, path);
  try {
    // Ordner ohne index.html (web/en/ neben web/en.html): wie cleanUrls auf <name>.html ausweichen
    if ((await stat(file)).isDirectory()) file = await stat(join(file, 'index.html')).then(() => join(file, 'index.html'), () => file.replace(/[\\/]$/, '') + '.html');
  } catch {
    file = extname(file) ? file : file + '.html'; // cleanUrls
  }
  try {
    const body = await readFile(file);
    // Content-Type aus vercel.json (z. B. /.well-known, Manifest) geht vor der Endung
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', ...globalHeaders });
    res.end(body);
  } catch {
    const body = await readFile(join(ROOT, '404.html')).catch(() => 'Nicht gefunden');
    res.writeHead(404, { ...globalHeaders, 'Content-Type': 'text/html; charset=utf-8' });
    res.end(body);
  }
}).listen(PORT, HOST, () => console.log(`StayMatch: http://localhost:${PORT}${HOST === '127.0.0.1' ? '' : ` (auch über ${HOST})`}`));
