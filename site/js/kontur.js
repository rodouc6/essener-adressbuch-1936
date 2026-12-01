// Kontur der Kartenpunkte (B18): helle Füllfarben verschwinden auf der hellen Grundkarte (Gelb #f0e442 1,19:1 gegen Positron),
// ein weißer Rand hilft dort nicht. Punkte, deren Farbe gegen die Grundkarte unter 3:1 bleibt (WCAG 1.4.11, Nicht-Text),
// bekommen deshalb einen dunklen Rand, die übrigen behalten den weißen, der überlappende Punkte trennt. Rein und ohne DOM.
import { kontrast } from "./popup.js";

export const GRUNDKARTE = "#f2f3f0";              // Hintergrund von Positron; Liberty (#f8f4f0) liegt um weniger als 0,1 darüber
export const KONTUR_DUNKEL = "rgba(17,24,39,.6)";  // auf Positron etwa #6c6e6f, 4,8:1
export const KONTUR_HELL = "#fff";

const HEX = /^#[0-9a-f]{6}$/i;
export function hell(farbe) { return HEX.test(String(farbe)) && kontrast(farbe, GRUNDKARTE) < 3; }
export function konturFarbe(farbe) { return hell(farbe) ? KONTUR_DUNKEL : KONTUR_HELL; }

// Die Ausgaben eines Farbausdrucks durch fn abbilden, Bedingungen bleiben: aus ["match", feld, "a", "#f0e442", "#c8c8c8"]
// wird ["match", feld, "a", fn("#f0e442"), fn("#c8c8c8")]. So bekommt jeder Punkt die Kontur zu seiner Füllfarbe, ohne dass
// MapLibre Farben vergleichen muss. Andere Ausdrücke (interpolate einer Skala) → fn(null).
export function abbilden(ausdruck, fn) {
  if (typeof ausdruck === "string") return fn(ausdruck);
  if (!Array.isArray(ausdruck)) return fn(null);
  const [op] = ausdruck;
  if (op === "match") return ausdruck.map((x, i) => (i >= 3 && i % 2 === 1) || i === ausdruck.length - 1 ? abbilden(x, fn) : x);
  if (op === "case") return ausdruck.map((x, i) => (i >= 2 && i % 2 === 0) || i === ausdruck.length - 1 ? abbilden(x, fn) : x);
  return fn(null);
}
