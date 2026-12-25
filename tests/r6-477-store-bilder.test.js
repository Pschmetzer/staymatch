// R6-477: Die Store-Bilder liegen im Repo, in den verlangten Maßen und ohne Alphakanal (der Store verlangt 24-Bit-PNG).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SIZES = { 'screenshot-1-suche': [1280, 800], 'screenshot-2-popup': [1280, 800], 'screenshot-3-viertel': [1280, 800], 'tile-440x280': [440, 280], 'tile-1400x560': [1400, 560] };

for (const lang of ['de', 'en']) {
  test(`store/${lang}: alle Bilder mit richtigen Maßen`, () => {
    for (const [name, [w, h]] of Object.entries(SIZES)) {
      const png = fs.readFileSync(path.join(__dirname, '..', 'store', lang, `${name}.png`));
      assert.equal(png.toString('latin1', 1, 4), 'PNG', name);
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [w, h], name);
      assert.equal(png[25], 2, `${name}: Farbtyp RGB ohne Alpha erwartet`);
    }
  });
}
