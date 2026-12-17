// Rechenkern der Auswertung (auswertung.html): ein Durchgang über alle Einträge. Rein und ohne DOM.
// E: Eintragstabelle (aw_daten.js), merkmale: MERKMALE aus aw_daten.js, wahl: { Merkmal: [Werte] }.
//
// Begriffe
//   Auswahl      Einträge, die JEDES Merkmal mit gewählten Werten erfüllen (innerhalb eines Merkmals genügt ein Wert).
//   Bezug        Wozu die Auswahl ins Verhältnis gesetzt wird: Einträge in denselben Häusern (Stadtteil, Verortung,
//                Eigentümerklasse) und Buchteilen, die zu jedem sonst gewählten Merkmal einen bestimmten Wert tragen. Wer
//                keine bestimmbare Stellung hat, kann kein „Arbeiter“ sein und zählt deshalb auch im Nenner nicht.
//                Ausnahme: Merkmale mit m.leer (Stand). Dort ist „kein Vermerk“ selbst eine Angabe; wer keinen trägt,
//                zählt im Nenner mit (Prüfszenario S10: sonst wären 75,6 % der Einträge Witwen statt 9,6 %).
//   Stadtwert    dieselbe Auswahl ohne den Stadtteilfilter (Vergleich eines Stadtteils mit der ganzen Stadt).
//   Zahl je Wert Einträge mit diesem Wert bei sonst gleicher Auswahl: die Wahl im Merkmal selbst bleibt außer Acht. So zeigt
//                das Blatt auch bei gewählter Stellung „Arbeiter“ die ganze Verteilung der Stellungen, der gewählte Wert
//                ist markiert. Bei Merkmalen des Hauses (Stadtteil, Verortung, Eigentümerklasse) zählen Häuser.
//   Betriebe     Bei Branche und Rubrik zählt ein Betrieb im Haus einmal (Spalte „zaehlt“), nicht jede seiner Zeilen.
import { spalte } from "./aw_daten.js";
import { einzelMaske } from "./eigentuemer_wahl.js";

const plaetze = (werte, gewaehlt) => (gewaehlt || []).map((w) => werte.indexOf(w)).filter((c) => c > 0);

