// Backlog 706–713, 724, 725 (Deploy Center): Panel, Plaketten und Unterkunftsseite, auf der synthetischen Seite (jsdom).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./helpers/dom.js');
const skip = !D.JSDOM && 'jsdom nicht installiert (npm install --prefix tests)';
test.after(D.closeAll);
const { makePage, chromeMock, searchBody, shadow, until } = D;
const panelOf = doc => until(() => shadow(doc, 'sm-search')?.querySelector('.box .item a.name') && shadow(doc, 'sm-search').querySelector('.box'));
const clickTarget = (w, a) => { a.addEventListener('click', e => e.preventDefault()); a.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true })); return a.target; };

test('706: ohne Einstellung öffnen Links neu, mit ihr Airbnb-Links im gleichen Tab', { skip }, async () => {
  for (const [settings, want] of [[undefined, '_blank'], [{ sameTab: true }, '_self']]) {
    const { doc, w } = makePage({ body: searchBody(), chrome: chromeMock(settings ? { settings } : {}) });
    const box = await panelOf(doc);
    assert.equal(clickTarget(w, box.querySelector('.item a.name')), want);
    // Links, die Airbnb verlassen, öffnen immer neu
    const out = [...box.querySelectorAll('a')].find(a => !a.href.startsWith(w.location.origin));
    assert.equal(clickTarget(w, out), '_blank');
  }
});

test('706: Alt+Shift+1 öffnet im gewählten Tab', { skip }, async () => {
  const { doc, w, api } = makePage({ body: searchBody(), chrome: chromeMock({ settings: { sameTab: true } }) });
  await panelOf(doc);
  let got; w.open = (url, target) => { got = target; };
  api.onKey(new w.KeyboardEvent('keydown', { code: 'Digit1', altKey: true, shiftKey: true }));
  assert.equal(got, '_self');
});

const badgesOf = doc => until(() => { const b = [...doc.querySelectorAll('[data-staymatch-badge]')]; return b.length >= 4 && b; });
const whyOf = (w, b) => { const host = b.parentElement.querySelector('[data-staymatch-why]'); return host && w.__STAYMATCH_TEST__.whyRoot(host); };

