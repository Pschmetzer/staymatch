// R7-739: landesweite gesetzliche Feiertage (Zürich: kantonsweit übliche) der Länder mit Stadtseite.
// Aus Allgemeinwissen zusammengestellt, nicht gegen amtliche Kalender geprüft; regionale und städtische Feiertage fehlen.
// Fest: 'MM-TT'. Beweglich: Zahl = Tage nach Ostersonntag (−2 Karfreitag, 1 Ostermontag, 39 Himmelfahrt, 50 Pfingstmontag, 60 Fronleichnam).
export const HOLIDAYS = {
  NL: ['01-01', 1, '04-27', 39, 50, '12-25', '12-26'],
  BE: ['01-01', 1, '05-01', 39, 50, '07-21', '08-15', '11-01', '11-11', '12-25'],
  ES: ['01-01', '01-06', -2, '05-01', '08-15', '10-12', '11-01', '12-06', '12-08', '12-25'],
  DE: ['01-01', -2, 1, '05-01', 39, 50, '10-03', '12-25', '12-26'],
  IT: ['01-01', '01-06', 1, '04-25', '05-01', '06-02', '08-15', '10-04', '11-01', '12-08', '12-25', '12-26'],
  HU: ['01-01', '03-15', -2, 1, '05-01', 50, '08-20', '10-23', '11-01', '12-25', '12-26'],
  PT: ['01-01', -2, '04-25', '05-01', 60, '06-10', '08-15', '10-05', '11-01', '12-01', '12-08', '12-25'],
  FR: ['01-01', 1, '05-01', '05-08', 39, 50, '07-14', '08-15', '11-01', '11-11', '12-25'],
  CZ: ['01-01', -2, 1, '05-01', '05-08', '07-05', '07-06', '09-28', '10-28', '11-17', '12-24', '12-25', '12-26'],
  AT: ['01-01', '01-06', 1, '05-01', 39, 50, 60, '08-15', '10-26', '11-01', '12-08', '12-25', '12-26'],
  PL: ['01-01', '01-06', 1, '05-01', '05-03', 60, '08-15', '11-01', '11-11', '12-24', '12-25', '12-26'],
  CH: ['01-01', -2, 1, '05-01', 39, 50, '08-01', '12-25', '12-26'],
};
export const COUNTRY = { amsterdam: 'NL', antwerpen: 'BE', brussel: 'BE', barcelona: 'ES', madrid: 'ES', malaga: 'ES', palma: 'ES', berlin: 'DE', bologna: 'IT', rom: 'IT', budapest: 'HU', lissabon: 'PT', paris: 'FR', prag: 'CZ', salzburg: 'AT', wien: 'AT', warschau: 'PL', zurich: 'CH',
  // Städte der Wunschliste (target-cities.json) in Ländern mit Liste; in den übrigen fehlt die Feiertagszeile
  munchen: 'DE', hamburg: 'DE', koln: 'DE', frankfurt: 'DE', dresden: 'DE', leipzig: 'DE', dusseldorf: 'DE', stuttgart: 'DE',
  porto: 'PT', sevilla: 'ES', valencia: 'ES', florenz: 'IT', venedig: 'IT', mailand: 'IT', neapel: 'IT', nizza: 'FR', lyon: 'FR', marseille: 'FR', bordeaux: 'FR', krakau: 'PL' };
// Ostersonntag (gregorianisch, anonymer Algorithmus) als UTC-Zeit
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1);
}
export const holidaysOf = (country, year) => HOLIDAYS[country]
  .map(d => (typeof d === 'number' ? easter(year) + d * 864e5 : Date.parse(`${year}-${d}T00:00:00Z`)))
  .sort((x, y) => x - y);