export function rechne(E, merkmale, wahl = {}) {
  const n = E.n, F = merkmale.length;
  const sp = merkmale.map((m) => spalte(E, m).nr), werte = merkmale.map((m) => spalte(E, m).werte);
  const gewaehlt = merkmale.map((m, f) => plaetze(werte[f], wahl[m.k]));
  const einzel = merkmale.map((m) => (m.einzeln && E.T ? einzelMaske(E.T, m, wahl[m.k]) : null));   // einzeln gewählte Eigentümer, je Haus
  const aktiv = gewaehlt.map((g, f) => g.length > 0 || !!einzel[f]);
  const maske = werte.map((w, f) => { const a = new Uint8Array(w.length); for (const c of gewaehlt[f]) a[c] = 1; return a; });
  const fehl = merkmale.map((m, f) => (m.fehl ? werte[f].indexOf(m.fehl) : -1));
  const leerZaehlt = merkmale.map((m) => !!m.leer);
  const gewicht = merkmale.map((m) => m.gewicht || 0);
  const iSt = merkmale.findIndex((m) => m.k === "stadtteil"), iTeil = merkmale.findIndex((m) => m.k === "teil");
  const aktive = merkmale.map((m, f) => f).filter((f) => aktiv[f]);
  const bitSt = iSt >= 0 && aktiv[iSt] ? 1 << iSt : 0;
  // Rahmen: Merkmale des Hauses und der Buchteil. Sie bestimmen, wo gezählt wird, nicht was.
  let rahmenBits = 0;
  for (const f of aktive) if (merkmale[f].haus || f === iTeil) rahmenBits |= 1 << f;
  const inhalt = aktive.filter((f) => !merkmale[f].haus && f !== iTeil);
  // Betriebe statt Zeilen, sobald nach Branche oder Rubrik gewählt ist
  let auswahlBit = 0;
  for (const f of inhalt) auswahlBit |= gewicht[f];
  const zahl = werte.map((w) => new Uint32Array(w.length));      // je Wert: bei sonst gleicher Auswahl
  const stadt = werte.map((w) => new Uint32Array(w.length));     // je Wert: bei sonst gleicher Auswahl, ohne den Stadtteilfilter
  const H = E.ab.length - 1, haus = E.haus, zaehlt = E.zaehlt;
  const nHaus = new Uint16Array(H), bezug = new Uint16Array(H), nHausStadt = new Uint16Array(H), bezugStadt = new Uint16Array(H), inAuswahl = new Uint8Array(H);
  // Merkmale des Hauses: Häuser statt Einträge zählen (ein großes Haus wöge sonst vielfach). Je Merkmal eine Flagge je Haus.
  const hausMerkmale = merkmale.map((m, f) => (m.haus ? f : -1)).filter((f) => f >= 0);
  const hausDa = hausMerkmale.map(() => new Uint8Array(H)), hausDaStadt = hausMerkmale.map(() => new Uint8Array(H));
  const treffer = [];
  let nAuswahl = 0, nBezug = 0, nAuswahlStadt = 0, nBezugStadt = 0;
  for (let i = 0; i < n; i++) {
    // verfehlt: Bit f gesetzt, wenn der Eintrag das Merkmal f mit gewählten Werten nicht erfüllt
    let verfehlt = 0;
    for (const f of aktive) if (!maske[f][sp[f][i]] && !(einzel[f] && einzel[f][haus[i]])) verfehlt |= 1 << f;
    const z = zaehlt[i], zaehltMit = (z & auswahlBit) === auswahlBit, h = haus[i];
    // Bezug: Rahmen erfüllt und zu jedem inhaltlichen Merkmal ein bestimmter Wert
    if (zaehltMit && !(verfehlt & rahmenBits & ~bitSt)) {
      let bestimmt = true;
      for (const f of inhalt) { const c = sp[f][i]; if ((!c && !leerZaehlt[f]) || c === fehl[f]) { bestimmt = false; break; } }
      if (bestimmt) { bezugStadt[h]++; nBezugStadt++; if (!(verfehlt & bitSt)) { bezug[h]++; nBezug++; } }
    }
    if (!verfehlt) { treffer.push(i); inAuswahl[h] = 1; if (zaehltMit) { nHaus[h]++; nAuswahl++; } }
    if (!(verfehlt & ~bitSt) && zaehltMit) { nHausStadt[h]++; nAuswahlStadt++; }
    for (let f = 0; f < F; f++) {
      const eigen = 1 << f;
      if (verfehlt & ~(eigen | bitSt)) continue;                 // scheitert an einem anderen Merkmal als dem eigenen oder dem Stadtteil
      if (gewicht[f] && !(z & gewicht[f])) continue;             // Betriebe: nur die erste Zeile zählt
      const c = sp[f][i];
      stadt[f][c]++;
      if (!(verfehlt & ~eigen)) zahl[f][c]++;
    }
    for (let k = 0; k < hausMerkmale.length; k++) {
      const eigen = 1 << hausMerkmale[k];
      if (verfehlt & ~(eigen | bitSt)) continue;
      hausDaStadt[k][h] = 1;
      if (!(verfehlt & ~eigen)) hausDa[k][h] = 1;
    }
  }
  hausMerkmale.forEach((f, k) => {
    const a = new Uint32Array(werte[f].length), s = new Uint32Array(werte[f].length), nr = E.vomHaus[merkmale[f].k].nr;
    for (let h = 0; h < H; h++) { if (hausDaStadt[k][h]) s[nr[E.ab[h]]]++; if (hausDa[k][h]) a[nr[E.ab[h]]]++; }
    zahl[f] = a; stadt[f] = s;
  });
  let haeuser = 0;
  for (let h = 0; h < H; h++) haeuser += inAuswahl[h];
  const alsObjekt = (liste) => Object.fromEntries(merkmale.map((m, f) => [m.k, liste[f]]));
  return { treffer: Uint32Array.from(treffer), haeuser, zahl: alsObjekt(zahl), stadt: alsObjekt(stadt), nHaus, bezug, nHausStadt, bezugStadt, inAuswahl,
    summe: { auswahl: nAuswahl, bezug: nBezug, auswahlStadt: nAuswahlStadt, bezugStadt: nBezugStadt }, eng: inhalt.length > 0, stadtteilAktiv: bitSt !== 0, betriebe: auswahlBit !== 0 };
}

