// R7-229: Jeder Name, der in eine HTML-Vorlage eingesetzt wird (`<…>${x.name}</…>`), muss durch escapeHtml/esc laufen.
// Kleiner Scanner statt Parser: er findet alle Template-Strings (auch verschachtelte), Kommentare, Strings und Regex überspringt er.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const web = path.join(__dirname, '..', 'web');
const FILES = fs.readdirSync(web).filter(f => /^(app.*|gruppe|insights|scoring|vergleich)\.js$/.test(f));

// Liefert je Template { text, exprs: [{ code, line }] }; code ohne verschachtelte Templates, Strings und Kommentare
function templates(src) {
  const out = [];
  let i = 0;
  const line = at => src.slice(0, at).split('\n').length;
  const quoted = q => { for (i++; i < src.length && src[i] !== q; i++) if (src[i] === '\\') i++; i++; };
  const regex = () => { let cls = false; for (i++; i < src.length; i++) { const c = src[i]; if (c === '\\') i++; else if (c === '[') cls = true; else if (c === ']') cls = false; else if (c === '/' && !cls) break; } i++; };
  function code(inExpr) { // liest bis zum Ende bzw. bis zur schließenden Klammer von ${…}
    let depth = 0, seen = '';
    while (i < src.length) {
      const c = src[i], two = src.slice(i, i + 2);
      if (two === '//') { while (i < src.length && src[i] !== '\n') i++; }
      else if (two === '/*') { i = src.indexOf('*/', i + 2) + 2; }
      else if (c === '"' || c === "'") { quoted(c); seen += '""'; }
      else if (c === '`') { template(); seen += '``'; }
      else if (c === '/' && /(^|[(,=:[!&|?{};+\-*%<>~^]|\breturn)\s*$/.test(seen)) { regex(); seen += '//'; }
      else {
        if (c === '{') depth++;
        else if (c === '}') { if (inExpr && !depth) { i++; return seen; } depth--; }
        seen += c; i++;
      }
    }
    return seen;
  }
  function template() {
    const tpl = { text: '', exprs: [] };
    for (i++; i < src.length && src[i] !== '`';) {
      if (src[i] === '\\') { tpl.text += src.slice(i, i + 2); i += 2; }
      else if (src.startsWith('${', i)) { const at = i; i += 2; tpl.exprs.push({ code: code(true), line: line(at) }); }
      else tpl.text += src[i++];
    }
    i++;
    out.push(tpl);
  }
  code(false);
  return out;
}

// Entfernt komplette Aufrufe escapeHtml(…), esc(…), xml(…) samt Argumenten
function stripEscaped(code) {
  const re = /\b(escapeHtml|esc|xml)\(/;
  for (let m; (m = re.exec(code));) {
    let j = m.index + m[0].length, d = 1;
    for (; j < code.length && d; j++) d += code[j] === '(' ? 1 : code[j] === ')' ? -1 : 0;
    code = code.slice(0, m.index) + 'SAFE' + code.slice(j);
  }
  return code;
}

// Roh eingesetzte Namen in HTML-Vorlagen. escaped: Variablen, die schon beim Anlegen escaped wurden (const name = escapeHtml(a.name))
function unsafe(src) {
  const escaped = new Set([...src.matchAll(/\b(\w*[nN]ames?)\s*=\s*(?:escapeHtml|esc)\(/g)].map(m => m[1]));
  const bad = [];
  for (const { text, exprs } of templates(src)) {
    if (!/<\/?[a-z]|[a-z-]="/i.test(text)) continue; // keine HTML-Vorlage
    for (const { code, line } of exprs) {
      const c = stripEscaped(code)
        .replace(/\brow\(t\([^)]*\),/g, 'row(SAFE,') // row() im Vergleich escapet seine Beschriftung selbst (Test unten)
        .replace(/\.(some|filter|find|findIndex|every)\(\s*\(?\w+\)?\s*=>[^()]*\)/g, '') // Prüffunktion, setzt nichts ein
        .replace(/([{,]\s*)\w+\s*:(?!:)/g, '$1'); // Schlüssel in { name: … }
      for (const m of c.matchAll(/(?:[\w$\]\)]+\??\.)*\b\w*[nN]ames?\b/g)) {
        const rest = c.slice(m.index + m[0].length);
        if (/^\s*(\?(?![.?])|===|!==|==|!=|\.length\b|\(|\[)/.test(rest)) continue; // Bedingung, Vergleich, Länge, Aufruf, Nachschlagen
        if (!m[0].includes('.') && escaped.has(m[0])) continue;
        bad.push(`${line}: \${${code.trim()}}`);
      }
    }
  }
  return bad;
}

test('R7-229: der Scanner findet rohe Namen und lässt escapte durch', () => {
  assert.equal(unsafe('el.innerHTML = `<b>${p.name}</b>`;').length, 1);
  assert.equal(unsafe('el.innerHTML = `<ul>${list.map(x => `<li title="${x.name}"></li>`).join("")}</ul>`;').length, 1);
  assert.equal(unsafe('el.innerHTML = `<p>${t(\'Hallo {name}\', { name: p.name })}</p>`;').length, 1);
  assert.equal(unsafe('el.innerHTML = `<p>${names.join(", ")}</p>`;').length, 1);
  assert.equal(unsafe('el.innerHTML = `<p>${p.name ? esc(p.name) : \'\'}${esc(names.join(", "))} ${names.length}</p>`;').length, 0);
  assert.equal(unsafe('const name = escapeHtml(a.name); el.innerHTML = `<h3>${name} ${t("x", { name })}</h3>`;').length, 0);
  assert.equal(unsafe("// `<b>${a.name}</b>`\nconst s = '`<b>${a.name}', r = /`<b>/g; const file = `${a.name}.csv`;").length, 0);
});

test('R7-229: die Ausnahme row() gilt, weil row() die Beschriftung escapet', () => {
  assert.match(fs.readFileSync(path.join(web, 'app.js'), 'utf8'), /const row = \(label,[\s\S]{0,500}\$\{escapeHtml\(label\)\}/);
});

test('R7-229: alle HTML-Vorlagen der App escapen eingesetzte Namen', () => {
  assert.ok(FILES.includes('app.js') && FILES.includes('scoring.js'));
  assert.ok(templates(fs.readFileSync(path.join(web, 'app.js'), 'utf8')).length > 50, 'Scanner liest app.js nicht vollständig');
  const bad = FILES.flatMap(f => unsafe(fs.readFileSync(path.join(web, f), 'utf8')).map(x => `web/${f}:${x}`));
  assert.deepEqual(bad, [], 'Name ohne escapeHtml in HTML-Vorlage');
});
