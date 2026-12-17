// Rechenkern des Vergleichs (vergleich.html), rein und ohne DOM.
// Eine Ebene bringt die Menge ihrer Häuser mit (Nummern in der Haustabelle); hier wird übereinandergelegt und gezählt.

// H: Zahl der Häuser; mengen: je Ebene die Hausnummern; sichtbar: je Ebene wahr/falsch (fehlend = alle sichtbar).
// maske[h]: Bit i gesetzt, wenn Haus h zur sichtbaren Ebene i gehört. Gezählt wird über die sichtbaren Ebenen:
// jeEbene (Häuser der Ebene), gesamt (in mindestens einer), mehrfach (in mindestens zwei),
// nur (Häuser, die allein in dieser Ebene liegen), paare ({ a, b, n }: Häuser in beiden Ebenen).
export function ueberlagere(H, mengen, sichtbar = null) {
  const maske = new Uint8Array(H), E = mengen.length, an = mengen.map((_, i) => !sichtbar || !!sichtbar[i]);
  mengen.forEach((menge, i) => { if (an[i]) for (const h of menge) maske[h] |= 1 << i; });
  const jeEbene = new Array(E).fill(0), nur = new Array(E).fill(0), gemeinsam = Array.from({ length: E }, () => new Array(E).fill(0));
  let gesamt = 0, mehrfach = 0;
  for (let h = 0; h < H; h++) {
    const m = maske[h];
    if (!m) continue;
    gesamt++;
    const dabei = [];
    for (let i = 0; i < E; i++) if (m & (1 << i)) { dabei.push(i); jeEbene[i]++; }
    if (dabei.length === 1) nur[dabei[0]]++; else mehrfach++;
    for (let x = 0; x < dabei.length; x++) for (let y = x + 1; y < dabei.length; y++) gemeinsam[dabei[x]][dabei[y]]++;
  }
  const paare = [];
  for (let a = 0; a < E; a++) for (let b = a + 1; b < E; b++) if (an[a] && an[b]) paare.push({ a, b, n: gemeinsam[a][b] });
  return { maske, jeEbene, nur, gesamt, mehrfach, paare };
}

// Kartenzeichen je Haus: ein Kreis je Ebene, zu der das Haus gehört. Liegt es in mehreren, werden die Kreise ineinander
// gesetzt (außen die erste Ebene, innen die letzte), jeder Ring gleich breit: f ist der Halbmesser als Anteil des vollen.
// Gibt { h, e, f, rang }-Einträge zurück; rang steigt nach innen (innere Kreise werden zuletzt gezeichnet).
export function ringe(maske, ebenen) {
  const teile = [];
  for (let h = 0; h < maske.length; h++) {
    const m = maske[h];
    if (!m) continue;
    const dabei = [];
    for (let i = 0; i < ebenen; i++) if (m & (1 << i)) dabei.push(i);
    dabei.forEach((e, j) => teile.push({ h, e, f: (dabei.length - j) / dabei.length, rang: j }));
  }
  return teile;
}

// Fünf gleich stark besetzte Klassen wie in der Auswertung (aw_rechnen.js, flaechen): vier Grenzen über die Werte.
export function quintile(werte) {
  const s = [...werte].sort((a, b) => a - b);
  return [0.2, 0.4, 0.6, 0.8].map((p) => s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0);
}
export function klasse(w, grenzen) { let k = 0; while (k < 4 && w > grenzen[k]) k++; return k; }
// Gemeinsame Grenzen über mehrere Flächenkarten: flaechenListe = Ergebnisse von flaechen() (aw_rechnen.js).
// Nur sinnvoll, wenn alle dasselbe messen (alle Anteile oder alle Zahlen); sonst null.
export function gemeinsameGrenzen(flaechenListe) {
  if (!flaechenListe.length || new Set(flaechenListe.map((F) => !!F.anteil)).size > 1) return null;
  const werte = [];
  for (const F of flaechenListe) for (let f = 0; f < F.felder; f++) { const x = F.feld(f); if (x.k >= 0) werte.push(x.w); }
  return werte.length ? quintile(werte) : null;
}

// Vergleich mit der Stadt (Standortquotient; Entscheidung Christos 2026-12-17, S12.F3): Anteil im Feld geteilt durch den
// Anteil in der ganzen Stadt. Feste Grenzen, auf beiden Seiten von 1 gleich weit (halb so viel ↔ doppelt so viel), damit
// dieselbe Farbe auf jeder Karte dasselbe heißt.
export const STADT_GRENZEN = [0.5, 0.8, 1.25, 2];
// Anteil der Auswahl in der ganzen Stadt, ohne den Stadtteilfilter. R: Ergebnis von rechne() (aw_rechnen.js).
export function stadtAnteil(R) {
  let oben = 0, unten = 0;
  for (let h = 0; h < R.bezugStadt.length; h++) { oben += R.nHausStadt[h]; unten += R.bezugStadt[h]; }
  return unten ? oben / unten : 0;
}
// Geht nur, wenn jede Karte einen Anteil zeigt und die Auswahl in der Stadt vorkommt.
export const stadtMoeglich = (flaechenListe, anteile) => flaechenListe.length > 0 && flaechenListe.every((F, i) => F.anteil && anteile[i] > 0);