// Gewählte Merkmale, die den Nenner eines Anteils einengen („mit bestimmter Angabe zu …“): Merkmale der Einträge außer
// dem Buchteil und außer solchen, bei denen „ohne Vermerk“ mitzählt (m.leer).
export function bezugMerkmale(merkmale, wahl) {
  return merkmale.filter((m) => (wahl[m.k] || []).length && !m.haus && m.k !== "teil" && !m.leer);
}

// Was die Auswahl zählt: Betriebe, sobald nach Branche oder Rubrik gewählt ist; eingetragene Personen, sobald ein Merkmal der Einwohner
// gewählt ist oder nur Teil I; sonst Einträge.
export function einheit(merkmale, wahl) {
  const gewaehlt = merkmale.filter((m) => (wahl[m.k] || []).length);
  if (gewaehlt.some((m) => m.gewicht)) return ["Betrieb", "Betriebe", "Betrieben"];
  const teile = wahl.teil || [];
  if (gewaehlt.some((m) => m.einheit === "Einwohner") || (teile.length === 1 && teile[0] === "I")) return ["eingetragene Person", "eingetragene Personen", "eingetragenen Personen"];
  return ["Eintrag", "Einträge", "Einträgen"];
}

// Verteilung eines Merkmals für einen Block des Auswertungsblatts: Zeilen nach Häufigkeit (mit m.ordnung: in dieser Reihenfolge), Anteile
// an den bestimmten Werten („gültige Prozente“), der Fehlwert und „ohne Angabe“ eigens. max > 0 kürzt auf die häufigsten.
// Merkmale mit m.leer (Stand): „ohne Vermerk“ zählt in der Summe mit und steht als leer/leerText eigens, die Anteile gelten
// also für alle Einträge.
// gegen: Zahlen je Wert der Vergleichsauswahl (Vorgabe: dieselbe Auswahl ohne den Stadtteilfilter); sie stehen als stadt… daneben.
export function verteilung(E, m, R, max = 0, gegen = R.stadt[m.k]) {
  const werte = spalte(E, m).werte, zahl = R.zahl[m.k], stadt = gegen, iFehl = m.fehl ? werte.indexOf(m.fehl) : -1;
  let summe = 0, summeStadt = 0;
  for (let c = m.leer ? 0 : 1; c < zahl.length; c++) if (c !== iFehl) { summe += zahl[c]; summeStadt += stadt[c]; }
  let reihen = [];
  for (let c = 1; c < zahl.length; c++) if (c !== iFehl && (zahl[c] || (!max && gegen !== R.stadt[m.k] && stadt[c]))) reihen.push(c);   // ganz gezeigte Merkmale: auch Werte, die nur im Vergleich vorkommen
  if (m.ordnung) reihen.sort((a, b) => m.ordnung.indexOf(werte[a]) - m.ordnung.indexOf(werte[b]));
  else reihen.sort((a, b) => zahl[b] - zahl[a] || a - b);
  const alle = reihen.length;
  if (max && reihen.length > max) reihen = reihen.slice(0, max);
  return { summe, summeStadt, alle, ohne: m.leer ? 0 : zahl[0], leer: m.leer ? zahl[0] : 0, leerStadt: m.leer ? stadt[0] : 0, leerText: m.leer || "", fehl: iFehl >= 0 ? zahl[iFehl] : 0, fehlStadt: iFehl >= 0 ? stadt[iFehl] : 0,
    zeilen: reihen.map((c) => ({ wert: werte[c], n: zahl[c], anteil: summe ? zahl[c] / summe : 0, nStadt: stadt[c], stadt: summeStadt ? stadt[c] / summeStadt : null })) };
}

