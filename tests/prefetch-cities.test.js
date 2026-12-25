// R6-470: prefetch-cities.mjs lässt sich importieren, ohne etwas zu holen oder zu schreiben.
const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../scripts/prefetch-cities.mjs');

test('Import startet keinen Abruf; slug, mergeIndex und rowsProblem', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', () => { throw new Error('kein Netz im Test'); });
  const P = await load();
  assert.equal(fetchMock.mock.callCount(), 0);
  assert.equal(P.slug('Málaga'), 'malaga');
  assert.equal(P.slug('San Sebastián'), 'san-sebastian');
  assert.deepEqual(P.mergeIndex({ alt: 'x.json' }, 'rom', ['rom', 'rome'], 'Roma'), { alt: 'x.json', rom: 'rom.json', rome: 'rom.json', roma: 'rom.json' });
  const { MIN_ROWS, MIN_SHARE } = await import('../scripts/city-data.mjs');
  assert.match(P.rowsProblem(MIN_ROWS - 1, 0), /Minimum/);
  assert.equal(P.rowsProblem(MIN_ROWS, undefined), null);
  const old = 10000, few = Math.floor(old * MIN_SHARE) - 1;
  assert.match(P.rowsProblem(few, old), /--force/);
  assert.equal(P.rowsProblem(few, old, { force: true }), null);
  assert.equal(P.rowsProblem(few, old, { reprocess: true }), null);
});
