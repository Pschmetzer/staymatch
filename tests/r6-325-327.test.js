// R6-325 bis R6-327: wieder online, gespeicherte Städte, Maßstab (app-more.js).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, hasDom, web } = require('./helpers/app-dom.js');

const dom = { skip: !hasDom && 'jsdom fehlt' };
const boot = opt => { const w = bootApp(opt); for (const f of ['app-extra.js', 'gruppe.js', 'insights.js', 'app-more.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8') + `\n//# sourceURL=${f}`); return w; };

test('R6-325: wieder online nach „Du bist offline“ bietet die Suche an, sonst nichts', dom, () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  const online = () => w.dispatchEvent(new w.Event('online'));
  $('status').textContent = 'Stadt nicht gefunden'; $('retry').hidden = false; online();
  assert.equal($('status').textContent, 'Stadt nicht gefunden');
  $('status').textContent = 'Fehler: Du bist offline. Internet prüfen und nochmal versuchen.'; online();
  assert.match($('status').textContent, /wieder online/);
  assert.equal($('retry').hidden, false);
  w.close();
});
