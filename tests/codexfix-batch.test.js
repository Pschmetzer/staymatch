// Codex-Funde: Storno-Frist „vor dem“, Lärm-Komposita, Betten-Check (Kinder, teilweise erkannte Betten), Party-Anteil, Erinnerungen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const EXT = path.join(__dirname, '..', 'extension');
require('../extension/i18n.js'); require('../extension/strings.js');
require('../extension/core.js'); require('../extension/parse.js'); require('../extension/rank.js'); require('../extension/extras.js'); require('../extension/hints.js');
const { StayMatchExtras: X, StayMatchHints: H, StayMatchParse: P } = globalThis;

test('Storno: „vor dem 12. Mai“ liefert die Frist', () => {
  assert.deepEqual(P.cancellation('Kostenlose Stornierung vor dem 12. Mai.'), { kind: 'free', until: '12. Mai' });
});
test('Lärm: „lärmarm“ und „lärmgeschützt“ sind keine Warnung, „Straßenlärm“ schon', () => {
  assert.equal(H.warnings(H.reviewHints('Die Wohnung ist lärmarm.')).length, 0);
  assert.equal(H.warnings(H.reviewHints('Das Zimmer ist lärmgeschützt.')).length, 0);
  assert.ok(H.warnings(H.reviewHints('Viel Straßenlärm in der Nacht.')).length > 0);
});
test('Betten: Kinder zählen mit, teilweise erkannte Betten täuschen keinen Mangel vor', () => {
  const bed = ctx => X.roomNotes({}, ctx).warn.filter(w => /Schlaf|Bett|bed|sleep/i.test(w));
  assert.ok(bed({ people: 2, children: 2, peopleSource: 'airbnb', beds: 1, sleeps: 2, bedKinds: { double: 1 } }).length > 0, 'Kinder zählen');
  assert.equal(bed({ people: 2, children: 2, peopleSource: 'trip', beds: 1, sleeps: 2, bedKinds: { double: 1 } }).length, 0, 'Gruppe zählt schon alle');
  assert.equal(bed({ people: 4, beds: 4, sleeps: 2, bedKinds: { double: 1 } }).length, 0, 'nur ein Bett erkannt');
});
test('Party-Warnung: Anteil an der gespeicherten Gruppe', () => {
  const r = X.roomNotes({}, { people: 2, tripPeople: 6, partyPeople: 2, noParties: true });
  assert.equal(r.warn.length, 0); assert.equal(r.info.length, 1);
});

function sw(fail) {
  const now = Date.now(), f = new Date(now + 10 * 864e5);
  const ymd = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
  const store = { settings: { remind: true } };
  for (const id of ['1', '2']) store['l:' + id] = { id, title: 'L' + id, booked: { checkin: ymd, cancel: `${f.getDate()}.${f.getMonth() + 1}.${f.getFullYear()}` } };
  const alarms = new Map(), notes = []; let onAlarm;
  const chrome = {
    storage: { local: { get: async k => { await new Promise(r => setTimeout(r, 5)); return k == null ? { ...store } : Object.fromEntries([].concat(k).filter(x => x in store).map(x => [x, store[x]])); }, set: async o => Object.assign(store, JSON.parse(JSON.stringify(o))) }, onChanged: { addListener() {} } },
    runtime: { onStartup: { addListener() {} }, onInstalled: { addListener() {} } },
    action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {}, setTitle: async () => {} },
    alarms: { onAlarm: { addListener: g => { onAlarm = g; } }, getAll: async () => [...alarms.entries()].map(([name, when]) => ({ name, scheduledTime: when })), create: async (n, o) => alarms.set(n, o.when), clear: async n => alarms.delete(n) },
    permissions: { contains: async () => true },
    notifications: { create: async (id, o) => { if (fail.v) throw new Error('x'); notes.push(o); } },
  };
  const ctx = vm.createContext({ chrome, importScripts: (...a) => a.forEach(x => vm.runInContext(fs.readFileSync(path.join(EXT, x), 'utf8'), ctx)) });
  ctx.self = ctx; vm.runInContext(fs.readFileSync(path.join(EXT, 'background.js'), 'utf8'), ctx);
  return { store, alarms, notes, fire: n => onAlarm({ name: n }), ctx };
}
test('Erinnerung: fehlgeschlagene Benachrichtigung wird nicht als erledigt gemerkt; gleichzeitige Wecker behalten beide Einträge', async () => {
  const fail = { v: true }, s = sw(fail);
  await new Promise(r => setTimeout(r, 60));
  await s.fire('sm-cancel:1');
  assert.equal(s.store.remindDone, undefined); assert.ok(s.alarms.has('sm-cancel:1'), 'neu geplant');
  fail.v = false;
  await Promise.all([s.fire('sm-cancel:1'), s.fire('sm-cancel:2')]);
  assert.deepEqual(Object.keys(s.store.remindDone).sort(), ['1', '2']);
  assert.equal(s.notes.length, 2);
});