// Grundlage der Anteile eines Blocks (Christos 2026-12-17, S10.F2): „79,7 % Selbständige“ bei den Witwen beruht auf 543 von 17.651.
//   duenn   weniger als die Hälfte hat eine bestimmbare Angabe (Grenze: Festlegung Claude)
//   klein   weniger als 50 Angaben, wie „kleine Grundlage“ in der Tabelle der Stadtteile (S08.F4)
// duennStadt: dasselbe für den Vergleichswert. Gibt Sätze zurück; leer = die Anteile tragen.
export const DUENN = 0.5, KLEINE_ZAHL = 50;
const DATIV = { Einwohner: "eingetragenen Personen", Häuser: "Häusern", Betriebe: "Betrieben", Einträge: "Einträgen" };
const zahlDe = (n) => Number(n).toLocaleString("de-DE");
const prozentDe = (a, b) => { const p = 100 * a / b; return p < 1 ? "unter 1 %" : `${Math.round(p)} %`; };
export function grundlage(m, v) {
  const alle = v.summe + v.fehl, alleStadt = v.summeStadt + v.fehlStadt, wer = DATIV[m.einheit] || m.einheit;
  const duenn = v.fehl > 0 && v.summe > 0 && v.summe < DUENN * alle, klein = v.summe > 0 && v.summe < KLEINE_ZAHL;
  const duennStadt = v.fehlStadt > 0 && v.summeStadt > 0 && v.summeStadt < DUENN * alleStadt, saetze = [];
  if (duenn) saetze.push(`Nur ${zahlDe(v.summe)} von ${zahlDe(alle)} ${wer} (${prozentDe(v.summe, alle)}) ${v.summe === 1 ? "hat" : "haben"} eine bestimmbare Angabe. Die Anteile gelten nur für sie.`);
  else if (klein) saetze.push(`Kleine Grundlage: Die Anteile beruhen auf nur ${zahlDe(v.summe)} ${v.summe === 1 ? "Angabe" : "Angaben"}.`);
  return { duenn, klein, duennStadt, saetze, satzStadt: duennStadt ? `Der Vergleichswert beruht auf nur ${zahlDe(v.summeStadt)} von ${zahlDe(alleStadt)} ${wer} (${prozentDe(v.summeStadt, alleStadt)}).` : "" };
}

// ---- Flächen: Auswahl und Bezug je Feld (Stadtteil oder Sechseck), fünf gleich stark besetzte Klassen ----
// feldVon[h]: Feld des Hauses h (−1 = keines), felder: Zahl der Felder, min: Mindestzahl im Nenner für einen Anteil.
// anteil: mit engerer Auswahl der Anteil der Auswahl am Bezug, sonst die Zahl der Einträge.
// Klasse je Feld: 0–4 Quintil, −1 zu wenige im Nenner (schraffiert), −2 leer.
// stadtweit: ohne den Stadtteilfilter rechnen (Flächenkarte und Tabelle der Stadtteile vergleichen alle Stadtteile, die
// gewählten sind nur hervorgehoben).
export function flaechen(R, feldVon, felder, min, stadtweit = false) {
  const oben = new Uint32Array(felder), unten = new Uint32Array(felder), n = stadtweit ? R.nHausStadt : R.nHaus, b = stadtweit ? R.bezugStadt : R.bezug;
  for (let h = 0; h < feldVon.length; h++) { const f = feldVon[h]; if (f < 0) continue; oben[f] += n[h]; unten[f] += b[h]; }
  const anteil = R.eng, gueltig = (f) => (anteil ? unten[f] >= min : oben[f] > 0), wert = (f) => (anteil ? (unten[f] ? oben[f] / unten[f] : 0) : oben[f]);
  const sortiert = [];
  for (let f = 0; f < felder; f++) if (gueltig(f)) sortiert.push(wert(f));
  sortiert.sort((a, b) => a - b);
  const grenzen = [0.2, 0.4, 0.6, 0.8].map((p) => sortiert[Math.min(sortiert.length - 1, Math.floor(p * sortiert.length))] ?? 0);
  const klasse = (w) => { let k = 0; while (k < 4 && w > grenzen[k]) k++; return k; };
  const feld = (f) => ({ n: oben[f], bezug: unten[f], w: wert(f), k: gueltig(f) ? klasse(wert(f)) : (anteil && unten[f] > 0) ? -1 : -2 });
  return { anteil, grenzen, min, felder, gueltige: sortiert.length, feld };
}

