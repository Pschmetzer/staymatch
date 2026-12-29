// Gruppenrunde (IDEEN 791, 792, 805, 806, 808): web/app-runde.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const H = require('./helpers/app-dom.js');
const skip = !H.hasDom && 'jsdom nicht installiert (npm ci --prefix tests)';

const TWO = [{ name: 'Ana', type: 'party' }, { name: 'Ben', type: 'chill' }];
const boot = (opt = {}) => {
  const w = H.bootApp({ storage: { sm_people: TWO }, ...opt });
  w.confirm = () => true;
  w.eval(fs.readFileSync(path.join(H.web, 'app-runde.js'), 'utf8') + '\n//# sourceURL=app-runde.js');
  return w;
};

test('Joker: jede Person streicht genau einmal, das Viertel verschwindet und bleibt weg', { skip }, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  await H.search(w, 'Barcelona');
  const names = () => w.SMApp.view().ranked.map(a => a.name), first = names()[0];
  $('jokerBox').querySelector('[data-joker="0"]').click();
  await H.until(() => !names().includes(first));
  assert.match($('jokerBox').textContent, new RegExp(`Ana: Joker gespielt, ${first}`));
  assert.equal($('jokerBox').querySelector('[data-joker="0"]'), null);
  assert.ok($('jokerBox').querySelector('[data-joker="1"]'));
  // „Nicht interessiert“ zurücknehmen hebt den Joker nicht auf
  w.localStorage.setItem('sm_hidden', '{}');
  w.SMApp.rescore();
  await H.until(() => Object.values(JSON.parse(w.localStorage.getItem('sm_hidden'))).flat().length === 1);
  await H.until(() => !names().includes(first));
  assert.deepEqual(w.errors, []);
  w.close();
});

test('Joker: Regeln und Kurzform für den Link', () => {
  const w = boot();
  const api = w.SMRunde.api;
  assert.equal(api.canJoker({}, 'Ana', 2), true);
  assert.equal(api.canJoker({ Ana: 'x' }, 'Ana', 2), false);
  assert.equal(api.canJoker({ Ana: 'x', Ben: 'y' }, 'Umbenannt', 2), false);
  assert.deepEqual(JSON.parse(JSON.stringify(api.packJokers({ Ben: 'k' }, ['Ana', 'Ben']))), [[1, 'k']]);
  assert.deepEqual({ ...api.unpackJokers([[1, 'k'], [7, 'z'], ['x', 1], null], ['Person 1', 'Person 2']) }, { 'Person 2': 'k' });
  w.close();
});

test('Frist: steht im Teilen-Link, wer ihn öffnet, sieht den Countdown und die Joker', { skip }, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  await H.search(w, 'Barcelona');
  const day = new w.Date(w.Date.now() + 5 * 864e5).toISOString().slice(0, 10);
  $('dlDate').value = day;
  $('dlDate').onchange();
  assert.match($('dlBanner').textContent, /Bitte bis .* eintragen: noch [45] Tage\./);
  const first = w.SMApp.view().ranked[0].name;
  $('jokerBox').querySelector('[data-joker="0"]').click();
  await H.until(() => !w.SMApp.view().ranked.some(a => a.name === first));
  const hash = await w.StayMatch.shareLink({ ...w.SMApp.formState(), people: w.SMApp.people(), wishes: [], fairness: 0.6 });
  assert.match(hash, new RegExp(`&f=${day}&j=`));
  assert.ok(await w.StayMatch.shareRead(hash), 'der Link bleibt lesbar');
  w.close();

  const guest = boot({ storage: {}, url: 'http://localhost/app#t=' + hash });
  const g = id => guest.document.getElementById(id);
  await H.until(() => guest.SMApp.view() && /Joker gespielt/.test(g('jokerBox').textContent));
  assert.match(g('dlBanner').textContent, /noch [45] Tage/);
  await H.until(() => !guest.SMApp.view().ranked.some(a => a.name === first));
  assert.deepEqual(guest.errors, []);
  guest.close();
});

// gruppe.js vor app-runde.js, wie in app.html
const bootWish = (opt = {}) => {
  const w = H.bootApp({ storage: { sm_people: TWO }, ...opt });
  for (const f of ['gruppe.js', 'app-runde.js']) w.eval(fs.readFileSync(path.join(H.web, f), 'utf8') + `\n//# sourceURL=${f}`);
  return w;
};

