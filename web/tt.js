// Trusted Types (R6-235): /app hat „require-trusted-types-for 'script'“. Jede Zeichenkette, die als HTML oder Skript-Adresse
// eingesetzt wird, läuft durch diese „default“-Policy, auch eine vergessene Stelle ohne escapeHtml und Leaflets eigenes innerHTML.
// Erlaubt ist nur das Markup, das die App selbst baut; alles andere erscheint als Text. Muss vor allen anderen Skripten laden.
(function (root) {
  const TAGS = /^(a|abbr|article|b|br|button|caption|circle|code|dd|details|div|dl|dt|em|fieldset|g|h[2-6]|i|input|label|legend|li|meter|ol|optgroup|option|output|p|path|rect|select|small|span|strong|summary|svg|table|tbody|td|text|textarea|th|thead|tr|ul)$/i;
  // Kein style, src oder on…; href nur auf http(s), geo: (Karten-App, R6-248), die eigene Seite oder einen Anker
  const ATTRS = /^(aria-[a-z]+|data-[a-z]+|accept|autocomplete|checked|class|colspan|d|disabled|download|fill|for|height|hidden|high|href|hreflang|id|lang|list|low|max|maxlength|min|multiple|name|open|optimum|placeholder|points|readonly|rel|role|rows|scope|selected|step|tabindex|target|text-anchor|title|type|value|version|viewbox|width|x|xmlns|y)$/i;
  const URL_OK = /^(https?:\/\/|geo:|\/(?!\/)|#|\?)/i;
  const TAG = /^<\/?([a-zA-Z][\w-]*)((?:\s+[^\s"'<>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>$/;
  const ATTR = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const allowed = m => {
    const t = TAG.exec(m);
    return !!t && TAGS.test(t[1]) && [...t[2].matchAll(ATTR)].every(a => ATTRS.test(a[1]) && (a[1].toLowerCase() !== 'href' || URL_OK.test(a[2] ?? a[3] ?? a[4] ?? '')));
  };
  // Jedes „<“, das der Browser als Anfang von Markup lesen würde: ganzes erlaubtes Tag behalten, sonst alle „<“ darin entschärfen
  const html = s => String(s).replace(/<(?=[a-zA-Z\/!?])(?:\/?[a-zA-Z][\w-]*(?:\s+[^\s"'<>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?>)?/g, m => {
    if (allowed(m)) return m;
    console.warn('Trusted Types: Markup als Text eingesetzt', m.slice(0, 80));
    return m.replace(/</g, '&lt;');
  });
  // Skripte nur die drei eigenen, die die App nachlädt (Service Worker, Rechen-Worker, Leaflet); null = blockiert
  const scriptUrl = (s, base) => { try { const u = new URL(s, base); return u.origin === new URL(base).origin && /^\/(sw\.js|score-worker\.js|vendor\/leaflet\/leaflet\.js)$/.test(u.pathname) ? s : null; } catch { return null; } };
  if (root.trustedTypes) root.trustedTypes.createPolicy('default', { createHTML: html, createScriptURL: s => scriptUrl(s, root.location.href) });
  if (typeof module === 'object' && module.exports) module.exports = { html, scriptUrl };
})(globalThis);
