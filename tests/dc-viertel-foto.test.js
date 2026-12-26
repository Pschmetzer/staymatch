// Foto und Kurzbeschreibung je Viertel (web/app-wiki.js). Ohne Netz, fetch ist nachgestellt.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, search, until, tick, hasDom, web } = require('./helpers/app-dom.js');

const dom = { skip: !hasDom && 'jsdom fehlt (npm ci --prefix tests)' };
const wins = [];
test.after(() => wins.forEach(w => w.close()));
const json = body => ({ ok: true, status: 200, json: async () => body });
async function boot(net = () => undefined) {
  const w = bootApp({ fetch: async u => net(u) });
  wins.push(w);
  w.eval(fs.readFileSync(path.join(web, 'app-wiki.js'), 'utf8') + '\n//# sourceURL=app-wiki.js');
  await search(w, 'Barcelona');
  return w;
}
const HOSTS = /wikipedia|wikidata|wikimedia/;
const firstArea = w => w.SMApp.view().ranked[+w.document.querySelector('#results article').dataset.i];
const card = w => w.document.querySelector('#results article');
// Antwortet wie Wikipedia, Wikidata und Commons, mit einem Artikel am Ort des ersten Viertels
const fake = state => u => {
  if (!HOSTS.test(u)) return undefined;
  if (state.down) throw new TypeError('Failed to fetch');
  const q = new URL(u).searchParams;
  if (q.get('generator') === 'search') return json({ query: { pages: state.pages(u) } });
  if (q.get('action') === 'wbgetentities') return json({ entities: { Q1: { claims: { P18: [{ mainsnak: { datavalue: { value: 'Gasse.jpg' } } }] } } } });
  return json({ query: { pages: [{ imageinfo: [{ thumburl: 'https://upload.wikimedia.org/x/640px-Gasse.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Gasse.jpg',
    extmetadata: { Artist: { value: '<a href="//x">Ana &amp; Bo</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } } }] }] } });
};

test('nur ein Artikel mit passendem Namen in der Nähe zählt', dom, async () => {
  const w = await boot(), { pickPage, titleFits } = w.StayMatchWiki;
  assert.ok(titleFits('Gràcia (Barcelona)', 'Gracia', 'Barcelona'));
  assert.ok(titleFits('Berlin-Kreuzberg', 'Kreuzberg', 'Berlin'));
  assert.ok(!titleFits('Gràcia (Film)strand', 'Gràcia', 'Barcelona'));
  const area = { name: 'Gràcia', lat: 41.4, lon: 2.157 };
  const page = (title, lat, extra) => ({ title, coordinates: [{ lat, lon: 2.157 }], ...extra });
  const pick = pages => pickPage({ query: { pages } }, area, 'Barcelona');
  assert.equal(pick([page('Gràcia', 40)]), null, 'zu weit weg');
  assert.equal(pick([{ title: 'Gràcia' }]), null, 'ohne Koordinaten');
  assert.equal(pick([page('Gràcia', 41.4, { pageprops: { disambiguation: '' } })]), null);
  assert.equal(pick([page('Casa Vicens', 41.4), page('Gràcia', 41.401)]).title, 'Gràcia');
});

test('Foto: erst nach Klick gefragt, mit Urheber und Lizenz; zweiter Klick blendet aus', dom, async () => {
  let w = null;
  const state = { pages: () => { const a = firstArea(w); return [{ title: a.name, coordinates: [{ lat: a.lat, lon: a.lon }], pageprops: { wikibase_item: 'Q1' }, extract: 'Ein Viertel mit Gassen.\nZweiter Absatz.' }]; } };
  w = await boot(fake(state));
  assert.ok(!w.requests.some(u => HOSTS.test(u)), 'ohne Klick keine Anfrage');
  const b = card(w).querySelector('button.wiki');
  b.click();
  await until(() => card(w).querySelector('.wikibox img'));
  const box = card(w).querySelector('.wikibox');
  assert.equal(box.querySelector('img').src, 'https://upload.wikimedia.org/x/640px-Gasse.jpg');
  assert.match(box.textContent, /Ana & Bo, CC BY-SA 4\.0/);
  assert.match(box.textContent, /Ein Viertel mit Gassen\./);
  assert.doesNotMatch(box.textContent, /Zweiter Absatz/);
  assert.match([...box.querySelectorAll('a')].pop().href, /^https:\/\/de\.wikipedia\.org\/wiki\//);
  assert.equal(b.getAttribute('aria-expanded'), 'true');
  b.click();
  assert.equal(box.hidden, true);
  const n = w.requests.length;
  b.click(); await tick(10);
  assert.equal(w.requests.length, n, 'keine zweite Abfrage');
});

test('Foto: ohne passenden Artikel oder ohne Netz eine Meldung', dom, async () => {
  const state = { pages: () => [] }, w = await boot(fake(state));
  card(w).querySelector('button.wiki').click();
  await until(() => /Kein Wikipedia-Artikel/.test(card(w).querySelector('.wikibox').textContent));
  state.down = true;
  const other = w.document.querySelectorAll('#results article')[1];
  other.querySelector('button.wiki').click();
  await until(() => /nicht erreichbar/.test(other.querySelector('.wikibox').textContent));
});

test('Auszug: erster Absatz, an einer Satzgrenze gekürzt', dom, async () => {
  const { shorten } = (await boot()).StayMatchWiki;
  assert.equal(shorten('Kurz.\nMehr.'), 'Kurz.');
  const long = 'Ein Satz mit etwas Inhalt darin. '.repeat(20);
  assert.ok(shorten(long).length <= 320 && shorten(long).endsWith('.'));
  assert.ok(shorten('wort '.repeat(100)).endsWith(' …'));
});
