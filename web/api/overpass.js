// Vercel Function GET /api/overpass?bbox=süd,west,nord,ost: fragt Overpass einmal und lässt die Antwort im CDN von Vercel liegen.
// Dann lädt nicht jeder Browser dieselbe Stadt neu. Kein Speicher, keine Schlüssel: nur der Cache-Control-Header.
// Keine freie Weiterleitung: Die Abfrage baut der Kern selbst, von außen kommt nur die Fläche (begrenzt auf Stadtgröße).
'use strict';
const { gzipSync } = require('node:zlib');
const C = require('../core.js');

const MAX_LAT = 0.16, MAX_LON = 0.6; // etwas mehr als die größte Fläche, die der Viertel-Finder abfragt (BBOX_HALF)
const TRIES = 2, TRY_MS = 25000; // zusammen unter maxDuration
const CACHE = 'public, max-age=3600, s-maxage=604800, stale-while-revalidate=2592000';

function parseBbox(value) {
  const parts = String(value || '').split(',');
  if (parts.length !== 4 || !parts.every(p => /^-?\d{1,3}(\.\d{1,4})?$/.test(p))) return null;
  const [s, w, n, e] = parts.map(Number);
  if (s < -90 || n > 90 || w < -180 || e > 180 || !(n > s) || !(e > w) || n - s > MAX_LAT || e - w > MAX_LON) return null;
  return [s, w, n, e];
}

function send(res, status, body, headers) {
  res.statusCode = status;
  for (const [k, v] of Object.entries({ 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers })) res.setHeader(k, v);
  res.end(body);
}

async function handler(req, res, f = fetch) {
  if (req.method !== 'GET') return send(res, 405, 'nur GET', { Allow: 'GET' });
  const bbox = parseBbox(new URL(req.url, 'http://x').searchParams.get('bbox'));
  if (!bbox) return send(res, 400, 'bbox fehlt oder ist zu groß');
  const body = 'data=' + encodeURIComponent(C.overpassQuery(bbox));
  for (const url of C.OVERPASS_SERVERS.slice(0, TRIES)) {
    try {
      const r = await f(url, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'StayMatch (+https://staymatch.pro)' }, signal: AbortSignal.timeout(TRY_MS) });
      const text = await r.text();
      // Nur die Kopfzeile ohne Orte nicht eine Woche lang festhalten: kann ein Aussetzer des Servers sein
      if (!r.ok || !text.startsWith('@lat') || !/\n./.test(text)) continue;
      const gzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
      return send(res, 200, gzip ? gzipSync(text) : text, { 'Cache-Control': CACHE, Vary: 'Accept-Encoding', ...(gzip ? { 'Content-Encoding': 'gzip' } : {}) });
    } catch { /* nächster Server */ }
  }
  return send(res, 502, 'Overpass antwortet nicht');
}

module.exports = handler;
module.exports.parseBbox = parseBbox;
module.exports.config = { maxDuration: 60 };
