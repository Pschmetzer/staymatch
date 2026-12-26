// „Vor Ort nachsehen“ (IDEEN 774–783): Abfrage und Auswertung in insights.js, Knopf je Karte in app-more.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootApp, until, search, hasDom, web } = require('./helpers/app-dom.js');
const I = require('../web/insights.js');

const at = { lat: 48.2, lon: 16.37 };
const answer = ids => ({ elements: Array.from({ length: ids.reduce((n, id) => n + I.NEEDS.find(x => x.id === id).q('').match(/out count;|out;/g).length, 0) }, (_, i) => ({ type: 'count', tags: { total: String(i + 1) } })) });
const line = id => I.needsLines([id], answer([id]))[0].text;

test('Schwimmbäder: öffentliche Becken und Bäder, private zählen nicht', () => {
  const q = I.needsQuery(['pools'], at);
  assert.match(q, /"leisure"="swimming_pool"\]\["access"~"\^\(yes\|public\|permissive\)\$"/);
  assert.match(q, /around:2000,48\.2000,16\.3700/);
  assert.equal(line('pools'), 'Schwimmbäder und Badeanstalten: 1, öffentlich markierte Becken: 2');
  assert.throws(() => I.needsLines(['pools'], { elements: [], remark: 'runtime error: Query timed out' }), /timed out/);
});

test('Jede Zahl der Abfrage landet bei ihrem Thema', () => {
  const ids = I.NEEDS.map(n => n.id), lines = I.needsLines(ids, answer(ids));
  assert.deepEqual(lines.map(x => x.id), ids);
  assert.ok(lines.every(x => !/\{\w+\}/.test(x.text)));
});

test('Oberfläche: Haken zeigt Knopf, erst der Klick fragt, Fehler lässt wiederholen', { skip: !hasDom && 'jsdom fehlt' }, async () => {
  let asked = 0;
  const w = bootApp({ fetch: async u => { if (!/interpreter/.test(u)) return undefined; asked++; return asked <= 3 ? { ok: false, status: 429 } : { ok: true, status: 200, json: async () => answer(['pools']) }; } });
  for (const f of ['app-extra.js', 'gruppe.js', 'insights.js', 'app-more.js']) w.eval(fs.readFileSync(path.join(web, f), 'utf8'));
  const $ = id => w.document.getElementById(id);
  await search(w, 'Wien');
  const card = () => $('results').querySelector('article');
  await until(() => card());
  assert.equal(card().querySelector('.xneeds'), null);
  const box = $('needsBox').querySelector('input[value="pools"]');
  box.checked = true; box.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.deepEqual(JSON.parse(w.localStorage.getItem('sm_needs')), ['pools']);
  assert.equal(asked, 0);
  const btn = card().querySelector('.xneeds button');
  btn.click(); await until(() => !btn.disabled);
  assert.match(card().querySelector('.xneeds').textContent, /nicht geklappt/);
  btn.click(); await until(() => btn.hidden);
  assert.match(card().querySelector('.xneeds').textContent, /öffentlich markierte Becken: 2.*Umkreis 2000 m/s);
  assert.deepEqual(w.errors, []);
});

test('Halal und koscher: je eine Zahl der Lokale', () => {
  assert.match(I.needsQuery(['halal'], at), /diet:halal.*out count;.*diet:kosher.*out count;/);
  assert.equal(line('halal'), 'Lokale mit Angabe halal: 1, koscher: 2');
});

test('Glutenfrei: Lokale und Läden, mit Hinweis zum Nachfragen', () => {
  assert.match(I.needsQuery(['gluten'], at), /"diet:gluten_free"/);
  assert.match(line('gluten'), /1 Lokale, 2 Läden.*nachfragen/);
});

test('Gotteshäuser: nach Religion getrennt, der Rest als „weitere“', () => {
  assert.match(I.needsQuery(['worship'], at), /"religion"!~"\^\(christian\|muslim\|jewish\)\$"/);
  assert.match(line('worship'), /1 Kirchen, 2 Moscheen, 3 Synagogen, 4 weitere/);
});

test('Für Ältere: Bänke, Apotheken, Treppen; keine Aussage zur Steigung', () => {
  assert.match(I.needsQuery(['seniors'], at), /bench.*pharmacy.*"highway"="steps"/);
  assert.match(line('seniors'), /Sitzbänke: 1, Apotheken: 2, Treppen im Wegenetz: 3\. Wie steil/);
});

