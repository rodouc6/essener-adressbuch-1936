// Blatt am Handy (Bottom-Sheet, B49): Stufen, Höhen und Bedienung des Griffs als reine Funktionen ohne DOM.
// Tippen, Enter und Leertaste schalten der Reihe nach weiter (griff → halb → voll → griff), damit jede Stufe auch ohne
// Ziehen erreichbar ist (WCAG 2.5.7); Pfeiltasten und Ziehen wählen gezielt die nächste Stufe in einer Richtung.
export const STUFEN = ["griff", "halb", "voll"];

// Höhen wie in stil.css (.sidebar[data-stufe]); hoehe = Fensterhöhe (innerHeight).
export function stufenHoehen(hoehe) {
  return { griff: 120, halb: 0.45 * hoehe, voll: 0.92 * hoehe };
}

export function naechsteStufe(s) {
  const i = STUFEN.indexOf(s);
  return STUFEN[(i + 1) % STUFEN.length];
}

// Tastatur am Griff: ↑/↓ eine Stufe größer bzw. kleiner (am Ende bleibt es stehen), Pos1 = eingeklappt, Ende = ganz offen.
// Enter und Leertaste löst der Knopf selbst als Klick aus. Andere Tasten: null.
export function stufeFuerTaste(s, taste) {
  const i = Math.max(0, STUFEN.indexOf(s));
  if (taste === "ArrowUp") return STUFEN[Math.min(i + 1, STUFEN.length - 1)];
  if (taste === "ArrowDown") return STUFEN[Math.max(i - 1, 0)];
  if (taste === "Home") return STUFEN[0];
  if (taste === "End") return STUFEN[STUFEN.length - 1];
  return null;
}

// Ab dieser Zugstrecke (px) gilt eine Geste als Wunsch nach einer anderen Stufe; darunter rastet das Blatt zurück.
export const ZUG_SCHWELLE = 30;

// Stufe nach dem Ziehen am Griff: dy = Weg des Fingers in px (negativ = nach oben). Das Blatt rastet in der Stufe ein,
// deren Höhe der losgelassenen Höhe am nächsten liegt, mindestens aber eine Stufe weiter in Zugrichtung.
export function stufeNachZug(start, dy, hoehen) {
  if (Math.abs(dy) < ZUG_SCHWELLE) return start;
  const h = hoehen[start] - dy;
  let ziel = STUFEN.reduce((a, b) => (Math.abs(hoehen[b] - h) < Math.abs(hoehen[a] - h) ? b : a));
  const i = STUFEN.indexOf(start), j = STUFEN.indexOf(ziel);
  if (dy < 0 && j <= i) ziel = STUFEN[Math.min(i + 1, STUFEN.length - 1)];
  if (dy > 0 && j >= i) ziel = STUFEN[Math.max(i - 1, 0)];
  return ziel;
}

// Beschriftung des Griffs für Screenreader: Zustand und was ein Tippen bewirkt.
const BESCHRIFTUNG = {
  griff: "Ergebnisblatt eingeklappt – antippen zum halben Öffnen",
  halb: "Ergebnisblatt halb offen – antippen zum ganzen Öffnen",
  voll: "Ergebnisblatt ganz offen – antippen zum Einklappen",
};
export function griffBeschriftung(s) { return BESCHRIFTUNG[s] || BESCHRIFTUNG.halb; }
