// Lädt web/index.html (oder en.html) mit home-page.js in jsdom; Klicks auf Links werden nur gesammelt (kein Netz, keine Navigation).
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', '..', 'web');
let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch {}

function bootHome(file = 'index.html') {
  const dom = new JSDOM(fs.readFileSync(path.join(web, file), 'utf8'), { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.opened = [];
  w.HTMLAnchorElement.prototype.click = function () { w.opened.push(this.href); };
  w.eval(fs.readFileSync(path.join(web, 'home-page.js'), 'utf8') + '\n//# sourceURL=home-page.js');
  return w;
}
// Schnellstart ausfüllen (Feldnamen des Formulars), wie beim Tippen
function fill(w, values) {
  const form = w.document.getElementById('quick');
  for (const [name, value] of Object.entries(values)) {
    form.elements[name].value = value;
    form.elements[name].dispatchEvent(new w.Event('input', { bubbles: true }));
    form.elements[name].dispatchEvent(new w.Event('change', { bubbles: true }));
  }
  return form;
}

module.exports = { bootHome, fill, hasDom: !!JSDOM };