// Sechseckraster (spitze Ecke oben, Achsenkoordinaten mit Würfelrundung): je Haus die Nummer seines Sechsecks, je Sechseck
// der Ring seiner Ecken in Länge und Breite. s: Mitte bis Ecke in Mercator-Metern; 320 sind in Essen rund 200 m in der Natur.
const R_ERDE = 6378137;
const mercator = (lng, lat) => [R_ERDE * lng * Math.PI / 180, R_ERDE * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))];
const lnglat = (x, y) => [x / R_ERDE * 180 / Math.PI, (2 * Math.atan(Math.exp(y / R_ERDE)) - Math.PI / 2) * 180 / Math.PI];
export function sechsecke(lng, lat, s = 320) {
  const H = lng.length, von = new Int32Array(H), nummer = new Map(), ecken = [];
  for (let h = 0; h < H; h++) {
    const [x, y] = mercator(lng[h], lat[h]);
    const qf = (Math.sqrt(3) / 3 * x - y / 3) / s, rf = (2 / 3 * y) / s, sf = -qf - rf;
    let q = Math.round(qf), r = Math.round(rf);
    const t = Math.round(sf), dq = Math.abs(q - qf), dr = Math.abs(r - rf), dt = Math.abs(t - sf);
    if (dq > dr && dq > dt) q = -r - t; else if (dr > dt) r = -q - t;
    const key = `${q},${r}`;
    let nr = nummer.get(key);
    if (nr === undefined) {
      nr = ecken.length; nummer.set(key, nr);
      const mx = s * Math.sqrt(3) * (q + r / 2), my = s * 1.5 * r, ring = [];
      for (let e = 0; e < 7; e++) { const w = Math.PI / 180 * (60 * e - 30); ring.push(lnglat(mx + s * Math.cos(w), my + s * Math.sin(w))); }
      ecken.push(ring);
    }
    von[h] = nr;
  }
  return { von, ecken };
}

// Punkte der Auswahl: je Haus die Zahl seiner Einträge in der Auswahl und der häufigste Wert des Farbmerkmals darunter
// (bei einem Merkmal des Hauses dessen Wert). Gibt Häuser, Größe und Platz des Werts zurück; Platz −1 = Gleichstand.
export function punkte(E, merkmale, R, farbe) {
  const m = merkmale.find((x) => x.k === farbe), nr = spalte(E, m).nr, klassen = spalte(E, m).werte.length;
  const zaehler = new Uint16Array(klassen), haeuser = [], n = [], platz = [];
  const t = R.treffer;
  for (let a = 0; a < t.length;) {
    const h = E.haus[t[a]];
    let b = a;
    zaehler.fill(0);
    while (b < t.length && E.haus[t[b]] === h) { zaehler[nr[t[b]]]++; b++; }
    let best = 0;
    for (let c = 1; c < klassen; c++) if (zaehler[c] > zaehler[best] || (best === 0 && zaehler[c] > 0)) best = c;
    haeuser.push(h); n.push(b - a); platz.push(best > 0 && zaehler.some((v, c) => c > 0 && c !== best && v === zaehler[best]) ? -1 : best);
    a = b;
  }
  return { haeuser, n, platz };
}

// Einträge der Auswahl je Haus als Stellen in der Hausscherbe (0 = erster Eintrag des Hauses): für die CSV der Einträge.
export function stellenJeHaus(E, R) {
  const m = new Map();
  for (const i of R.treffer) { const h = E.haus[i]; let s = m.get(h); if (!s) { s = new Set(); m.set(h, s); } s.add(i - E.ab[h]); }
  return m;
}
