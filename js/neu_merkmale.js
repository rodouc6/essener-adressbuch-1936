// Merkmale der Karte mit Mehrfachauswahl (karte.html): wonach sich filtern und einfärben lässt, mit Texten und Farben.
// Ein Filtermodell (Anwendungsfälle F3–F7): innerhalb eines Merkmals genügt einer der gewählten Werte, zwischen den Merkmalen
// müssen alle erfüllt sein. „Einfärben nach“ wählt, welches Merkmal die Farbe der Punkte bestimmt.
import { EBENEN, FARBEN } from "./konfig.js";
import { KATEGORIEN, STELLUNGEN } from "./kategorien.js";
import { istEinzel } from "./eigentuemer_wahl.js";
import { STELLUNG, BESITZ, BERGBAU, GEWERBE_TEXT } from "./ansicht.js";

export const MAX_GRUPPEN = FARBEN.gruppen.length;
export const GRAU = "#9ca3af";          // Wert ohne eigene Farbe (mehr als fünf Gruppen, nichts gewählt)
export const GLEICHSTAND = "#ffffff";   // zwei oder mehr Werte gleich häufig im Haus: keine Farbe behaupten (Christos 2026-12-17, S05.F2)
export const OHNE = "#c8c8c8";          // ungeprüft, wie in den Themen der bisherigen Karte (farbe.sonst)
const farben = (tabelle) => Object.fromEntries(Object.entries(tabelle).map(([k, v]) => [k, v[1]]));

// 15 Branchen: gerechnete Palette (werkzeuge/farbpruefung_palette_suchen.py auf dem Zweig seitenleiste-mockups, gierige Suche):
// kleinster Abstand ΔE00 10,8 unter normalem Sehen, Protanopie, Deuteranopie und Tritanopie. Die Schwelle 18 der Gruppenfarben
// (B42) erreichen höchstens etwa acht Farben; deshalb gelten bei ein bis fünf gewählten Branchen die geprüften Gruppenfarben.
export const BRANCHE_FARBE = { bergbau: "#494949", metall_maschinen: "#b64900", bau: "#6d2400", holz_moebel: "#92926d", textil_bekleidung: "#6d246d",
  lebensmittel: "#246d49", handel: "#2449b6", gastgewerbe: "#ff9200", verkehr_bahn_post: "#00dbdb", finanzen_recht: "#926dff", verwaltung: "#6d6d92",
  gesundheit: "#6d9292", bildung_kultur_kirche: "#92b6ff", haus_reinigung: "#b6b692", sonstige: "#926d6d" };

