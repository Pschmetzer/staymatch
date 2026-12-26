// Gemeinsame Datenformen des Plugins, nur für die Typprüfung (`npm run check:types`). Wird nicht ausgeliefert.
// Ändert Airbnb sein Format und der Parser liefert dann etwas anderes, fällt das hier auf.

/** Eine Unterkunft, so wie parse.js sie aus Suchkarten und Seitendaten liest. */
interface Listing {
  id: string | null;
  propertyId?: string | null;
  title?: string;
  titleFallback?: boolean;
  /** Art laut Airbnb, z. B. „Wohnung in Gràcia“ */
  kind?: string;
  locality?: string | null;
  rating?: number | null;
  reviewCount?: number | null;
  isNew?: boolean;
  totalPrice?: number | null;
  nightPrice?: number;
  allTotal?: number;
  currency?: string | null;
  /** true: totalPrice gilt für den ganzen Aufenthalt, sonst je Nacht */
  isTotal?: boolean;
  priceWord?: boolean;
  priceStale?: boolean;
  priceFromDom?: boolean;
  discounted?: boolean;
  feesIncluded?: boolean;
  monthly?: boolean;
  lat?: number | null;
  lon?: number | null;
  coordsMissing?: boolean;
  multiUnit?: boolean;
  bedrooms?: number | null;
  beds?: number | null;
  baths?: number | null;
  sleeps?: number | null;
  maxGuests?: number;
  bedKinds?: Partial<Record<'double' | 'single' | 'sofa' | 'bunk', number>>;
  pro?: boolean;
  badges?: string[];
  image?: string | null;
  images?: string[];
  wishlisted?: boolean;
  /** 'state' (Seitendaten), 'dom' (Karte) oder 'state+dom' */
  source?: string;
}

/** Angaben aus der Adresse einer Airbnb-Suche. */
interface SearchParams {
  checkin: string | null;
  checkout: string | null;
  nights: number | null;
  /** Erwachsene und Kinder, ohne Babys */
  guests: number | null;
  adults: number | null;
  children: number | null;
  infants: number | null;
  pets: number | null;
  flexible: boolean;
}

/** Ein bewertetes Viertel aus dem Viertel-Finder. */
interface Area {
  total: number;
  name?: string;
  lat?: number | null;
  lon?: number | null;
  min?: number | null;
  minName?: string | null;
  /** Wertung je Mitreisendem, Reihenfolge wie Trip.people */
  scores?: number[];
}

/** Treffer von rank.areaFor. */
interface AreaMatch extends Area {
  /** Abstand in Metern; null bei Namenstreffer */
  dist: number | null;
  nearBorder?: boolean;
  approx?: boolean;
}

/** Die Reise, die bridge.js aus der Web-App übernimmt. */
interface Trip {
  savedAt: number;
  city?: string;
  checkin?: string;
  checkout?: string;
  nights?: number;
  budget?: number;
  people?: { name: string; type: string }[];
  wishes?: string[];
  areas?: Area[];
}

// Umgebung: Node (Tests) und Chrome-Erweiterung, ohne eigene Typpakete
declare function require(id: string): any;
declare const module: { exports: any };
declare const chrome: any;