test('Tonsignal: mit, ohne und alle Ampelübergänge; fehlende Angabe ist kein „ohne“', () => {
  assert.match(I.needsQuery(['blind'], at), /traffic_signals:sound"~"\^\(yes\|locate\|walk\)/);
  assert.match(line('blind'), /eingetragen: 1, ohne Ton: 3, Ampelübergänge insgesamt: 2\./);
});

test('Trinkwasser: öffentliche Stellen', () => {
  assert.match(I.needsQuery(['water'], at), /drinking_water"\]\["access"!~/);
  assert.equal(line('water'), 'Trinkwasserstellen: 1');
});

test('Toiletten: nahe Bars und Clubs, ohne Kundentoiletten', () => {
  const q = I.needsQuery(['toilets'], at);
  assert.match(q, /->\.bars;.*around\.bars:150/);
  assert.match(q, /private\|customers\|no/);
  assert.match(line('toilets'), /1 höchstens 150 m.*2 im ganzen Umkreis/);
});

test('Schatten: Bäume, Reihen, Wald, Parks mit Hinweis zur Datenlage', () => {
  assert.match(I.needsQuery(['shade'], at), /node\["natural"="tree"\]/);
  assert.match(line('shade'), /Bäume: 1, Baumreihen: 2, Waldstücke: 3, Parks: 4\..*ungleich erfasst/);
});

test('Waschsalons: Laden und Münzwaschmaschine', () => {
  assert.match(I.needsQuery(['laundry'], at), /"shop"="laundry".*washing_machine/);
  assert.equal(line('laundry'), 'Waschsalons und Waschmaschinen: 1');
});

test('Craft-Beer [dc-task:3758196627]', () => {
  assert.match(I.needsQuery(['craftbeer'], at), /"craft"="brewery".*"microbrewery"="yes"/);
  assert.ok(line('craftbeer').startsWith('Brauereien und Lokale, die selbst brauen: 1'), line('craftbeer'));
});

test('Weinbars und Weinläden [dc-task:3678663085]', () => {
  assert.match(I.needsQuery(['wine'], at), /"bar"="wine".*"shop"="wine"/);
  assert.ok(line('wine').startsWith('Weinbars: 1, Weinläden: 2'), line('wine'));
});

test('Kaffee: Cafés mit Schwerpunkt Kaffee [dc-task:0548578673]', () => {
  assert.match(I.needsQuery(['coffee'], at), /coffee_shop/);
  assert.ok(line('coffee').startsWith('Cafés mit Schwerpunkt Kaffee: 1. Auch Ketten'), line('coffee'));
});

test('Street-Art [dc-task:1455047349]', () => {
  assert.match(I.needsQuery(['streetart'], at), /"artwork_type"="mural"/);
  assert.ok(line('streetart').startsWith('Wandbilder (Murals): 1, Kunstwerke im Freien insgesamt: 2'), line('streetart'));
});

test('Architektur und Denkmalschutz [dc-task:1698869297]', () => {
  assert.match(I.needsQuery(['architecture'], at), /"heritage".*"building:architecture"/);
  assert.ok(line('architecture').startsWith('Als Denkmal eingetragen: 1, Gebäude mit Angabe zum Baustil: 2'), line('architecture'));
});

test('Vintage und Second Hand [dc-task:2900528891]', () => {
  assert.match(I.needsQuery(['vintage'], at), /second_hand\|vintage/);
  assert.ok(line('vintage').startsWith('Second-Hand- und Vintage-Läden: 1'), line('vintage'));
});

test('Plattenläden und Buchläden [dc-task:0633344411]', () => {
  assert.match(I.needsQuery(['records'], at), /"shop"="music".*"shop"="books"/);
  assert.ok(line('records').startsWith('Musik- und Plattenläden: 1, Buchläden: 2'), line('records'));
});

test('Brettspiel- und Spielecafés [dc-task:1821661498]', () => {
  assert.match(I.needsQuery(['boardgames'], at), /"cafe"="board_game"/);
  assert.ok(line('boardgames').startsWith('Cafés und Bars mit Brettspielen: 1, Spieleläden: 2'), line('boardgames'));
});

test('Radwege: Anteil nach Länge, ohne Straßen keine Prozentzahl [dc-task:1288871337]', () => {
  assert.match(I.needsQuery(['cycling'], at), /make stat len=sum\(length\(\)\);out;.*make stat len=sum\(length\(\)\);out;$/);
  const stat = (...m) => I.needsLines(['cycling'], { elements: m.map(len => ({ type: 'stat', tags: { len: String(len) } })) })[0].text;
  assert.match(stat(2500, 10000), /etwa 25 % von 10 km/);
  assert.equal(stat(0, 0), 'Keine Straßen oder Radwege eingetragen.');
  assert.throws(() => stat(5), /incomplete/);
});
