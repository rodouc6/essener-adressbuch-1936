// Fester Hinweisblock und Schriftmaß der Bildblätter (Prüfbericht Berichte/Pruefung-Bildblaetter_2026-12-17.md im Vault; Freigabe
// Christos 2026-12-17): Ein Blatt wird ohne die Webseite weitergegeben und muss allein verständlich sein. Rein, ohne DOM.
import { KARTE } from "./zitat.js";

const proz = (w) => `${(100 * w).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
export const prozentText = proz;
export const undListe = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} und ${l[l.length - 1]}`);

// Vergrößerung der Schrift, damit die kleinste Zeile (10 Punkte auf dem Blatt) im Druck auf A4 hochkant bei 17 cm Textbreite noch
// 8 pt misst. breite: Breite des ganzen Blatts in Bildschirmpunkten.
export const schriftFuer = (breite) => Math.max(1, (8 * breite) / ((17 / 2.54) * 72 * 10));

// fehl: [{ titel, quoten: [[Name, Anteil ohne bestimmbare Angabe]], zusatz }] je verwendetem Merkmal aus der Berufsangabe.
// punkte: Blatt mit Punktkarten; lesehilfe: zusätzlicher Absatz oder "".
export function hinweisBlock({ fehl = [], punkte = false, lesehilfe = "", stand = "", datum = "", adresse = "" }) {
  const b = [];
  if (lesehilfe) b.push({ kopf: "Lesehilfe:", text: lesehilfe });
  b.push({ kopf: "Was gezählt ist:", text: "Einträge des Adressbuchs, keine Volkszählung. Das Einwohnerverzeichnis nennt in der Regel die Haushaltsvorstände; Ehefrauen und Kinder fehlen meist. Nachnamen mit H, I und J fehlen dort fast ganz in der Transkription (geschätzt 23.000 Einträge)." });
  for (const f of fehl) b.push({ kopf: `${f.titel}:`, text: `vom Projekt aus der Berufsangabe abgeleitet, zum Teil automatisch. Nicht bestimmbar und deshalb nicht mitgerechnet: ${f.quoten.map(([n, w]) => `${n} ${proz(w)}`).join(", ")}.${f.zusatz ? ` ${f.zusatz}` : ""}` });
  b.push({ kopf: "Karte:", text: `heutige Straßen und Stadtteilgrenzen, nicht die von 1936.${punkte ? " Ein Punkt steht für ein Haus; ist nur die Straße bekannt, liegen mehrere Häuser übereinander." : " Gezählt sind nur Einträge, deren Adresse sich verorten ließ."}` });
  b.push({ kopf: "Zitieren:", text: `Rodouniklis, Christos: ${KARTE}.${stand ? ` Datenstand ${stand},` : ""} erstellt am ${datum}. ${adresse}` });
  return b;
}

// Quellenzeile der Blätter; der Datenstand steht schon im Zitat. grund: Quellenangaben der Grundkarte.
export const quellenZeile = (quelle, transkription, grund) => `Daten: ${quelle}; Transkription: ${transkription}. Grundkarte: ${grund.join(" · ")} (openstreetmap.org/copyright).`;

// Die höchsten und niedrigsten Anteile der Stadtteile. F: Ergebnis von flaechen() (aw_rechnen.js), namen[f]: Name des Feldes.
export function spanne(F, namen, je = 3) {
  const alle = [];
  for (let f = 0; f < F.felder; f++) { const x = F.feld(f); if (x.k >= 0 && namen[f]) alle.push({ name: namen[f], anteil: x.w }); }
  alle.sort((a, b) => b.anteil - a.anteil || a.name.localeCompare(b.name, "de"));
  const n = Math.min(je, Math.floor(alle.length / 2));
  return { hoch: alle.slice(0, n), tief: n ? alle.slice(-n).reverse() : [], anzahl: alle.length };
}
// Große Gruppen können nicht beliebig weit über dem Stadtwert liegen (höchstens 100 %): Ihre Karte wirkt gleichmäßiger, als sie ist.
// ebenen: [{ name, stadt, spanne }]
export function obergrenzeText(ebenen) {
  return ebenen.filter((e) => e.stadt > 0.5 && e.spanne.anzahl > 1).map((e) =>
    `Die Gruppe „${e.name}“ macht schon stadtweit ${proz(e.stadt)} aus und kann höchstens das ${(1 / e.stadt).toLocaleString("de-DE", { maximumFractionDigits: 1 })}-Fache erreichen. Die Karte wirkt deshalb gleichmäßiger, als die Spanne von ${proz(e.spanne.tief[0].anteil)} bis ${proz(e.spanne.hoch[0].anteil)} zeigt.`).join(" ");
}
