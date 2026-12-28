// R6-504: scripts/dev-server.mjs liefert die Header aus web/vercel.json (CSP, Referrer-Policy …) und 404.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.join(__dirname, '..');
const vercel = JSON.parse(fs.readFileSync(path.join(root, 'web', 'vercel.json'), 'utf8'));
// Was Vercel für den Pfad setzen würde (spätere Regel gewinnt; Host-Regeln mit `has` gelten lokal nie). Cache-Control und Content-Type behandelt der dev-server anders.
const expected = (p) => Object.fromEntries(vercel.headers.filter((r) => !r.has && new RegExp(`^${r.source}$`).test(p))
  .flatMap((r) => r.headers).filter((h) => !['Cache-Control', 'Content-Type'].includes(h.key)).map((h) => [h.key.toLowerCase(), h.value]));
const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer().on('error', reject).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

test('dev-server: Header wie vercel.json auf jeder Route, auch bei 404', async (t) => {
  const port = await freePort();
  const env = { ...process.env, PORT: String(port) };
  delete env.HOST;
  delete env.ROOT;
  const srv = spawn(process.execPath, [path.join(root, 'scripts', 'dev-server.mjs')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => srv.kill());
  await new Promise((resolve, reject) => { srv.stdout.once('data', resolve); srv.once('exit', (c) => reject(new Error('Server beendet: ' + c))); });
  const get = (p) => new Promise((resolve, reject) => http.get({ host: '127.0.0.1', port, path: p }, (res) => { res.resume(); res.on('end', () => resolve(res)); }).on('error', reject));

  for (const [p, status] of [['/', 200], ['/en', 200], ['/app', 200], ['/en/app', 200], ['/widget', 200], ['/datenschutz', 200], ['/staedte/rom', 200],
    ['/data/rom.json', 200], ['/home-page.js', 200], ['/gibt-es-nicht', 404], ['/staedte/atlantis', 404], ['/media/fehlt.jpg', 404]]) {
    const res = await get(p);
    assert.equal(res.statusCode, status, p);
    const want = expected(p);
    for (const key of ['content-security-policy', 'referrer-policy']) assert.ok(want[key], `${p}: vercel.json ohne ${key}`);
    assert.deepEqual(Object.fromEntries(Object.keys(want).map((k) => [k, res.headers[k]])), want, p);
    // und nichts Zusätzliches, das Vercel nicht setzen würde
    for (const k of ['content-security-policy', 'x-frame-options', 'cross-origin-opener-policy']) assert.equal(res.headers[k], want[k], `${p}: ${k}`);
  }
});
