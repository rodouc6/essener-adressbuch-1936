// Filter der Sidebar (Stadtteil, Präzision) auf eine Treffermenge anwenden (B30): Trefferkopf, Liste, Vergleichsleiste und
// CSV zeigen dieselben Häuser wie die Trefferebene der Karte (karte.js setzeFilter: Präzision und Stadtteil). Rein, ohne DOM.
import { STANDARD } from "./zustand.js";

// Wortlaut wie die Kästchen im Filter (sidebar.js) — auch in der CSV-Spalte praezision (B46).
export const PRAEZ_TEXT = { haus: "hausgenau", strasse: "nur Straße", stadtplan: "Stadtplan 1935" };

export function filterAktiv(z) {
  return !!(z && (z.stadtteil || (z.praez && z.praez.length < STANDARD.praez.length)));
}

// „Stadtteil Bredeney“, „Präzision: hausgenau“, beides mit „ · “; leer ohne Filter.
export function filterText(z) {
  if (!filterAktiv(z)) return "";
  const teile = [];
  if (z.stadtteil) teile.push(`Stadtteil ${z.stadtteil}`);
  if (z.praez.length < STANDARD.praez.length) teile.push(`Präzision: ${STANDARD.praez.filter((p) => z.praez.includes(p)).map((p) => PRAEZ_TEXT[p]).join(", ")}`);
  return teile.join(" · ");
}

// Wie die Trefferebene der Karte: Stufe unter den gewählten Präzisionen, Stadtteil gleich. Ohne Kurzindex-Eintrag ist die
// Adresse unbekannt — sie fällt nur heraus, wenn ein Filter gesetzt ist (die Karte zeigt sie ohnehin nicht).
export function adressePasst(e, z) {
  if (!filterAktiv(z)) return true;
  if (!e) return false;
  return z.praez.includes(e.stufe) && (!z.stadtteil || e.stadtteil === z.stadtteil);
}

const summe = (zaehler) => [...zaehler.values()].reduce((a, b) => a + b, 0);
function teilmenge(ids, zaehler, behalten) {
  const neu = ids.filter(behalten);
  return { adressIds: neu, zaehler: new Map(neu.map((id) => [id, zaehler.get(id)])) };
}

// Gefilterte Kopie des Ergebnisses (suche.js treffer()). Ohne Filter dasselbe Objekt. Mit Filter trägt die Kopie
// `filter` = { text, stadtweit: { haeuser, n } } und jede Gruppe `stadtweit` = { haeuser, eintraege } für die Leiste;
// n zählt wie der Trefferkopf (Personen bzw. Summe der Zähler).
export function gefiltert(ergebnis, eig, z) {
  if (!ergebnis || !filterAktiv(z)) return ergebnis;
  const behalten = (id) => adressePasst(eig.get(id), z);
  const n = (e) => (e.personen ? e.personen.length : summe(e.zaehler));
  const t = teilmenge(ergebnis.adressIds, ergebnis.zaehler, behalten);
  const aus = { ...t, personen: ergebnis.personen ? ergebnis.personen.filter((p) => behalten(p.adressId)) : ergebnis.personen };
  const neu = { ...ergebnis, ...aus, filter: { text: filterText(z), stadtteil: z.stadtteil || "", stadtweit: { haeuser: ergebnis.adressIds.length, n: n(ergebnis) } } };
  if (ergebnis.gruppen) {
    neu.gruppen = ergebnis.gruppen.map((g) => ({ ...g, ...teilmenge(g.adressIds, g.zaehler, behalten), stadtweit: { haeuser: g.adressIds.length, eintraege: summe(g.zaehler), adressIds: g.adressIds, zaehler: g.zaehler } }));
  }
  // Straße: die Summe der Einträge im Index gilt für die ganze Straße; gefiltert nur, wenn die Zahl je Haus bekannt ist.
  if (ergebnis.strasse) neu.strasse = { ...ergebnis.strasse, zeilen: ergebnis.strasse.jeHaus ? summe(t.zaehler) : null };
  return neu;
}
