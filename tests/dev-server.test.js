// scripts/dev-server.mjs: kaputte URL → 400 statt Absturz, Server lauscht nur lokal
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const get = (port, p) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port, path: p }, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); }).on('error', reject);
});

test('dev-server: %-Fehler in der Adresse gibt 400, Server läuft weiter', async (t) => {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const env = { ...process.env, PORT: String(port) };
  delete env.HOST;
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'scripts', 'dev-server.mjs')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => srv.kill());
  const out = await new Promise((resolve, reject) => {
    srv.stdout.once('data', d => resolve(String(d)));
    srv.once('exit', c => reject(new Error('Server beendet: ' + c)));
  });
  assert.match(out, /localhost/);
  assert.equal(await get(port, '/%E0%A4%A'), 400);
  assert.equal(await get(port, '/'), 200, 'Server läuft nach der kaputten Adresse weiter');
  assert.equal(await get(port, '/en'), 200, '/en: web/en/ (Ordner) darf web/en.html nicht verdecken');
  assert.equal(await get(port, '/en/cities/berlin'), 200);
  assert.equal(srv.exitCode, null);
});

test('dev-server wie Vercel: 308 für .html und Schrägstrich, Bildtypen, Cache- und Content-Type aus vercel.json', async (t) => {
  const fs = require('node:fs');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'sm-dev-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.copyFileSync(path.join(__dirname, '..', 'web', 'vercel.json'), path.join(dir, 'vercel.json'));
  fs.mkdirSync(path.join(dir, 'data'));
  fs.mkdirSync(path.join(dir, '.well-known'));
  for (const f of ['app.html', 'a.webp', 'b.jpg', 'c.jpeg', 'data/x.json', 'data/index.json', '.well-known/security.txt']) fs.writeFileSync(path.join(dir, f), 'x');
  const port = 20000 + Math.floor(Math.random() * 20000);
  const env = { ...process.env, PORT: String(port), ROOT: dir };
  delete env.HOST;
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'scripts', 'dev-server.mjs')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => srv.kill());
  await new Promise((resolve, reject) => { srv.stdout.once('data', resolve); srv.once('exit', reject); });
  const head = p => new Promise((resolve, reject) => http.get({ host: '127.0.0.1', port, path: p }, res => { res.resume(); resolve({ status: res.statusCode, ...res.headers }); }).on('error', reject));

  for (const [from, to] of [['/app.html', '/app'], ['/app.html?c=Rom', '/app?c=Rom'], ['/app/', '/app'], ['/en/index.html', '/en'], ['//evil.example/', '/evil.example']]) {
    const r = await head(from);
    assert.deepEqual([r.status, r.location], [308, to], from);
  }
  assert.equal((await head('/app')).status, 200);
  for (const [p, type] of [['/a.webp', 'image/webp'], ['/b.jpg', 'image/jpeg'], ['/c.jpeg', 'image/jpeg']]) assert.equal((await head(p))['content-type'], type, p);
  assert.match((await head('/data/x.json'))['cache-control'], /max-age=86400/);
  assert.match((await head('/data/index.json'))['cache-control'], /must-revalidate/);
  assert.equal((await head('/app'))['cache-control'], undefined);
  assert.equal((await head('/.well-known/security.txt'))['content-type'], 'text/plain; charset=utf-8');
});
