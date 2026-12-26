// A20: Notizvorlagen auf der Unterkunftsseite.
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert';
test.after(D.closeAll);

test('Vorlage hängt eine Zeile an die Notiz an, nicht doppelt, und wird gespeichert', { skip }, async () => {
  const chrome = D.chromeMock({});
  const r = D.makePage({ body: '<main><script type="application/ld+json">{"name":"Loft"}</script><div data-testid="book-it-default">100 € pro Nacht</div></main>', url: 'https://www.airbnb.de/rooms/12345?checkin=2026-05-01&checkout=2026-05-05', chrome });
  await D.until(() => D.shadow(r.doc, 'sm-room')?.querySelector('#sm-note'));
  const root = D.shadow(r.doc, 'sm-room'), note = root.querySelector('#sm-note');
  const group = root.querySelector('[aria-label="Notizvorlagen: an die Notiz anhängen"]');
  const btn = text => [...group.querySelectorAll('button')].find(b => b.textContent.includes(text));
  note.value = 'Schöner Balkon  ';
  btn('Lärm').click(); btn('Lärm').click(); btn('Gastgeber').click();
  assert.equal(note.value, 'Schöner Balkon\n⚠️ Lärm prüfen\n✉️ Gastgeber fragen');
  await D.until(() => chrome.data['l:12345']?.note === note.value);
  assert.equal(chrome.data['l:12345'].note, note.value);
});
