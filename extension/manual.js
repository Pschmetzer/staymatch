// StayMatch – fremde Unterkunft von Hand merken (R7-710): im Popup „Hier merken“ auf jeder Seite, Preis von Hand.
// Liest mit „activeTab“ nur Adresse und Titel des Tabs, in dem du das Popup öffnest; den Seiteninhalt liest es nicht.
(function (root) {
  // Kennung aus der Adresse (ohne Sprungmarke): 20 Ziffern, Airbnb-Nummern haben höchstens 19 und können nicht zusammenfallen
  function manualId(url) {
    let h = 0xcbf29ce484222325n;
    for (const c of String(url).split('#')[0]) h = ((h ^ BigInt(c.codePointAt(0))) * 0x100000001b3n) & 0xffffffffffffffffn;
    return '99' + String(h % 10n ** 18n).padStart(18, '0');
  }
  const webUrl = u => { try { const x = new URL(String(u || '')); return (x.protocol === 'https:' || x.protocol === 'http:') && !x.username && !x.password ? x.href : null; } catch { return null; } };
  // Eintrag für den Speicher; null, wenn Name, Adresse oder Preis fehlen (bei Gesamtpreis auch die Nächte)
  function manualEntry(old, f, now = Date.now()) {
    const url = webUrl(f.url), title = String(f.title || '').trim().slice(0, 300);
    const price = Number(f.price), nights = Math.round(Number(f.nights));
    if (!url || !title || !(price > 0) || (f.total && !(nights >= 1))) return null;
    const out = { ...(old || {}), id: manualId(url), manual: true, url, title, currency: String(f.currency || '€').trim().slice(0, 10) || '€',
      pricePerNight: Math.round(f.total ? price / nights : price), vote: 1, voteAt: now, visits: old?.visits || 1, firstSeen: old?.firstSeen || now, lastSeen: now, schema: 2 };
    if (f.total) out.stayTotal = Math.round(price); else delete out.stayTotal;
    const place = String(f.locality || '').trim().slice(0, 120), note = String(f.note || '').trim().slice(0, 5000);
    if (place) out.locality = place;
    if (note) out.note = note;
    return out;
  }
  const api = { manualId, manualEntry, webUrl };
  root.StayMatchManual = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
