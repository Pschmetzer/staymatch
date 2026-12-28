// IDEEN 673: „Warum nicht X?“ zeigt Platz, Werte je Person und den Grund für ein Wunschviertel.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const H = require('./helpers/app-dom.js');

test('Wunschviertel: Platz, Personenwerte, unbekannter Name', { skip: !H.hasDom && 'jsdom nicht installiert (npm install --prefix tests)' }, async () => {
  const w = H.bootApp();
  w.eval(fs.readFileSync(path.join(H.web, 'app-why.js'), 'utf8'));
  const $ = id => w.document.getElementById(id);
  assert.equal($('whynot').hidden, true);
  await H.search(w, 'Barcelona');
  await H.until(() => !$('whynot').hidden);
  const ask = q => { $('whyq').value = q; $('whynot').dispatchEvent(new w.Event('submit', { cancelable: true })); return $('whyout').textContent; };
  const v = w.SMApp.view(), first = v.ranked[0], last = v.okAreas.filter(a => !v.ranked.includes(a)).sort((x, y) => x.group.total - y.group.total)[0];
  assert.ok($('whylist').children.length > 10);
  assert.match(ask(first.name.toUpperCase()), /Platz 1 von \d+.*Steht in der Liste/);
  const out = ask(last.name);
  assert.match(out, /Platz \d+ von \d+/);
  assert.match(out, /Bis Platz 1 fehlen/);
  assert.equal($('whyout').querySelectorAll('li').length, v.ppl.length > 1 ? v.ppl.length : 0);
  // /app hat Trusted Types: nur Markup, das tt.js durchlässt, erscheint nicht als Text
  const tt = require('../web/tt.js');
  for (const html of [$('whynot').querySelector('label, input').parentNode.innerHTML.replace(/<datalist.*<\/datalist>/s, ''), $('whyout').innerHTML]) assert.equal(tt.html(html), html);
  assert.match(ask('Gibtsnicht-Viertel'), /Kein Viertel mit „Gibtsnicht-Viertel“/);
  assert.deepEqual(w.errors, []);
  w.close();
});
