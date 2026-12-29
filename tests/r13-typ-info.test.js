// Viertel-Finder: Chrome-Tipp nicht in der Wartezeit, Kurzbeschreibung und Gewichte je Typ
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const web = path.join(__dirname, '..', 'web');
const app = fs.readFileSync(path.join(web, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(web, 'app.html'), 'utf8');
const SM = require(path.join(web, 'core.js'));

test('Chrome-Tipp steht nicht unter den Ladetipps und erscheint nur mit Ergebnissen', () => {
  const tips = /<ul id="ldTips"[^>]*>([\s\S]*?)<\/ul>/.exec(html)[1];
  assert.ok(!/Chrome/.test(tips));
  assert.match(app, /const extCheck = \(\) => \{\s*if \(document\.documentElement\.dataset\.staymatchExtension\) \{\s*if \(!state\.lastView\) return;/);
});

test('Jeder Typ hat eine Kurzbeschreibung (auch „Ruhig“) und ein Gewichte-Fenster', () => {
  const core = SM.StayMatchCore || globalThis.StayMatchCore || SM;
  const keys = Object.keys((core.PRESETS) || {});
  assert.ok(keys.length >= 9, 'PRESETS gefunden');
  const td = /const TYPE_D = \{([\s\S]*?)\};\n/.exec(app)[1];
  for (const k of [...keys, 'quiet']) assert.match(td, new RegExp(`\\b${k}: t\\(`), `Beschreibung für ${k}`);
  assert.match(app, /function typeInfo\(/);
  assert.match(app, /aria-expanded="\$\{open\}" aria-controls="why-/);
});
