// Nr. 197: Overlay auf Airbnb an/aus.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

const badges = doc => doc.querySelectorAll('[data-staymatch-badge]').length;

test('Overlay aus: weder Panel noch Punkte; wieder an: beides da', { skip }, async () => {
  const chrome = D.chromeMock({ settings: { overlayOff: true } });
  const { doc, chrome: c } = D.makePage({ body: D.searchBody(), chrome });
  await D.until(() => c.data.lastSearch);
  await D.sleep(50);
  assert.equal(doc.getElementById('sm-search'), null);
  assert.equal(badges(doc), 0);
  await c.storage.local.set({ settings: {} });
  await D.until(() => doc.getElementById('sm-search') && badges(doc));
  assert.ok(doc.getElementById('sm-search'));
  assert.ok(badges(doc) > 0);
  await c.storage.local.set({ settings: { overlayOff: true } });
  await D.until(() => !doc.getElementById('sm-search') && !badges(doc));
  assert.equal(doc.getElementById('sm-search'), null);
  assert.equal(badges(doc), 0);
});
