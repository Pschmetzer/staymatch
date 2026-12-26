// Reiseplaner in jsdom: planen.html mit den echten Skripten; fetch und nachgeladene Skripte kommen aus web/.
const fs = require('node:fs');
const path = require('node:path');
const D = require('./dom.js');
const WEB = path.join(__dirname, '..', '..', 'web');
const read = f => fs.readFileSync(path.join(WEB, f), 'utf8');

function planen({ plan, lang = 'de-DE', hash = '' } = {}) {
  const w = new D.JSDOM(read('planen.html'), { runScripts: 'outside-only', url: 'https://staymatch.pro/planen' + hash }).window;
  D.track(w);
  Object.defineProperty(w.navigator, 'language', { value: lang });
  if (plan) w.localStorage.setItem('sm_planen', JSON.stringify(plan));
  w.fetch = async url => ({ ok: true, json: async () => JSON.parse(read(String(url).split('?')[0].slice(1))) });
  const append = w.document.head.append.bind(w.document.head);
  w.document.head.append = el => {
    if (el.tagName !== 'SCRIPT') return append(el);
    w.eval(read(el.getAttribute('src').slice(1)));
    setTimeout(() => el.dispatchEvent(new w.Event('load')));
  };
  w.eval(read('planen-core.js'));
  w.eval(read('planen.js'));
  const doc = w.document;
  const $ = id => doc.getElementById(id);
  const type = (id, value) => { const e = $(id); e.value = value; e.dispatchEvent(new w.Event(e.tagName === 'SELECT' || e.type === 'checkbox' ? 'change' : 'input')); };
  const tick = id => { const e = $(id); e.checked = !e.checked; e.dispatchEvent(new w.Event('change')); };
  const stored = () => JSON.parse(w.localStorage.getItem('sm_planen'));
  return { w, doc, $, type, tick, stored, out: id => $(`out-${id}`).textContent };
}
const skip = !D.JSDOM && 'jsdom nicht installiert';
module.exports = { planen, skip, D };
