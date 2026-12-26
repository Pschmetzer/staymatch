// Foto und Kurzbeschreibung je Viertel (IDEEN 103, 104): Abruf-Skript mit erfundenen Antworten, Anzeige in der App. Kein Netz.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, hasDom, web, search, until } = require('./helpers/app-dom');
const dom = { skip: !hasDom && 'jsdom fehlt' };
const script = () => import('../scripts/area-info.mjs');

const entity = (id, name, lat, lon, extra = {}) => ({ id, labels: { de: { value: name } }, claims: { P625: [{ mainsnak: { datavalue: { value: { latitude: lat, longitude: lon } } } }], ...extra.claims }, sitelinks: extra.sitelinks || {} });

test('Zuordnung: nur gleicher Name in der Nähe', async () => {
  const { pickEntity } = await script();
  const area = { name: 'Neubau', lat: 48.2, lon: 16.35 };
  const far = entity('Q1', 'Neubau', 47.0, 15.0), other = entity('Q2', 'Josefstadt', 48.2, 16.35), near = entity('Q3', 'Neubau', 48.201, 16.351);
  assert.equal(pickEntity(area, [far, other, near]).id, 'Q3');
  assert.equal(pickEntity(area, [far, other]), null);
});

test('Foto nur mit freier Lizenz, Urheber und Wikimedia-Adresse', async () => {
  const { photoOf, shorten } = await script();
  const info = (license, artist, src = 'https://upload.wikimedia.org/a.jpg') => ({ thumburl: src, descriptionurl: 'https://commons.wikimedia.org/wiki/File:a.jpg', extmetadata: { LicenseShortName: { value: license }, Artist: { value: artist } } });
  assert.equal(photoOf(info('CC BY-SA 4.0', '<a href="x">Ada</a>')).author, 'Ada');
  assert.equal(photoOf(info('CC BY 2.0', '')), null);
  assert.equal(photoOf(info('CC BY-NC 4.0', 'Ada')), null);
  assert.equal(photoOf(info('CC0', 'Ada', 'https://example.org/a.jpg')), null);
  assert.equal(shorten('Neubau (ˈnɔɪbaʊ) ist ein Bezirk.'), 'Neubau ist ein Bezirk.');
  assert.ok(shorten('Wort '.repeat(100)).length <= 282);
});

test('cityInfo setzt Text und Foto zusammen', async () => {
  const { cityInfo } = await script();
  const get = async (host, p) => {
    if (p.action === 'wbsearchentities') return { search: [{ id: 'Q3' }] };
    if (p.action === 'wbgetentities') return { entities: { Q3: entity('Q3', 'Neubau', 48.2, 16.35, { claims: { P18: [{ mainsnak: { datavalue: { value: 'N.jpg' } } }] }, sitelinks: { dewiki: { title: 'Neubau (Wien)' } } }) } };
    if (host === 'commons.wikimedia.org') return { query: { pages: { 1: { imageinfo: [{ thumburl: 'https://upload.wikimedia.org/n.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:N.jpg', extmetadata: { LicenseShortName: { value: 'CC0' } } }] } } } };
    return { query: { pages: { 1: { extract: 'Neubau ist der 7. Bezirk.' } } } };
  };
  const [x] = await cityInfo([{ name: 'Neubau', lat: 48.2, lon: 16.35 }], get);
  assert.equal(x.de.url, 'https://de.wikipedia.org/wiki/Neubau_(Wien)');
  assert.equal(x.img.license, 'CC0');
  assert.equal(x.en, undefined);
});

async function bootWithInfo(url) {
  const areas = []; // wird nach der Suche gefüllt: dasselbe Feld, damit auch der Zwischenspeicher der App es sieht
  const own = async u => {
    if (u === '/data/info/index.json') return { ok: true, json: async () => ({ 'wien.json': areas.length }) };
    if (u === '/data/info/wien.json') return { ok: true, json: async () => ({ areas }) };
  };
  const w = bootApp({ url, storage: { sm_people: [{ name: 'Lena', type: 'party' }] }, fetch: own });
  w.eval(fs.readFileSync(path.join(web, 'i18n-en-extra.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(web, 'app-info.js'), 'utf8'));
  await search(w, 'Wien');
  areas.push(...w.SMApp.view().ranked.slice(0, 2).map((a, i) => ({ name: a.name, lat: a.lat, lon: a.lon, de: { text: `<b>Text ${i}</b>`, url: 'https://de.wikipedia.org/wiki/X' }, img: { src: `https://upload.wikimedia.org/${i}.jpg`, page: 'javascript:alert(1)', author: 'Ada', license: 'CC BY 4.0' } })));
  await w.SMInfo(w.SMApp.data(), w.SMApp.view().ranked);
  return w;
}

test('App: Text als Text, Foto erst nach Klick', dom, async () => {
  const w = await bootWithInfo('http://localhost/app'), d = w.document;
  await until(() => d.querySelectorAll('#results .areainfo').length === 2);
  assert.match(d.querySelector('#area-0 .adesc').textContent, /<b>Text 0<\/b> Wikipedia \(CC BY-SA 4\.0\)/);
  assert.equal(d.querySelectorAll('#results .areainfo img').length, 0);
  d.querySelector('#area-0 .aphoto button').click();
  assert.deepEqual([...d.querySelectorAll('#results .areainfo img')].map(i => i.getAttribute('src')), ['https://upload.wikimedia.org/0.jpg', 'https://upload.wikimedia.org/1.jpg']);
  assert.match(d.querySelector('#area-0 figcaption').textContent, /Foto: Ada, CC BY 4\.0/);
  assert.equal(d.querySelector('#area-0 figcaption a'), null); // fremde Adresse wird kein Link
  await w.SMInfo(w.SMApp.data(), w.SMApp.view().ranked);
  assert.equal(d.querySelectorAll('#area-0 .areainfo').length, 1);
  assert.deepEqual(w.errors, []);
});
