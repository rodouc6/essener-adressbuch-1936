// Rechenkern der Karte mit Mehrfachauswahl (karte.html): Auswahl, Zahlen je Wert und Kartenpunkte auf der Haustabelle.
// Rein und ohne DOM. T: Haustabelle (neu_haustabelle.js), merkmale: Liste aus neu_merkmale.js,
// wahl: { Merkmal: [Werte in der Reihenfolge der Wahl] }, marken: Suchmarken mit n = Treffer je Haus (Uint16Array über alle Häuser).
import { FARBEN } from "./konfig.js";
import { einzelMaske, einzelVon, istEinzel } from "./eigentuemer_wahl.js";
import { GRAU, GLEICHSTAND, MAX_GRUPPEN, wertFarbe } from "./neu_merkmale.js";

export const werteVon = (T, m) => (m.art === "code" ? T.code[m.k] : T.zahl[m.k]).werte;
// Gewählte Werte als Plätze in der Werteliste; unbekannte Werte (alter Link, anderes Datenpaket) fallen weg.
export function plaetze(T, m, werte) {
  const liste = werteVon(T, m);
  return (werte || []).map((w) => liste.indexOf(w)).filter((c) => c >= (m.art === "code" ? 1 : 0));
}

// Werte aus der Adresse, die die Haustabelle nicht kennt (anderer Datenstand, Tippfehler): Sie fallen aus der Wahl und
// werden gemeldet, statt als Marke zu erscheinen, die nichts filtert. Ändert wahl; gibt „Titel: Wert“ je Fall zurück.
export function bereinige(T, merkmale, wahl) {
  const unbekannt = [];
  for (const m of merkmale) {
    const liste = werteVon(T, m), ab = m.art === "code" ? 1 : 0, alt = wahl[m.k] || [];
    const einzel = m.einzeln ? einzelVon(T) : null;
    const gut = alt.filter((w) => liste.indexOf(w) >= ab || (einzel && einzel.nr.has(w)));
    for (const w of alt) if (!gut.includes(w)) unbekannt.push(`${m.titel}: ${w}`);
    wahl[m.k] = gut;
  }
  return unbekannt;
}

// Ein Haus gehört zur Auswahl, wenn es JEDES Merkmal mit gewählten Werten erfüllt (innerhalb eines Merkmals genügt einer der
// Werte) und, wenn gesucht wurde, mindestens einen Treffer einer Suchmarke trägt.
// zahl[k][c] = Häuser mit dem Wert c bei sonst gleicher Auswahl: die Wahl im Merkmal k selbst bleibt dabei außer Acht, sonst
// stünde neben jedem nicht gewählten Wert eine Null und eine zweite Wahl im selben Merkmal sähe aussichtslos aus.
export function rechne(T, merkmale, wahl = {}, marken = []) {
  const H = T.n, F = merkmale.length;
  const gewaehlt = merkmale.map((m) => plaetze(T, m, wahl[m.k]));
  const einzel = merkmale.map((m) => (m.einzeln ? einzelMaske(T, m, wahl[m.k]) : null));   // einzeln gewählte Eigentümer
  const aktiv = gewaehlt.map((g, f) => g.length > 0 || !!einzel[f]);
  const maske = merkmale.map((m, f) => { const a = new Uint8Array(werteVon(T, m).length); for (const c of gewaehlt[f]) a[c] = 1; return a; });
  const nr = merkmale.map((m) => (m.art === "code" ? T.code[m.k].nr : null));
  const sp = merkmale.map((m) => (m.art === "zahl" ? T.zahl[m.k].sp : null));
  const zahl = merkmale.map((m) => new Uint32Array(werteVon(T, m).length));
  const gesucht = marken.length > 0, jeMarke = marken.map(() => 0), treffer = [];
  let trefferOhneFilter = 0;
  for (let h = 0; h < H; h++) {
    if (gesucht) {
      let sn = 0;
      for (const m of marken) sn += m.n[h];
      if (!sn) continue;
      trefferOhneFilter += sn;
    }
    let fehlt = 0, welcher = -1;
    for (let f = 0; f < F && fehlt < 2; f++) {
      if (!aktiv[f]) continue;
      let ok = false;
      if (nr[f]) ok = maske[f][nr[f][h]] === 1 || (!!einzel[f] && einzel[f][h] === 1);
      else for (const c of gewaehlt[f]) if (sp[f][c][h]) { ok = true; break; }
      if (!ok) { fehlt++; welcher = f; }
    }
    if (fehlt > 1) continue;
    if (fehlt === 0) { treffer.push(h); for (let i = 0; i < marken.length; i++) if (marken[i].n[h]) jeMarke[i]++; }
    for (let f = 0; f < F; f++) {
      if (fehlt === 1 && welcher !== f) continue;
      if (nr[f]) zahl[f][nr[f][h]]++;
      else { const s = sp[f]; for (let c = 0; c < s.length; c++) if (s[c][h]) zahl[f][c]++; }
    }
  }
  return { treffer: Uint32Array.from(treffer), zahl: Object.fromEntries(merkmale.map((m, f) => [m.k, zahl[f]])), jeMarke, trefferOhneFilter, gesucht };
}

