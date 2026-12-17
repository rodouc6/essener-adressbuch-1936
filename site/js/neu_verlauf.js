// Zurück-Taste der neuen Karte (reine Regeln, ohne DOM): welcher Schritt einen eigenen Eintrag im Verlauf des Browsers bekommt.
//   - Stadtteil, Filter, Färbung, Suche, Haus: je ein Eintrag. Kartenausschnitt, Grundkarte, Stadtplan 1935 und Zechen: keiner.
//   - Das Ausklappfeld hat einen eigenen Eintrag { feld, von }: „Zurück“ schließt zuerst das Feld (am Handy füllt es den Bildschirm)
//     und behält die Auswahl. Alles, was bei einem Besuch im Feld gewählt wird, ist ein einziger Schritt.
import { schreibe, ohneAusschnitt } from "./neu_zustand.js";

export function kern(z) { return schreibe({ ...ohneAusschnitt(z), karte: "positron", plan: 0, zechen: 0 }); }
export function feldStand(von) { return { feld: true, von }; }
export function feldUnberuehrt(stand, jetzt) { return !!(stand && stand.feld && stand.von === jetzt); }

// stand = history.state; jetzt, ziel = kern() der Adresse vorher und nachher; imFeld = das Ausklappfeld ist offen
export function schreibart(stand, jetzt, ziel, imFeld) {
  if (jetzt === ziel) return "ersetzen";
  if (imFeld && stand && stand.feld) return "ersetzen";
  return feldUnberuehrt(stand, jetzt) ? "ersetzen" : "neu";
}