test('707: Klick und Enter klappen die Begründung an der Karte auf, Escape und zweiter Klick schließen', { skip }, async () => {
  const { doc, w } = makePage({ body: searchBody() });
  const [a, b] = await badgesOf(doc);
  assert.equal(a.getAttribute('aria-expanded'), 'false');
  a.click();
  const root = whyOf(w, a);
  assert.match(root.textContent, /Warum diese Wertung/);
  assert.ok(root.querySelectorAll('li').length, 'Gründe fehlen');
  assert.equal(a.getAttribute('aria-expanded'), 'true');
  assert.equal(a.children.length, 0, 'Plakette selbst bleibt reiner Text');
  root.querySelector('.why').onkeydown(new w.KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
  assert.equal(whyOf(w, a), null);
  b.onkeydown(new w.KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
  assert.ok(whyOf(w, b));
  b.click();
  assert.equal(whyOf(w, b), null);
});

test('708: die Top 3 tragen #1 bis #3 auf der Plakette, die anderen nicht; im Screenshot-Modus keine', { skip }, async () => {
  const { doc } = makePage({ body: searchBody() });
  const all = await badgesOf(doc);
  assert.deepEqual(all.map(b => b.textContent.match(/^#(\d) /)?.[1]).filter(Boolean).sort(), ['1', '2', '3']);
  for (const b of all) assert.equal(!!b.dataset.top, /^#/.test(b.textContent));
  assert.match(all.find(b => b.dataset.top === '1').getAttribute('aria-label'), /^Platz 1\. /);
  const shot = makePage({ body: searchBody(), chrome: chromeMock({ settings: { scoreOnly: true } }) });
  for (const b of await badgesOf(shot.doc)) assert.match(b.textContent, /^\d+$/);
});

test('709: Wert und Wort im Panel tragen dieselbe Farbe wie die Plakette der Unterkunft', { skip }, async () => {
  const { doc } = makePage({ body: searchBody() });
  const box = await panelOf(doc);
  const all = await badgesOf(doc);
  for (const item of box.querySelectorAll('.item.hotel')) {
    const id = item.querySelector('a.name').getAttribute('href').match(/rooms\/(\d+)/)[1];
    const badge = all.find(b => b.parentElement.querySelector(`a[href*="/rooms/${id}"]`));
    // die Plakette wird per badge.css gefärbt (IDEEN 541): Farbe ihrer Stufe dort nachschlagen
    const css = D.src('badge.css');
    const rule = new RegExp(`\\[data-level="${badge.dataset.level}"\\] \\{ background: (#\\w{6})`).exec(css) || /\n  background: (#\w{6})/.exec(css);
    const probe = doc.createElement('i'); probe.style.background = rule[1];
    assert.equal(item.querySelector('.score').style.background, probe.style.background);
    assert.equal(item.querySelector('.level').style.background, probe.style.background);
  }
});

const TRIP = { savedAt: 1, city: 'Barcelona', people: ['a', 'b', 'c', 'd', 'e'], nights: 4, budget: 2400, checkin: '2026-05-01', areas: [{ name: 'Gràcia', lat: 41.4, lon: 2.16, total: 82, min: 70 }] };

test('711: Panel nennt die geltende Reise; „ignorieren“ nimmt Budget und Viertel heraus und lässt sich zurücknehmen', { skip }, async () => {
  const chrome = chromeMock({ trip: TRIP });
  const { doc } = makePage({ body: searchBody(), chrome });
  await panelOf(doc);
  const line = () => shadow(doc, 'sm-search').querySelector('.trip-line');
  assert.match(line().textContent, /^Reise: Barcelona, 5 Personen, vom 01\.05\./);
  assert.match(shadow(doc, 'sm-search').textContent, /vom Zentrum von Gràcia/);
  line().querySelector('button').click();
  await until(() => /^Ignoriert/.test(line()?.textContent || ''));
  assert.match(line().textContent, /^Ignoriert: Barcelona/);
  assert.doesNotMatch(shadow(doc, 'sm-search').textContent, /vom Zentrum von Gràcia|des Budgets/);
  assert.ok(chrome.data.trip, 'die Reise selbst bleibt gespeichert');
  assert.ok(chrome.data.tripIgnored);
  line().querySelector('button').click();
  await until(() => /^Reise:/.test(line()?.textContent || ''));
  assert.equal('tripIgnored' in chrome.data, false);
});

test('712: mehr als 1,5 km von jedem Viertel: Hinweis; darunter oder ohne Koordinaten: keiner', { skip }, async () => {
  const R = require('../extension/rank.js') && globalThis.StayMatchRank;
  const areas = [{ name: 'Gràcia', lat: 41.4, lon: 2.16, total: 80 }];
  assert.equal(R.outsideAreas({ lat: 41.4135, lon: 2.16 }, areas), true); // rund 1,5 km und mehr
  assert.equal(R.outsideAreas({ lat: 41.413, lon: 2.16 }, areas), false);
  assert.equal(R.outsideAreas({ lat: null, lon: null }, areas), false);
  assert.equal(R.outsideAreas({ lat: 41.5, lon: 2.16 }, [{ name: 'ohne Lage', total: 80 }]), false);
  const cards = [{ id: '111', price: 600, rating: '4.9', count: 90 }, { id: '222', price: 450, rating: '4.8', count: 80, lat: 41.44 }];
  const { doc } = makePage({ body: searchBody(cards), chrome: chromeMock({ trip: TRIP }) });
  const box = await panelOf(doc);
  const hint = id => [...box.querySelectorAll('.item.hotel')].find(i => i.querySelector(`a[href*="/rooms/${id}"]`)).querySelector('.outside-areas')?.textContent;
  assert.match(hint('222'), /^Außerhalb der bewerteten Viertel/);
  assert.equal(hint('111'), undefined);
});

test('713: Airbnb-Seite meldet sich, der Hintergrund färbt genau diesen Tab; Standard ist grau', { skip }, async () => {
  const fs = require('node:fs'), path = require('node:path');
  const sent = [];
  const chrome = chromeMock();
  chrome.runtime.sendMessage = async m => { sent.push(m.type); };
  const { doc } = makePage({ body: searchBody(), chrome });
  await panelOf(doc);
  assert.ok(sent.includes('sm-airbnb'));
  const icons = JSON.parse(D.src('manifest.json')).action.default_icon;
  for (const f of Object.values(icons)) { assert.match(f, /-grau\.png$/); assert.ok(fs.existsSync(path.join(D.EXT, f))); }
  let onMessage; const set = [];
  const any = () => ({ addListener() {} });
  const bg = { chrome: { storage: { local: { get: async () => ({}), set: async () => {} }, onChanged: any() }, action: { setIcon: async o => set.push(o), setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {}, setTitle: async () => {} },
    runtime: { id: 'x', onStartup: any(), onInstalled: any(), onMessage: { addListener: f => { onMessage = f; } } } } };
  const vm = require('node:vm'), ctx = vm.createContext({ ...bg, console });
  ctx.self = ctx;
  ctx.importScripts = (...files) => files.forEach(f => vm.runInContext(D.src(f), ctx));
  vm.runInContext(D.src('background.js'), ctx);
  onMessage({ type: 'sm-airbnb' }, { id: 'x', tab: { id: 7 } });
  onMessage({ type: 'sm-airbnb' }, { id: 'fremd', tab: { id: 8 } });
  assert.deepEqual(set.map(o => o.tabId), [7]);
  for (const f of Object.values(set[0].path)) assert.ok(fs.existsSync(path.join(D.EXT, f)));
});

const ROOM_URL = 'https://www.airbnb.de/rooms/12345678?checkin=2026-05-01&checkout=2026-05-05&adults=4';
const roomBody = `<main><script type="application/ld+json">{"name":"Loft"}</script><div data-testid="book-it-default">100 € pro Nacht</div>
  <div data-section-id="REVIEWS_DEFAULT"><div role="list"><div role="listitem">Sehr sauber und gemütlich.</div><div role="listitem">Nachts war es sehr laut.</div><div role="listitem">Die Straße ist laut.</div></div></div></main>`;
const roomOf = doc => until(() => shadow(doc, 'sm-room')?.querySelector('button.kw') && shadow(doc, 'sm-room'));

test('724: ein Stichwort springt zur passenden Bewertung, weitere Klicks zur nächsten', { skip }, async () => {
  const { doc, w } = makePage({ body: roomBody, url: ROOM_URL });
  const root = await roomOf(doc);
  const seen = [];
  w.HTMLElement.prototype.scrollIntoView = function () { seen.push(this.textContent); };
  const loud = [...root.querySelectorAll('button.kw')].find(b => /laut/.test(b.textContent));
  loud.click(); loud.click(); loud.click();
  assert.deepEqual(seen, ['Nachts war es sehr laut.', 'Die Straße ist laut.', 'Nachts war es sehr laut.']);
  assert.equal(doc.activeElement.textContent, 'Nachts war es sehr laut.');
  assert.match(root.querySelector('[role="status"].sr:last-of-type, span.sr[role="status"]').textContent + root.textContent, /Bewertung 1 von 2/);
  for (const el of doc.querySelectorAll('[role="listitem"]')) el.remove();
  loud.click();
  assert.match(root.textContent, /nicht auf der Seite/);
});

test('725: Fragen an den Gastgeber aus fehlenden Angaben, nur zum Kopieren', { skip }, async () => {
  const { doc, w } = makePage({ body: roomBody, url: ROOM_URL });
  let copied, sent = 0;
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async t => { copied = t; } }, configurable: true });
  w.fetch = () => { sent++; };
  const root = await roomOf(doc);
  const box = root.querySelector('details[data-key="ask"]');
  assert.match(box.textContent, /Gibt es einen Aufzug\?/);
  assert.match(box.textContent, /Wie viele echte Betten/);
  box.querySelector('button').click();
  await until(() => copied);
  assert.match(copied, /^- Gibt es einen Aufzug\?\n- /);
  assert.equal(sent, 0);
  const full = makePage({ url: ROOM_URL, body: roomBody.replace('</main>', '<div data-section-id="DESCRIPTION_DEFAULT">Mit Aufzug ins Haus.</div></main>') });
  assert.doesNotMatch((await roomOf(full.doc)).querySelector('details[data-key="ask"]').textContent, /Aufzug/);
});