// Summen über die Auswahl: Einträge der gewählten Buchteile, Treffer der Suche und, wenn genau ein Personenmerkmal Werte
// gewählt hat, die Einwohner mit einem dieser Werte. Bei zwei Personenmerkmalen zugleich lässt sich auf der Haustabelle nicht
// sagen, ob beides dieselbe Person trifft: einwohner bleibt null, zweiPersonenmerkmale ist wahr.
export function summen(T, merkmale, wahl, marken, R) {
  const teile = plaetze(T, { k: "teil", art: "zahl" }, wahl.teil);
  const teilSp = (teile.length ? teile : T.zahl.teil.sp.map((_, c) => c)).map((c) => T.zahl.teil.sp[c]);
  const personen = merkmale.filter((m) => m.person && plaetze(T, m, wahl[m.k]).length);
  const einer = personen.length === 1 ? personen[0] : null;
  const pSp = einer ? plaetze(T, einer, wahl[einer.k]).map((c) => T.zahl[einer.k].sp[c]) : [];
  let eintraege = 0, sucheTreffer = 0, einwohner = 0;
  for (const h of R.treffer) {
    for (const s of teilSp) eintraege += s[h];
    for (const m of marken) sucheTreffer += m.n[h];
    for (const s of pSp) einwohner += s[h];
  }
  return { eintraege, sucheTreffer, einwohner: einer ? einwohner : null, personMerkmal: einer, zweiPersonenmerkmale: personen.length > 1 };
}

// Übrige Häuser des Adressbuchs (Christos 2026-12-17, S13.F1): ein Vertreter je Kartenpunkt, an dem kein Haus der Auswahl liegt.
export function uebrige(T, treffer) {
  const belegt = new Uint8Array(T.amOrt.length), rest = [];
  for (const h of treffer) belegt[T.ort[h]] = 1;
  for (let o = 0; o < T.amOrt.length; o++) if (!belegt[o]) rest.push(T.amOrt[o][0]);
  return rest;
}

