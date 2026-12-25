// Alle HTML-Seiten unter web/ mit ihrer öffentlichen Adresse (cleanUrls: ohne .html, index = /) und Kopf-Angaben.
const fs = require('node:fs');
const path = require('node:path');
const web = path.join(__dirname, '..', '..', 'web');
const BASE = 'https://staymatch.pro';

const attr = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
const pages = () => fs.readdirSync(web, { recursive: true }).map(f => String(f).split(path.sep).join('/'))
  .filter(f => f.endsWith('.html') && !f.startsWith('vendor/')).sort().map(file => {
    const html = fs.readFileSync(path.join(web, file), 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b[\s\S]*?<\/script>/g, s => (/ld\+json/.test(s) ? s : ''));
    const end = html.indexOf('</head>');
    const head = html.slice(0, end), body = html.slice(end);
    const tags = head.match(/<(?:meta|link)\b[^>]*>/g) || [];
    const meta = (key, value) => { const t = tags.find(x => attr(x, key) === value); return t && attr(t, 'content'); };
    const links = rel => tags.filter(x => attr(x, 'rel') === rel);
    return {
      file, html, head, body, meta,
      url: BASE + (file === 'index.html' ? '/' : '/' + file.replace(/\.html$/, '')),
      canonical: links('canonical').map(x => attr(x, 'href'))[0],
      hreflang: links('alternate').filter(x => attr(x, 'hreflang') && !attr(x, 'type')).map(x => [attr(x, 'hreflang'), attr(x, 'href')]),
      noindex: /noindex/.test(meta('name', 'robots') || ''),
    };
  });

module.exports = { pages, web, BASE };
