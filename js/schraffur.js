// Schraffur für Felder ohne Anteil auf den Flächenkarten (auswertung.html, vergleich.html).
// Prüfszenarien S08, S09, S12: Die Legende zeigte „unter 200 im Nenner: kein Anteil“ schraffiert, die Karte zeichnete diese
// Felder hellgrau durchscheinend; auf der grauen Grundkarte waren sie von „keine Häuser“ nicht zu unterscheiden.
export const SCHRAFFUR_ID = "schraffur";
export const SCHRAFFUR_FARBE = "#8b919c";   // dieselbe Farbe in der Legende (auswertung.css) und im Bild (bild.js)

// Kachel von g × g Pixeln: ein schräger Strich von zwei Pixeln Breite (von links unten nach rechts oben) auf durchsichtigem
// Grund. Aneinandergelegt läuft der Strich über die Ränder weiter. Rückgabe wie ImageData: { width, height, data }.
export function schraffurBild(g = 8) {
  const data = new Uint8ClampedArray(g * g * 4);
  const [r, gr, b] = [1, 3, 5].map((i) => parseInt(SCHRAFFUR_FARBE.slice(i, i + 2), 16));
  for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) {
    if ((x + y) % g >= 2) continue;
    const i = (y * g + x) * 4;
    data[i] = r; data[i + 1] = gr; data[i + 2] = b; data[i + 3] = 235;
  }
  return { width: g, height: g, data };
}

// Kartenebene über den Flächen: nur Felder der Klasse −1 (Nenner unter der Mindestzahl, aw_rechnen.js flaechen()).
export function schraffurEbene(quelle, id = "flaechen-ohne-anteil") {
  return { id, type: "fill", source: quelle, filter: ["==", ["get", "k"], -1], paint: { "fill-pattern": SCHRAFFUR_ID } };
}
// Bild und Ebene in eine MapLibre-Karte legen; vor: Ebene, unter der die Schraffur liegen soll (Feldränder bleiben sichtbar).
export function schraffurEinrichten(map, quelle, vor) {
  if (!map.hasImage(SCHRAFFUR_ID)) map.addImage(SCHRAFFUR_ID, schraffurBild(), { pixelRatio: 1 });
  map.addLayer(schraffurEbene(quelle), vor);
}
