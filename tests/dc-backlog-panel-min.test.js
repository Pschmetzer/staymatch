// Backlog IDEEN 560 [dc-task:1071827982]: das Unterkunfts-Panel liest den gemerkten Minimiert-Zustand (min:sm-room).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const { makePage, chromeMock, shadow, until } = D;
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);

for (const min of [true, false]) test(`Unterkunftsseite: min:sm-room=${min} wird beim Aufbau gelesen`, { skip }, async () => {
  const { doc } = makePage({
    url: 'https://www.airbnb.de/rooms/111', chrome: chromeMock({ 'min:sm-room': min }),
    body: '<h1>Helle Wohnung</h1><div>4,92 (210)</div><div data-testid="book-it-default">120 € Nacht</div>',
  });
  const box = await until(() => shadow(doc, 'sm-room')?.querySelector('.box'));
  assert.ok(box, 'Panel fehlt');
  assert.equal(box.classList.contains('min'), min);
});