// k: Schlüssel in der Haustabelle; param: Name in der Adresse der Seite; art "code": ein Wert je Haus, "zahl": je Wert eine Zählspalte.
// person: zählt Einwohner (Teil I). hausklasse: Merkmal der Haustabelle mit der Klasse des Hauses, nach der die Karte färbt,
// solange kein Wert gewählt ist. rang: die Reihenfolge der Werte ist ein Rang, das Haus trägt die Farbe des höchsten.
export const MERKMALE = [
  { k: "stadtteil", param: "stadtteil", titel: "Stadtteil", art: "code", suche: true,
    hinweis: "Heutige Stadtteilgrenzen. Mehrere Stadtteile lassen sich zusammen wählen." },
  { k: "teil", param: "teil", titel: "Buchteil", art: "zahl", inZeile: true, text: EBENEN, farbe: { I: FARBEN.I, II: FARBEN.II, III: FARBEN.III } },
  { k: "stellung", param: "stellung", titel: "Stellung im Beruf", kurz: "Stellung", art: "zahl", person: true, faerbbar: true, hausklasse: "stellung",
    text: STELLUNGEN, farbe: { ...farben(STELLUNG), unbestimmt: "#6b7280", gemischt: "#ffffff", ungeprueft: OHNE },
    hinweis: "Die Position im Beruf, nicht das Fach: Arbeiter, Angestellte, Beamte, Selbständige … Aus der Berufsangabe der Einwohner (Teil I) abgeleitet; wer keine geprüfte Berufsangabe hat, zählt als „unbestimmt“. Über Einkommen sagt sie nichts." },
  { k: "hgruppe", param: "gruppe", titel: "Berufsgruppe", art: "zahl", person: true, suche: true, faerbbar: true,
    hinweis: "Das Tätigkeitsfeld der Einwohner (Teil I): Bergbau, Metall, Handel … Bis zu fünf Gruppen erscheinen in eigenen Farben." },
  { k: "bergbau", param: "bergbau", titel: "Rang im Bergbau", kurz: "Bergbau", art: "zahl", person: true, faerbbar: true, rang: true,
    text: Object.fromEntries(Object.entries(BERGBAU).map(([k, v]) => [k, v[0]])), farbe: farben(BERGBAU),
    hinweis: "Einwohner (Teil I) mit einem Bergbauberuf, nach Gruppe: Leitung und Beamte, Aufsicht, Belegschaft, Berginvaliden. Die Zechen lassen sich rechts über die Kartenebenen einblenden." },
  { k: "besitz", param: "besitz", titel: "Eigentümer des Hauses", kurz: "Eigentümer", art: "code", faerbbar: true, suche: true, einzeln: true,
    text: KATEGORIEN, farbe: { ...farben(BESITZ), gemischt: "#ffffff", ungeprueft: OHNE },
    hinweis: "Wem das Haus gehörte, nach Art des Eigentümers (Teil II), einschließlich der Häuser aus Hausnummernspannen." },
  { k: "branche", param: "branche", titel: "Branche", art: "zahl", faerbbar: true, text: GEWERBE_TEXT, farbe: BRANCHE_FARBE, gruppenBisFuenf: true,
    hinweis: "Betriebe des Branchenverzeichnisses (Teil III); jeder Betrieb zählt einmal je Branche. Bis zu fünf Branchen erscheinen in geprüften Farben." },
];
export const merkmal = (k) => MERKMALE.find((m) => m.k === k) || null;
export const AUSKLAPPBAR = MERKMALE.filter((m) => !m.inZeile);
// Reihenfolge der Schalter „Einfärben nach“: "" = einheitlich, "suche" = nach Suchmarke.
export const EINFAERBEN = ["", "suche", ...MERKMALE.filter((m) => m.faerbbar).map((m) => m.k)];

// Anzeigename eines Werts. namen: Bezeichnungen der Berufsgruppen aus daten/hauptgruppen.json ({ B21: { kurz, bezeichnung } }).
export function wertText(m, wert, namen = {}) {
  if (!wert) return "ohne Angabe";
  if (m.text && m.text[wert]) return m.text[wert];
  if (m.k === "hgruppe") { const n = namen[wert]; return (n && (n.kurz || n.bezeichnung)) || (wert === "ungeprueft" ? "ohne geprüften Beruf" : wert); }
  return wert;
}

// Geprüfte Gruppenfarben (höchstens fünf, B42) statt fester Farben: Merkmale ohne feste Farben immer, Branchen bei ein bis fünf gewählten.
export function mitGruppenfarben(m, gewaehlt = []) {
  // Einzelne Eigentümer haben keine feste Farbe: Sobald einer gewählt ist, gelten die Gruppenfarben für alle gewählten Werte.
  if (m.einzeln && gewaehlt.some((w) => istEinzel(m, w))) return true;
  return !m.farbe || (!!m.gruppenBisFuenf && gewaehlt.length >= 1 && gewaehlt.length <= MAX_GRUPPEN);
}
// Farbe eines Werts auf Karte und in der Legende. gewaehlt: die gewählten Werte des Merkmals in der Reihenfolge der Wahl.
export function wertFarbe(m, wert, gewaehlt = []) {
  if (!mitGruppenfarben(m, gewaehlt)) return m.farbe[wert] || (wert ? GRAU : OHNE);
  const platz = gewaehlt.indexOf(wert);
  return platz >= 0 && platz < MAX_GRUPPEN ? FARBEN.gruppen[platz] : GRAU;
}
