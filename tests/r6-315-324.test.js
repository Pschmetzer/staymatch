// R6-315 bis R6-324
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const read = f => fs.readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');

test('R6-315: Suchleiste bleibt am Handy angeheftet und löst sich nur bei offener Tastatur', () => {
  assert.ok(!/@media \(max-width:900px\)[^\n]*\.stickybar \{ position:static/.test(read('web/app.html')));
  const listeners = {}, classes = new Set();
  const vv = { height: 700, scale: 1, addEventListener: (k, f) => { listeners['vv' + k] = f; } };
  const sandbox = {
    window: { visualViewport: vv, StayMatchI18n: null }, innerHeight: 700, innerWidth: 390,
    document: { activeElement: null, querySelector: () => ({ classList: { toggle: (c, on) => { if (on) classes.add(c); else classes.delete(c); } } }) },
    addEventListener: (k, f) => { listeners[k] = f; },
  };
  const src = read('web/app-ui.js');
  vm.runInNewContext(src.slice(src.indexOf('// Angeheftete Suchleiste')), sandbox);
  sandbox.document.activeElement = { tagName: 'INPUT', type: 'search' };
  vv.height = 380; listeners.vvresize();
  assert.ok(classes.has('kb'), 'Tastatur offen');
  sandbox.document.activeElement = { tagName: 'INPUT', type: 'checkbox' }; listeners.focusin();
  assert.ok(!classes.has('kb'), 'ein Haken öffnet keine Tastatur');
});