test('Frist: steht auch im Wunsch-Link, wer ihn öffnet, sieht den Countdown', { skip }, async () => {
  const w = bootWish(), $ = id => w.document.getElementById(id);
  const day = new w.Date(w.Date.now() + 5 * 864e5).toISOString().slice(0, 10);
  $('dlDate').value = day;
  $('dlDate').onchange();
  await $('grpCopy').onclick();
  const url = $('grpUrl').value;
  assert.match(url, new RegExp(`#p=[\\w-]+&f=${day}$`));
  w.close();

  // beim Laden (gruppe.js läuft vor app-runde.js) und bei einem später geöffneten Link
  const guest = bootWish({ storage: {}, url: 'http://localhost/app' + url.slice(url.indexOf('#')) });
  const later = bootWish({ storage: {} });
  later.location.hash = url.slice(url.indexOf('#'));
  for (const g of [guest, later]) {
    await H.until(() => /noch [45] Tage/.test(g.document.getElementById('dlBanner').textContent));
    assert.equal(g.location.hash, '');
    assert.deepEqual(g.errors, []);
    g.close();
  }
});

test('Frist: kaputter Anhang wird ignoriert, abgelaufene Frist wird gesagt', () => {
  const w = boot({ storage: { sm_people: TWO, sm_deadline: { d: '2001-01-05', c: null } } });
  const api = w.SMRunde.api;
  assert.deepEqual(JSON.parse(JSON.stringify(api.readExtra('#t=x&f=morgen&j=%7Bkaputt'))), { date: '', jokers: [] });
  assert.equal(api.daysLeft('2026-01-02', '2026-01-01'), 1);
  assert.match(w.document.getElementById('dlBanner').textContent, /abgelaufen/);
  w.close();
});

// jsdom hat kein Canvas: ein Stift, der die Texte mitschreibt
const fakeCanvas = w => {
  const texts = [];
  w.HTMLCanvasElement.prototype.getContext = () => new Proxy({ fillText: s => texts.push(s) }, { get: (o, k) => k in o ? o[k] : () => {}, set: () => true });
  w.HTMLCanvasElement.prototype.toBlob = cb => cb(new w.Blob(['png'], { type: 'image/png' }));
  return texts;
};

test('Wer passt wohin: jede Person mit eigenem Lieblingsviertel im Bild, ohne Namen auf Wunsch', { skip }, async () => {
  const w = boot(), $ = id => w.document.getElementById(id), texts = fakeCanvas(w), shared = [];
  w.navigator.canShare = () => true;
  w.navigator.share = async d => shared.push(d);
  await H.search(w, 'Barcelona');
  const v = w.SMApp.view();
  for (let j = 0; j < 2; j++) {
    const top = Math.max(...v.okAreas.map(a => a.group.scores[j]));
    assert.match($('fitList').children[j].textContent, new RegExp(`\\(${top}/100\\)`));
  }
  $('fitShare').click();
  await H.until(() => shared.length);
  assert.ok(texts.includes('Ana') && texts.includes('Ben'));
  assert.equal(shared[0].files.length, 1);
  texts.length = 0;
  $('shareAnon').checked = true;
  $('fitShare').click();
  assert.ok(texts.includes('Person 1') && !texts.includes('Ana'));
  assert.deepEqual(w.errors, []);
  w.close();
});

test('Playlist: Such-Link passt zur stärksten Kategorie des Viertels, ohne Stadt und Namen', { skip }, async () => {
  const w = boot(), $ = id => w.document.getElementById(id);
  assert.equal(w.SMRunde.api.mood({ party: 0.9, chill: 0.2 }), 'party');
  assert.equal(w.SMRunde.api.mood({}), 'chill');
  await H.search(w, 'Barcelona');
  const a = w.SMApp.view().ranked[0];
  assert.equal($('plLink').href, w.SMRunde.api.playlistUrl(w.SMRunde.api.mood(a.norm)));
  assert.match($('plLink').href, /^https:\/\/open\.spotify\.com\/search\/[a-z%0-9]+\/playlists$/i);
  assert.equal($('plLink').rel, 'noopener noreferrer');
  w.close();
});

test('Sticker: je Typ der Gruppe ein PNG, oder alle Typen', { skip }, async () => {
  const w = boot(), $ = id => w.document.getElementById(id), texts = fakeCanvas(w), shared = [];
  w.navigator.canShare = () => true;
  w.navigator.share = async d => shared.push(d.files.map(f => f.name));
  $('stGroup').click();
  await H.until(() => shared.length === 1);
  assert.deepEqual([...shared[0]], ['staymatch-sticker-Party.png', 'staymatch-sticker-Chill.png']);
  assert.ok(texts.includes('🎉') && texts.includes('Party'));
  $('stAll').click();
  await H.until(() => shared.length === 2);
  assert.equal(shared[1].length, Object.keys(w.StayMatch.PRESETS).length);
  w.close();
});