// Kartenpunkte der Auswahl. farbe: "" (einheitlich), "suche" oder Schlüssel eines Merkmals. Je Haus der Auswahl:
//   n         Größe: Treffer der Suche, sonst Einträge der gewählten Buchteile
//   farbe     Füllfarbe
//   mehrfach  1, wenn mehrere gewählte Werte des Farbmerkmals oder mehrere Suchmarken im Haus vorkommen (dunkler Rand)
// Farbregel eines Merkmals mit Zählspalten: sind Werte gewählt, der häufigste der gewählten im Haus; sonst die Klasse des
// Hauses (hausklasse), der höchste Rang (rang) oder der häufigste Wert. Sind zwei oder mehr gleich häufig vorn, bleibt der Punkt
// weiß (GLEICHSTAND), bei Werten wie bei Suchmarken; gleichstand zählt diese Häuser für die Legende.
export function punkte(T, merkmale, wahl, marken, R, farbe = "") {
  const len = R.treffer.length, n = new Uint16Array(len), farben = new Array(len), mehrfach = new Uint8Array(len);
  const teile = plaetze(T, { k: "teil", art: "zahl" }, wahl.teil);
  const teilSp = (teile.length ? teile : T.zahl.teil.sp.map((_, c) => c)).map((c) => T.zahl.teil.sp[c]);
  const gesucht = marken.length > 0;
  const fm = farbe && farbe !== "suche" ? merkmale.find((m) => m.k === farbe) : null;
  const gew = fm ? plaetze(T, fm, wahl[fm.k]) : [], gewWerte = fm ? (fm.einzeln ? wahl[fm.k] || [] : gew.map((c) => werteVon(T, fm)[c])) : [];
  // Farbe je Platz der Werteliste einmal bestimmen statt je Haus
  const palette = fm ? werteVon(T, fm).map((w) => wertFarbe(fm, w, gewWerte)) : null;
  const klasse = fm && fm.art === "zahl" && fm.hausklasse && !gew.length ? T.code[fm.hausklasse] : null;
  const klassenFarbe = klasse ? klasse.werte.map((w) => wertFarbe(fm, w, [])) : null;
  const einheitlich = teile.length === 1 ? FARBEN[T.zahl.teil.werte[teile[0]]] : FARBEN.neutral;
  let gleichstand = 0;
  // Einzeln gewählte Eigentümer mit ihrer Farbe; sie gehen der Klasse des Hauses vor.
  const einzelne = fm && fm.einzeln ? (wahl[fm.k] || []).filter((w) => istEinzel(fm, w)).map((w) => ({ maske: einzelMaske(T, fm, [w]), farbe: wertFarbe(fm, w, wahl[fm.k]) })).filter((x) => x.maske) : [];
  for (let i = 0; i < len; i++) {
    const h = R.treffer[i];
    let groesse = 0, gleich = false;
    if (gesucht) for (const m of marken) groesse += m.n[h]; else for (const s of teilSp) groesse += s[h];
    n[i] = Math.min(65535, groesse);
    let f = einheitlich;
    if (farbe === "suche" && gesucht) {
      let best = -1, bestN = 0, da = 0;
      for (let k = 0; k < marken.length; k++) { const v = marken[k].n[h]; if (v) da++; if (v > bestN) { bestN = v; best = k; gleich = false; } else if (v && v === bestN) gleich = true; }
      f = best >= 0 && best < MAX_GRUPPEN ? FARBEN.gruppen[best] : GRAU;
      mehrfach[i] = da > 1 ? 1 : 0;
    } else if (fm && fm.art === "code") {
      const meine = einzelne.filter((x) => x.maske[h]);
      f = meine.length ? meine[0].farbe : palette[T.code[fm.k].nr[h]];
      if (meine.length > 1) { gleich = true; mehrfach[i] = 1; }   // zwei gewählte Eigentümer desselben Hauses
    }
    else if (klasse) f = klassenFarbe[klasse.nr[h]];
    else if (fm) {
      const s = T.zahl[fm.k].sp;
      let best = -1, bestN = 0, da = 0;
      if (gew.length) { for (const c of gew) { const v = s[c][h]; if (v) da++; if (v > bestN) { bestN = v; best = c; gleich = false; } else if (v && v === bestN) gleich = true; } mehrfach[i] = gew.length > 1 && da > 1 ? 1 : 0; }
      else if (fm.rang) { for (let c = 0; c < s.length; c++) if (s[c][h]) { best = c; break; } }
      else for (let c = 0; c < s.length; c++) { const v = s[c][h]; if (v > bestN) { bestN = v; best = c; gleich = false; } else if (v && v === bestN) gleich = true; }
      f = best >= 0 ? palette[best] : GRAU;
    }
    if (gleich) { f = GLEICHSTAND; gleichstand++; }
    farben[i] = f;
  }
  return { n, farbe: farben, mehrfach, gleichstand };
}

// Häuser der Auswahl in der Reihenfolge der Adressen (T.rang).
export function nachAdresse(T, treffer) {
  return Uint32Array.from(treffer).sort((a, b) => T.rang[a] - T.rang[b]);
}
