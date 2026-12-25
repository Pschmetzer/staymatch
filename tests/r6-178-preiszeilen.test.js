// R6-178: Preiszeilen, wie sie je Airbnb-Domain vorkommen (selbst gebaut, nicht von Airbnb kopiert), für priceOf, num, currency.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const D = require('./helpers/dom.js');
for (const f of ['i18n.js', 'strings.js', 'core.js', 'parse.js']) vm.runInThisContext(D.src(f));
const P = globalThis.StayMatchParse;

// [Domain, Zeile, Betrag, Währung]
const ROWS = [
  ['airbnb.ch', 'CHF 1’234', 1234, 'CHF'],
  ['airbnb.ch', "CHF 1'234.50", 1234.5, 'CHF'],
  ['airbnb.ch', 'CHF 1’234 Gesamtpreis', 1234, 'CHF'],
  ['airbnb.fr', '1 234,50 €', 1234.5, '€'],
  ['airbnb.fr', '1\u202f234,50\u00a0€ au total', 1234.5, '€'],
  ['airbnb.de', '1.234 € Gesamtpreis', 1234, '€'],
  ['airbnb.com.br', 'R$ 1.234,50', 1234.5, 'R$'],
  ['airbnb.com.br', 'R$1.234 no total', 1234, 'R$'],
  ['airbnb.se', '1 234 kr totalt', 1234, 'kr'],
  ['airbnb.no', 'kr 1 234', 1234, 'kr'],
  ['airbnb.dk', 'kr\u00a01.234 i alt', 1234, 'kr'],
  ['airbnb.com', '฿ 3,500', 3500, '฿'],
  ['airbnb.com', '฿3,500 total', 3500, '฿'],
  ['airbnb.co.uk', '£1,234.50 total', 1234.5, '£'],
  ['airbnb.pl', '1 234 zł łącznie', 1234, 'zł'],
  ['airbnb.cz', '1 234 Kč celkem', 1234, 'Kč'],
];

for (const [domain, line, amount, cur] of ROWS) {
  test(`R6-178: ${domain} ${JSON.stringify(line)}`, () => {
    assert.equal(P.num(line), amount, 'num');
    assert.equal(P.currency(line), cur, 'currency');
    const p = P.priceOf(line);
    assert.deepEqual([p.amount, p.currency], [amount, cur], 'priceOf');
  });
}

test('R6-178: durchgestrichener Preis: priceOf nimmt den aktuellen', () => {
  assert.deepEqual(P.priceOf('896 € 702 € Gesamtpreis'), { amount: 702, currency: '€', discounted: true });
  assert.equal(P.priceOf('CHF 1’500 CHF 1’234').amount, 1234);
});
