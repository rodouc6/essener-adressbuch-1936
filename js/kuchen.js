// Nah herangezoomt zeigt jeder Kartenpunkt als Kuchen, wer dort verzeichnet ist. Jeder
// Einwohnereintrag (Teil I) ist ein gleich großes Stück in der Farbe seines Werts; so sieht man Anteil und Anzahl zugleich.
// Häuser mit derselben Koordinate (meist nur straßengenau Verortetes) liegen übereinander und werden zu einem Kuchen
// zusammengezählt, die Zahl der Häuser steht daran. Rein bis auf maleKuchen (braucht ein Canvas).
import { wertFarbe, mitGruppenfarben, OHNE } from "./neu_merkmale.js";

export const KUCHEN_AB = 16.5;             // Zoomstufe: darunter Punkte mit einer Farbe, ab hier Kuchen
export const UEBRIGE = "#dcdcdc";          // Einwohner mit keinem der gewählten Werte
export const EINZELN_BIS = 12;             // bis so viele Einwohner sind die Stücke einzeln abgesetzt, darüber nur die Gruppen
export const KUCHEN_R = 16;                // Radius des Bildes in CSS-Pixeln bei Symbolgröße 1
// Quellenwert und Grenzen der Gattung, am Essener Band geprüft (Teil I, 17.12.2026): höchstens 5 % der Einträge sind weitere
// Personen gleichen Nachnamens an derselben Adresse; von 25 häufigen Frauenvornamen sind 62 % Witwen, 23 % ohne Standvermerk
// (fast immer mit Beruf); „Hausangest.“ kommt dreimal vor. Untermieter sind am Band nicht prüfbar und deshalb nicht genannt. Syré
// beschreibt badische Adressbücher: allgemeiner Einstieg, kein Beleg für Essen (dort Vollerfassung samt Kindern ab Ende 19. Jh.). Einträge je Einwohner: ueber.html#erfassung (28–29, mit H–J 32).
export const KUCHEN_HINWEIS = "<h3>Was das Adressbuch zeigt und was nicht</h3>" +
  "<p>Ein Adressbuch ist ein gedrucktes Nachschlagewerk, keine Volkszählung. Es nennt in der Regel den <b>Haushaltsvorstand</b> mit Beruf und Adresse, seltener weitere Erwachsene mit eigenem Beruf.</p>" +
  "<p><b>Frauen</b> sind kaum sichtbar: Sie erscheinen vor allem als Witwen, seltener mit eigenem Beruf. Ehefrauen, Kinder und Hausangestellte fehlen in der Regel. Wer umzog oder sich nicht anmeldete, kann ebenfalls fehlen oder unter der alten Adresse stehen.</p>" +
  "<p>Der Kuchen zeigt also, wer im Haus <b>verzeichnet</b> ist, nicht, wer dort lebte. Auf 100 Einwohner kommen in Essen rund 30 Einträge.</p>" +
  "<p class=\"quelle\">Angaben zu Essen: eigene Auszählung. Zur Quellengattung allgemein, am Beispiel Karlsruhe: Ludger Syré, <a href=\"https://www.leo-bw.de/themenmodul/sudwestdeutsche-archivalienkunde/archivaliengattungen/register/adressbucher\" target=\"_blank\" rel=\"noopener\">Adressbücher</a>, LEO-BW, Stand 18.1.2018.</p>";
const VORSATZ = "kuchen|";

// Lässt sich nach diesem Merkmal ein Kuchen zeichnen? Nur Personenmerkmale; Berufsgruppen haben erst mit einer Wahl Farben.
export function kuchenMoeglich(m, wahl) { return !!m && !!m.person && (!mitGruppenfarben(m, wahl) || wahl.length > 0); }

// Stücke für die Häuser hs: [{ wert, farbe, n }], in der festen Reihenfolge der Werte, die Übrigen zuletzt.
export function kuchenTeile(T, m, wahl, hs) {
  const { werte, sp } = T.zahl[m.k], alle = T.zahl.teil.sp[T.zahl.teil.werte.indexOf("I")];
  let gesamt = 0, summe = 0;
  for (const h of hs) gesamt += alle[h];
  const teile = [];
  for (let c = 0; c < werte.length; c++) {
    if (wahl.length && !wahl.includes(werte[c])) continue;
    let n = 0;
    for (const h of hs) n += sp[c][h];
    if (n) { teile.push({ wert: werte[c], farbe: wertFarbe(m, werte[c], wahl), n }); summe += n; }
  }
  if (gesamt > summe) teile.push({ wert: null, farbe: wahl.length || m.rang ? UEBRIGE : OHNE, n: gesamt - summe });
  return { teile, gesamt: Math.max(gesamt, summe) };
}

