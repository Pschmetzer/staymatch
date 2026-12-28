// IDEEN 418: Panel folgt im Modus „automatisch“ einer dunklen Seite.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
const { makePage, chromeMock, searchBody, shadow, until } = D;
test.after(D.closeAll);

const box = async (style, settings = {}) => {
  const { doc } = makePage({ body: `<style>body{${style}}</style>${searchBody()}`, chrome: chromeMock({ settings }) });
  await until(() => shadow(doc, 'sm-search')?.querySelector('.box .item'));
  return shadow(doc, 'sm-search').querySelector('.box').classList;
};

test('dunkle Seite macht das Panel dunkel, helle und durchsichtige nicht, „hell“ gewinnt', { skip }, async () => {
  assert.equal((await box('background-color: rgb(18, 18, 20)')).contains('dark'), true);
  assert.equal((await box('background-color: rgb(255, 255, 255)')).contains('dark'), false);
  assert.equal((await box('')).contains('dark'), false);
  assert.equal((await box('background-color: rgb(18, 18, 20)', { theme: 'light' })).contains('dark'), false);
});
