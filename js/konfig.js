// Konstanten der Karte. PLAN_FREIGEGEBEN: Stadtplan 1935 (geo.essen.de) als Overlay anbieten.
// Nutzung vom Amt für Geoinformation, Vermessung und Kataster der Stadt Essen am 2026-10-07
// genehmigt: Einbindung live über die Export-Schnittstelle des Dienstes, Quellenvermerk im Impressum.
export const STILE = {
  positron: "https://tiles.openfreemap.org/styles/positron",
  liberty: "https://tiles.openfreemap.org/styles/liberty",
};
export const FARBEN = { I: "#1d4ed8", II: "#ca8a04", III: "#c2410c", neutral: "#1f2937", treffer: "#dc2626", auswahl: "#111827",
  // Vergleich: Farbe je Platz in der Auswahl — Weinrot, Hellblau, Grün, Violett, Orange (Okabe-Ito/Tol). B42: alle Paare auch bei
  // Protanopie, Deuteranopie und Tritanopie mindestens ΔE00 18 auseinander (vorher Blau/Violett 0,5); dazu Gruppennummer 1–5.
  gruppen: ["#882255", "#56b4e9", "#117733", "#6d28d9", "#e69f00"],
  // Während einer Suche oder eines Vergleichs (B43): alle übrigen Punkte grau, auch die eines Themas — sonst kollidierten
  // Treffer- und Gruppenfarben mit Themenfarben (Gruppe 4 = Kirche/Stiftung, Treffer-Rot ≈ Industrie).
  gedimmt: "#6b7280" };
export const EBENEN = { I: "Einwohner", II: "Eigentümer", III: "Gewerbe" };
export const PRAEZISION = {
  // B72: sagen, worauf sich „hausgenau“ bezieht (wie auf der Über-Seite: heutige Hausnummer gefunden).
  haus: "hausgenau verortet (heutige Hausnummer auf heutiger Karte)",
  strasse: "Straße bekannt, Hausnummer nicht verortbar",
  stadtplan: "Punkt vom Stadtplan 1935, Straße heute verschwunden",
  unbekannt: "Präzision unbekannt (Daten nicht geladen)",
};
export const PLAN_FREIGEGEBEN = true;
// Ab dieser Zoomstufe tragen die Adresskacheln (adressen.pmtiles) alle Adressen; darunter dünnt tippecanoe sie aus
// (--drop-densest-as-needed), und die Karte zeigt unter Zoom 12 nur Häuser ab fünf Einträgen. Gleich der höchsten Kachelstufe
// (--maximum-zoom in pipeline/lib/karte_export.py, Test in tests/test_karte_export.py); nachgezählt 2026-12-02: Zoom 14 enthält
// 28 178 der 70 316 Adressen, Zoom 15 alle. Die Themenkacheln sind in jeder Stufe vollständig. Legende: B24.
export const ADRESSEN_VOLL_AB = 15;
// Wann die Kartenseite das Blatt (Bottom-Sheet) statt der seitlichen Sidebar zeigt (B52, B53): am Handy hochkant und unter
// 560 px Breite. Tablet hochkant (ab 700 px) und Handy quer (ab 560 px) bekommen die Sidebar. Dieselbe Bedingung steht in
// stil.css (@media) und im Inline-Skript von karte.html — bei Änderungen alle drei anpassen (Test in blatt.test.js).
export const BLATT_MEDIA = "(max-width: 699px) and (orientation: portrait), (max-width: 559px)";
// Werkstatt (werkstatt.html) ist noch nicht gebaut: solange false, zeigen Karte und Schlaglichter keinen Link dorthin,
// der auf eine 404-Seite führte (B80). Mit der Werkstatt auf true setzen.
export const WERKSTATT_FREIGEGEBEN = false;
export const STADTPLAN_EXPORT = "https://geo.essen.de/arcgis/rest/services/historischerverein/Stadtplan_1935/MapServer/export";
export const ESSEN_MITTE = [7.0131, 51.4556];
// Rechteck [[west, süd], [ost, nord]] der heutigen Stadtgrenze (Ausdehnung von daten/stadtteile.geojson, 2026-12-01:
// 6.894–7.134 / 51.357–51.534) plus etwa 5 km Rand. Ein Standort außerhalb führt nicht auf eine leere Karte (B22).
export const ESSEN_RAHMEN = [[6.82, 51.31], [7.21, 51.58]];
export const DES_PROJEKT = "https://des.genealogy.net/essen1936/";
// Faksimile in der DigiBib des CompGen: Bildnummer je Seite kommt aus daten/faksimile.json.
export const DIGIBIB_WERK = "https://www.digibib.genealogy.net/viewer/image/857439804_1936/";
export const DATEN = "daten/";
// Versionsmarke für Cache-Busting: "dev" lokal; werkzeuge/deploy.sh ersetzt sie im Schnappschuss durch den
// Commit-Hash, Lader hängt sie dann als ?v= an jede Daten-URL, die HTML-Seiten an Skripte und Stile.
export const VERSION = "c30191a";
// Ausschnitt des Startbilds site/bilder/startplan-1935-*.{webp,jpg} (1600 × 1066 px) in EPSG:3857 [xmin, ymin, xmax, ymax];
// derselbe Wert steht als STARTPLAN_BBOX in pipeline/lib/karte_export.py. ankerX/ankerY = background-position in stil.css
// (.startseite .hintergrund: 30 % center), damit die Kärtchen auf dem per „cover“ beschnittenen Bild richtig sitzen.
export const STARTPLAN = { bbox3857: [778322.27, 6701033.35, 782822.27, 6704033.35], seitenverhaeltnis: 1600 / 1066, ankerX: 0.3, ankerY: 0.5 };