// Name des Bildes = seine Zusammensetzung; gleiche Häuser teilen sich ein Bild, gezeichnet wird erst, was im Ausschnitt liegt.
export const kuchenName = (teile, ungenau) => VORSATZ + (ungenau ? 1 : 0) + "|" + teile.map((t) => `${t.farbe}:${t.n}`).join(",");
export function liesKuchenName(name) {
  if (!String(name).startsWith(VORSATZ)) return null;
  const [, u, rest] = name.split("|");
  return { ungenau: u === "1", teile: rest.split(",").map((s) => { const i = s.lastIndexOf(":"); return { farbe: s.slice(0, i), n: Number(s.slice(i + 1)) }; }) };
}

// Zusatz am Sammelpunkt: wie viele Häuser, und ob ihre Lage bekannt ist. Stufen: haus (Hausnummer gefunden), strasse (nur die
// Straße bekannt), stadtplan (Straße verschwunden, Punkt von Hand am Stadtplan 1935 gesetzt).
export function sammelText(T, hs) {
  if (hs.length < 2) return "";
  const st = T.code.stufe, unbekannt = hs.filter((h) => st.werte[st.nr[h]] === "strasse").length, zahl = `${hs.length.toLocaleString("de-DE")} Häuser`;
  if (unbekannt === hs.length) return `${zahl},\ngenaue Lage unbekannt`;
  if (unbekannt) return `${zahl}, Lage bei\n${unbekannt.toLocaleString("de-DE")} davon unbekannt`;
  return hs.some((h) => st.werte[st.nr[h]] === "stadtplan") ? `${zahl},\nLage nach Stadtplan 1935` : zahl;
}

// Ein Punkt je Koordinate mit den Häusern der Auswahl.
export function kuchenFeatures(T, m, wahl, treffer, inAuswahl) {
  const haus = T.code.stufe.werte.indexOf("haus"), gesehen = new Set(), features = [];
  for (const h of treffer) {
    const o = T.ort[h];
    if (gesehen.has(o)) continue;
    gesehen.add(o);
    const hs = T.amOrt[o].filter((x) => inAuswahl.has(x));
    const { teile, gesamt } = kuchenTeile(T, m, wahl, hs);
    if (!gesamt) continue;
    features.push({ type: "Feature", geometry: { type: "Point", coordinates: [T.lng[h], T.lat[h]] },
      properties: { h, n: gesamt, k: hs.length, t: sammelText(T, hs), i: kuchenName(teile, hs.some((x) => T.code.stufe.nr[x] !== haus)) } });
  }
  return features;
}

export function maleKuchen(name, dichte = 4) {
  const k = liesKuchenName(name);
  if (!k) return null;
  const halb = KUCHEN_R + 2, px = 2 * halb * dichte, cv = document.createElement("canvas");
  cv.width = cv.height = px;
  const g = cv.getContext("2d", { willReadFrequently: true }), n = k.teile.reduce((s, t) => s + t.n, 0);
  g.scale(dichte, dichte); g.translate(halb, halb);
  let w = -Math.PI / 2;
  const schnitte = [];
  for (const t of k.teile) {
    const bis = w + (2 * Math.PI * t.n) / n;
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, KUCHEN_R, w, bis); g.closePath(); g.fillStyle = t.farbe; g.fill();
    if (n <= EINZELN_BIS) for (let j = 0; j < t.n; j++) schnitte.push(w + ((bis - w) * j) / t.n); else schnitte.push(w);
    w = bis;
  }
  if (schnitte.length > 1) { g.strokeStyle = "#fff"; g.lineWidth = 1.3; for (const s of schnitte) { g.beginPath(); g.moveTo(0, 0); g.lineTo(KUCHEN_R * Math.cos(s), KUCHEN_R * Math.sin(s)); g.stroke(); } }
  g.beginPath(); g.arc(0, 0, KUCHEN_R, 0, 2 * Math.PI); g.strokeStyle = "#374151"; g.lineWidth = k.ungenau ? 1.8 : 1.1; if (k.ungenau) g.setLineDash([3.5, 3]); g.stroke();
  return { bild: g.getImageData(0, 0, px, px), dichte };
}
