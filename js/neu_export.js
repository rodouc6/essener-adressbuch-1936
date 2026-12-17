// CSV der aktuellen Auswahl der Karte mit Mehrfachauswahl (karte.html): stellt aus Auswahl und Suchmarken die Treffermenge
// zusammen, die exportcsv.js (csvAusTreffern) zu einer Datei macht. Rein und ohne DOM.
// Regel wie auf der Karte: Die Suche findet Einträge, die Filter bestimmen, in welchen Häusern.
//   - mit Suchmarken: die Einträge, die zu einer der Suchen gehören, in den Häusern der Auswahl
//   - ohne Suche: die Einträge der Häuser der Auswahl, die selbst zu den gewählten Werten passen (Buchteil, Stellung,
//     Berufsgruppe, Branche). Stadtteil und Eigentümerklasse sind Merkmale des Hauses und gelten für alle seine Einträge.
// Der Rang im Bergbau steht nicht je Eintrag im Datenpaket: Ist er gewählt, kommen alle Einwohner der Häuser in die Datei.
import { eintragPasst } from "./exportcsv.js";

// Gehört ein Eintrag (Hausscherbe) zu den gewählten Werten? Leere Wahl in einem Merkmal schränkt nicht ein.
export function eintragFilter(wahl) {
  const teil = new Set(wahl.teil || []), st = new Set(wahl.stellung || []), gr = new Set(wahl.hgruppe || []), br = new Set(wahl.branche || []), bb = (wahl.bergbau || []).length > 0;
  const personen = st.size > 0 || gr.size > 0 || bb;
  return (e) => {
    if (teil.size && !teil.has(e.teil)) return false;
    if (personen && e.teil !== "I") return false;
    if (st.size && !st.has(e.stellung || "unbestimmt")) return false;
    if (gr.size && !gr.has(e.gruppe || "ungeprueft")) return false;
    if (br.size && (e.teil !== "III" || !br.has(e.gewerbe_gruppe))) return false;
    return true;
  };
}

// Gehört ein Eintrag zu einer Suchmarke? personenIds: Einträge einer Namenssuche (Set), sonst null.
export function markePasst(e, marke) {
  if (marke.art === "person") return !!marke.personenIds && marke.personenIds.has(String(e.id));
  if (marke.art === "beruf") return e.teil === "I" && e.beruf === marke.wert;
  if (marke.art === "strasse") return true;   // alle Einträge der Häuser dieser Straße
  return eintragPasst(e, `${marke.art}:${marke.wert}`);
}

// Treffermenge für csvAusTreffern. T: Haustabelle, R: Ergebnis von rechne(), marken: Suchmarken mit n = Treffer je Haus.
// Sind alle Suchmarken Vergleichsgruppen (Eigentümer, geprüfter Beruf, Rubrik), entsteht je Marke eine Gruppe mit Spalte „gruppe“
// wie beim Vergleich der bisherigen Karte; sonst ein Block mit der Regel oben.
export function exportMenge(T, R, wahl, marken) {
  const haeuser = [...R.treffer], ids = haeuser.map((h) => T.id[h]);
  const teile = (wahl.teil || []).map((w) => T.zahl.teil.werte.indexOf(w)).filter((c) => c >= 0);
  const teilSp = (teile.length ? teile : T.zahl.teil.sp.map((_, c) => c)).map((c) => T.zahl.teil.sp[c]);
  const zaehler = new Map();
  for (const h of haeuser) {
    let n = 0;
    if (marken.length) for (const m of marken) n += m.n[h]; else for (const s of teilSp) n += s[h];
    zaehler.set(T.id[h], n);
  }
  if (marken.length && marken.every((m) => ["eig", "norm", "rub"].includes(m.art))) {
    const gruppen = marken.map((m) => {
      const z = new Map();
      for (const h of haeuser) if (m.n[h]) z.set(T.id[h], m.n[h]);
      return { name: m.text, schluessel: `${m.art}:${m.wert}`, adressIds: [...z.keys()], zaehler: z };
    });
    return { adressIds: ids, zaehler, gruppen, personen: null, beruf: null };
  }
  const mit = marken.map((m) => ({ ...m, personenIds: m.personen ? new Set(m.personen.map((p) => String(p.eintragId))) : null }));
  const filter = eintragFilter(wahl);
  // Eine Suchmarke gilt nur in den Häusern, in denen sie Treffer hat: sonst nähme eine Straßensuche auch die Einträge der
  // Häuser mit, die nur wegen einer anderen Suche zur Auswahl gehören.
  const mitSuche = (e, id) => { const h = T.nrVon.get(id); return mit.some((m) => m.n[h] > 0 && markePasst(e, m)); };
  return { adressIds: ids, zaehler, gruppen: null, personen: null, beruf: null, passt: mit.length ? mitSuche : filter };
}

// Name der Datei: erste Suche, sonst erster gewählter Wert, sonst „auswahl“; dazu die gewählten Stadtteile (höchstens drei).
export function exportName(wahl, marken) {
  const erster = Object.entries(wahl).find(([k, w]) => k !== "stadtteil" && w.length);
  const st = wahl.stadtteil || [];
  return { name: marken.length ? marken[0].text : erster ? erster[1][0] : st.length ? "" : "auswahl", filter: st.length > 3 ? [`${st.length}_Stadtteile`] : st, vergleich: marken.length > 1 };
}
