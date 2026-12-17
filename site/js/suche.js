import { falte, praefix2 } from "./schluessel.js";
import { KATEGORIEN, NIVEAUS } from "./kategorien.js";
import { GEWERBE_TEXT } from "./ansicht.js";
import { FARBEN } from "./konfig.js";
import { schluessel } from "./zustand.js";
import { anzahl } from "./popup.js";
import { zerlegeAdresse, strassenKern } from "./strassenwahl.js";

const MAX = { personen: 5, strassen: 3, firmen: 3, berufe: 3, eigentuemer: 3, rubriken: 3 };

// Hinweis auf die Lücke H–J (B01, B09): Teil I enthält fast keine Nachnamen mit H, I und J. Er erscheint, sobald ein Wort der Suche
// mit H, I oder J beginnt — gleich, ob es als Vor- oder als Nachname gemeint ist und auch neben Treffern aus Teil II/III.
// Ausnahme: Ein Treffer aus Teil I hat einen Nachnamen außerhalb von H–J. Dann ist das H/I/J-Wort der Vorname, und die
// Lücke betrifft die Suche nicht („Kannengießer Heinrich“, „Müller Johann“).
const HJ = /^[hij]/;
export function hinweisHJ(q, personen = []) {
  if (!woerter(q).some((w) => HJ.test(w))) return false;
  return !personen.some((p) => p.teil === "I" && !HJ.test(falte(p.nachname || "")));
}

function person(z) {
  return { art: "person", text: `${z[1]}, ${z[2]}`.replace(/, $/, ""), untertitel: [z[3], z[4]].filter(Boolean).join(" · "),
           eintragId: z[5], adressId: z[6], teil: z[7], beruf: z[3], q: z[1], nachname: z[1], vorname: z[2] };
}

// ---- Personensuche (B02, B09) ----
// Zeile des Namenindex: [Schlüssel "nachname vorname" (gefaltet), Nachname, Vorname, Beruf, Adresse, Eintrag-ID, Adress-ID, Teil].
export function woerter(text) { return falte(text).split(" ").filter(Boolean); }

// Vornamenwörter mit Abkürzungsmarke: „Wilh. Heinr.“ → [{ w: "wilh", abk: true, roh: "Wilh." }, …]. Als Abkürzung zählt nur ein
// Wort mit Punkt; ohne Punkt („Franz“, „Paul“) wäre „Franziska“ bzw. „Pauline“ sonst ein Treffer.
export function vornamenWoerter(vorname) {
  return ((vorname || "").match(/[\p{L}\d]+\.?/gu) || []).map((roh) => ({ w: falte(roh).replace(/ /g, ""), abk: roh.endsWith("."), roh })).filter((x) => x.w);
}

// Ein Suchwort passt auf ein Vornamenwort, wenn es dessen Anfang ist („Wilh“ → „Wilhelm“) oder wenn eine Abkürzung mit Punkt
// von mindestens drei Buchstaben der Anfang des Suchworts ist („Wilhelm“ → „Wilh.“, „Heinrich“ → „Heinr.“; nicht „F.“ oder
// „Fr.“). Ergebnis: false, true (gewöhnlich) oder "abk" (nur über die Abkürzung).
export function vornameWortPasst(such, v) {
  if (v.w.startsWith(such)) return true;
  return v.abk && v.w.length >= 3 && such.startsWith(v.w) ? "abk" : false;
}

// Suchwörter der Reihe nach auf die ersten Vornamenwörter; null = passt nicht, sonst die über Abkürzung getroffenen Rohwörter.
export function vornamePasst(such, vn) {
  if (!such.length || such.length > vn.length) return null;
  const abk = [];
  for (const [i, s] of such.entries()) {
    const p = vornameWortPasst(s, vn[i]);
    if (!p) return null;
    if (p === "abk") abk.push(vn[i].roh);
  }
  return abk;
}

// Passt eine Zeile zur Suche? k = gefaltete Suche, w = ihre Wörter. Lesarten:
//  1. wie bisher: k ist der Anfang von „Nachname Vorname“ („Kannengießer W“, „Sep“);
//  2. Nachname vollständig, dann Vorname, Vornamen auch abgekürzt („Kannengießer Wilhelm“ → „Wilh.“);
//  3. Vorname zuerst, dann der Nachname oder sein Anfang („Wilhelm Hoffmann“, „Karl Kannengießer“).
// Rückgabe null oder { abk: [Rohwörter], vertauscht: bool }.
const LESARTEN_MAX = 4;   // mehr Wörter: nur Lesart 1
export function personPasst(z, k, w) {
  if (z[0].startsWith(k)) return { abk: [], vertauscht: false };
  if (w.length < 2 || w.length > LESARTEN_MAX) return null;
  const nach = woerter(z[1]).join(" ");
  const vn = vornamenWoerter(z[2]);
  for (let i = 1; i < w.length; i++) {
    if (w.slice(0, i).join(" ") === nach) { const abk = vornamePasst(w.slice(i), vn); if (abk) return { abk, vertauscht: false }; }
    const rest = w.slice(i).join(" ");
    if (rest && nach.startsWith(rest)) { const abk = vornamePasst(w.slice(0, i), vn); if (abk) return { abk, vertauscht: true }; }
  }
  return null;
}

// Personen zur Suche q: Scherbe des Suchanfangs (Lesarten 1 und 2), bei mehreren Wörtern zusätzlich die Scherben der
// möglichen Nachnamen am Ende (Lesart 3). Reihenfolge: Scherbe für Scherbe in Indexfolge, jede Eintrag-ID einmal.
export async function personenSuche(q, lader) {
  const k = falte(q); const w = k.split(" ").filter(Boolean);
  const ergebnis = { zeilen: [], abkuerzungen: [], vertauscht: false, praefixe: [] };
  if (!k) return ergebnis;
  const praefixe = [praefix2(k)];
  if (w.length >= 2 && w.length <= LESARTEN_MAX) for (let i = 1; i < w.length; i++) praefixe.push(praefix2(w.slice(i).join(" ")));
  ergebnis.praefixe = [...new Set(praefixe)];   // Ortsscherben derselben Namensanfänge (B64)
  const scherben = await Promise.all([...new Set(praefixe)].map((p) => lader.namen(p)));
  const anfaenge = [k, w[0], ...w.slice(1).map((_, i) => w.slice(i + 1).join(" "))];   // Vorfilter: der Schlüssel beginnt mit dem Nachnamen
  const gesehen = new Set(); const abk = new Set();
  for (const scherbe of scherben) for (const z of scherbe || []) {
    if (gesehen.has(z[5]) || !anfaenge.some((a) => z[0].startsWith(a))) continue;
    const p = personPasst(z, k, w);
    if (!p) continue;
    gesehen.add(z[5]); ergebnis.zeilen.push(z);
    for (const a of p.abk) abk.add(a);
    if (p.vertauscht) ergebnis.vertauscht = true;
  }
  ergebnis.abkuerzungen = [...abk];
  return ergebnis;
}

// Straßenvorschlag. B10: bei einem Namen von 1936 der heutige Name dazu („Wasserstr. · Name 1936 · heute Rahmbruchsweg“).
// nr: Hausnummer aus der Eingabe (B03) — der Vorschlag sucht dann dieses Haus in der Straße.
export function strasse(s, nr = null) {
  const art = s.art === "1936" ? "Name 1936" : "heutiger Name";
  const heute = s.art === "1936" && s.heute && s.heute.length && !(s.heute.length === 1 && s.heute[0] === s.name) ? ` · heute ${s.heute.join(", ")}` : "";
  const zahl = nr ? `Haus Nr. ${nr} suchen` : [s.adressen_n != null ? anzahl(s.adressen_n, "Haus", "Häuser") : "", anzahl(s.zeilen, "Eintrag", "Einträge")].filter(Boolean).join(" · ");
  return { art: "strasse", text: nr ? `${s.name} ${nr} (${s.ort})` : `${s.name} (${s.ort})`, untertitel: `${art}${heute} · ${zahl}`,
           name: s.name, artName: s.art, ort: s.ort, schluessel: s.schluessel, zeilen: s.zeilen, nr };
}
// Vorschlagsreihenfolge der Straßen (B10): heutige Namen vor den Schreibungen von 1936, dann alphabetisch, dann nach Häusern.
export function strassenFolge(a, b) {
  return (a.art === "heute" ? 0 : 1) - (b.art === "heute" ? 0 : 1) || (a.schluessel < b.schluessel ? -1 : a.schluessel > b.schluessel ? 1 : 0)
    || (b.adressen_n || 0) - (a.adressen_n || 0) || b.zeilen - a.zeilen;
}

// Stadtteile und Zechen (Christos 2026-12-17, S07.F2): Vorschläge, die nicht im Adressbuch stehen, sondern auf der Karte. Die
// Eingabe darf an jedem Wortanfang ansetzen („Levin“ → Christian Levin), „Zeche“ davor ist erlaubt. Von den Zechen nur die mit
// belegtem Betrieb 1936, denn nur sie zeigt die Karte.
export function ortVorschlaege(q, stadtteile, zechen) {
  const k = falte(q), kz = k.replace(/^zeche /, ""), passt = (name, s) => s.length >= 2 && ` ${falte(name)}`.includes(` ${s}`);
  const genau = (v) => (falte(v.name) === k || falte(v.name) === kz ? 0 : 1);
  return [
    ...(stadtteile || []).filter((s) => passt(s.name, k)).map((s) => ({ art: "stadtteil", gruppe: "Stadtteil", name: s.name, text: s.name, untertitel: `Stadtteil · ${anzahl(s.zeilen, "Eintrag", "Einträge")}` })),
    ...((zechen && zechen.features) || []).filter((f) => f.properties.aktiv_1936 === true && passt(f.properties.name, kz)).map((f) => ({ art: "zeche", gruppe: "Zeche", name: f.properties.name,
      text: `Zeche ${f.properties.name}`, untertitel: ["Zeche", f.properties.stadtteil, "1936 in Betrieb"].filter(Boolean).join(" · ") })),
  ].sort((a, b) => genau(a) - genau(b));
}
// Meint die Eingabe genau einen Stadtteil oder eine Zeche? (Enter auf der Karte)
export const genauerOrt = (q, orte) => { const k = falte(q), t = (orte || []).filter((v) => falte(v.name) === k || falte(v.text) === k); return t.length === 1 ? t[0] : null; };

// alle: { strassen?, firmen?, berufe? } — für die betroffenen Gruppen die volle Liste statt der
// Kurzliste liefern (Klick auf "alle n anzeigen", Spec §6). Personen laufen nie ungekürzt über
// vorschlaege(); dafür startet der Aufrufer die eigentliche Personensuche (sucheAusText).
export async function vorschlaege(q, lader, alle = {}) {
  const k = falte(q);
  const leer = { hinweisHJ: false, orte: [], gesamt_orte: 0, personen: [], strassen: [], firmen: [], berufe: [], eigentuemer: [], rubriken: [], gesamt: 0,
                 gesamt_personen: 0, gesamt_strassen: 0, gesamt_firmen: 0, gesamt_berufe: 0, gesamt_eigentuemer: 0, gesamt_rubriken: 0 };
  if (k.length < 2) return leer;
  const [namen, firmen, strassen, berufe, berufeNorm, eigentuemer, rubriken, stadtteile, zechen] = await Promise.all([
    personenSuche(q, lader), lader.firmen(praefix2(k)), lader.strassen(), lader.berufe(), lader.berufeNorm(), lader.eigentuemer(), lader.rubriken(),
    lader.stadtteile().catch(() => null), lader.zechen().catch(() => null)]);
  const alleO = ortVorschlaege(q, stadtteile, zechen);
  // Einträge ohne Vornamen ans Ende, wie in der Trefferliste (Prüfszenario S01): sonst füllen sie die fünf Plätze der Vorschläge.
  const alleP = namen.zeilen.map(person).sort((a, b) => (a.vorname ? 0 : 1) - (b.vorname ? 0 : 1));
  let alleS = (strassen || []).filter((s) => s.schluessel.startsWith(k)).sort(strassenFolge).map((s) => strasse(s));
  // Adresse mit Hausnummer (B03): Nummer abtrennen, Straßen zum Anfang des Namens vorschlagen, je Vorschlag mit der Nummer.
  const adr = zerlegeAdresse(q);
  if (!alleS.length && adr.nr) {
    const kern = strassenKern(falte(adr.name));
    alleS = (strassen || []).filter((s) => strassenKern(s.schluessel).startsWith(kern) && (!adr.ort || s.ort === adr.ort)).sort(strassenFolge).map((s) => strasse(s, adr.nr));
  }
  const alleF = (firmen || []).filter((z) => z[0].startsWith(k))
    .map((z) => ({ art: "firma", text: z[1], untertitel: z[2], eintragId: z[3], adressId: z[4] }));
  // Normbezeichnungen (Vorschlagsart "ohdab") zuerst, danach die ungeprüften Rohtexte — Task 11.
  const alleB = [
    ...(berufeNorm || []).filter((z) => z[0].startsWith(k))
      .map((z) => ({ art: "ohdab", text: z[1], untertitel: `${anzahl(z[3], "Eintrag", "Einträge")} · ${anzahl(z[4], "Schreibweise", "Schreibweisen")} · ${NIVEAUS[z[5]] || z[5]}`, ohdab: z[2], name: z[1] })),
    ...(berufe || []).filter((z) => z[0].startsWith(k))
      .map((z) => ({ art: "beruf", text: z[1], untertitel: anzahl(z[2], "Eintrag", "Einträge"), beruf: z[1] })),
  ];
  // Eigentümer: Die Suche darf an jedem Wortanfang des Namens ansetzen („Krupp“ findet „Fried. Krupp AG“), die Eigentümer
  // mit den meisten Häusern stehen zuerst (Prüfszenario S06: Die Firma mit 3.112 Häusern fehlte unter „Krupp“).
  const alleE = (eigentuemer || []).filter((z) => ` ${z[0]}`.includes(` ${k}`)).sort((a, b) => b[2] - a[2])
    .map((z) => ({ art: "eigentuemer", text: z[1], untertitel: `${anzahl(z[2], "Haus", "Häuser")} · ${KATEGORIEN[z[3]] || z[3]}`, name: z[1] }));
  // Gewerberubriken (Teil III, Index suche/rubriken.json): Vorschlagsart "rubrik" → Vergleich rub:<Rubrik>
  const alleR = (rubriken || []).filter((z) => z[0].startsWith(k))
    .map((z) => ({ art: "rubrik", text: z[1], untertitel: `${anzahl(z[2], "Betrieb", "Betriebe")} · ${GEWERBE_TEXT[z[3]] || z[3]}`, name: z[1] }));
  const andere = alleO.length + alleS.length + alleF.length + alleB.length + alleE.length + alleR.length;
  return {
    // Startseite: H–J-Hinweis wie in der Trefferliste, aber nicht, wenn nur Straßen, Firmen usw. passen („Hindenburgstraße“).
    hinweisHJ: hinweisHJ(q, alleP) && (alleP.length > 0 || andere === 0),
    orte: alleO.slice(0, 4), gesamt_orte: Math.min(alleO.length, 4),
    personen: alleP.slice(0, MAX.personen),
    strassen: alle.strassen ? alleS : alleS.slice(0, MAX.strassen),
    firmen: alle.firmen ? alleF : alleF.slice(0, MAX.firmen),
    berufe: alle.berufe ? alleB : alleB.slice(0, MAX.berufe),
    eigentuemer: alle.eigentuemer ? alleE : alleE.slice(0, MAX.eigentuemer),
    rubriken: alle.rubriken ? alleR : alleR.slice(0, MAX.rubriken),
    gesamt: alleO.length + alleP.length + alleS.length + alleF.length + alleB.length + alleE.length + alleR.length,
    gesamt_personen: alleP.length, gesamt_strassen: alleS.length,
    gesamt_firmen: alleF.length, gesamt_berufe: alleB.length, gesamt_eigentuemer: alleE.length, gesamt_rubriken: alleR.length,
  };
}

// ---- 0 Personentreffer (B07, B08) ----
// Schreibvarianten des ersten Worts: Umlaut ohne e („Muller“ → „Müller“), einfacher statt doppelter Mitlaut und umgekehrt
// („Kannengieser“ → „Kannengiesser“, „Kanengießer“ → „Kannengießer“). Nur Varianten, zu denen es Personen gibt, werden angeboten.
const UMLAUT = { a: "ä", o: "ö", u: "ü", A: "Ä", O: "Ö", U: "Ü" };
export function schreibVarianten(q) {
  const t = (q || "").trim(); const ende = t.search(/\s/); const wort = ende < 0 ? t : t.slice(0, ende); const rest = ende < 0 ? "" : t.slice(ende);
  const aus = new Set();
  for (let i = 0; i < wort.length; i++) {
    const c = wort[i], n = wort[i + 1] || "";
    if (UMLAUT[c] && n.toLowerCase() !== "e") aus.add(wort.slice(0, i) + UMLAUT[c] + wort.slice(i + 1));
    if (/[bcdfgklmnprstz]/i.test(c) && i > 0) {
      if (n.toLowerCase() === c.toLowerCase()) aus.add(wort.slice(0, i) + wort.slice(i + 1));
      else if ((wort[i - 1] || "").toLowerCase() !== c.toLowerCase()) aus.add(wort.slice(0, i + 1) + c.toLowerCase() + wort.slice(i + 1));
    }
  }
  aus.delete(wort);
  return [...aus].map((v) => v + rest);
}

// Hilfe für die leere Trefferliste: ähnliche Schreibweisen mit Treffern, einzelne Wörter als Nachname (bei mehreren Wörtern,
// z. B. wenn der Vorname im Adressbuch nur als Anfangsbuchstabe steht) und passende Einträge anderer Art (Straße, Firma, Beruf,
// Eigentümer, Rubrik — „Baugeschäft“ ist eine Rubrik, keine Person).
export async function leerHilfe(q, lader) {
  const hilfe = { varianten: [], woerter: [], andere: [] };
  const k = falte(q); if (k.length < 2) return hilfe;
  for (const v of schreibVarianten(q)) {
    const n = (await personenSuche(v, lader)).zeilen.length;
    if (n) hilfe.varianten.push({ q: v, n });
  }
  hilfe.varianten.sort((a, b) => b.n - a.n).splice(3);
  const roh = q.trim().split(/\s+/);
  if (roh.length >= 2 && roh.length <= LESARTEN_MAX) for (const w of roh) {
    if (falte(w).length < 2) continue;
    const n = (await personenSuche(w, lader)).zeilen.length;
    if (n) hilfe.woerter.push({ q: w, n });
  }
  const g = await vorschlaege(q, lader);
  for (const [gruppe, titel] of [["orte", ""], ["strassen", "Straße"], ["firmen", "Firma"], ["berufe", "Beruf"], ["eigentuemer", "Eigentümer"], ["rubriken", "Rubrik"]]) {
    for (const v of g[gruppe]) hilfe.andere.push({ ...v, gruppe: titel || v.gruppe });
  }
  hilfe.andere.splice(6);
  return hilfe;
}

// Häuser einer Straße (Indexzeile { name, artName|art, ort }) als Map Adress-ID → Einträge; jeHaus = Zahlen aus dem Paket.
export async function strassenHaeuser(s, lader) {
  const scherbe = await lader.strassenScherbe(praefix2(s.name));
  const liste = (scherbe && scherbe[`${s.name}|${s.artName || s.art}|${s.ort}`]) || [];
  const m = new Map(); m.jeHaus = true;
  for (const x of liste) {
    if (Array.isArray(x)) m.set(x[0], (m.get(x[0]) || 0) + x[1]);
    else { m.set(x, (m.get(x) || 0) + 1); m.jeHaus = false; }
  }
  return m;
}

// Auswahl → Treffermenge. adressIds sind die Häuser, die die Karte hervorhebt; zaehler zählt
// Einträge je Haus; personen ist nur bei Namenssuche gefüllt (Liste zeigt dann Personen).
export async function treffer(auswahl, lader) {
  const zaehler = new Map();
  let personen = null;
  let hinweis = false;
  let gruppen = null;
  let suchnotiz = null;   // Personensuche: über abgekürzte Vornamen bzw. Vorname zuerst gefunden (B02, B09)
  let praefixe = null;    // Personensuche: Namensanfänge, deren Ortsscherben die Orte der Treffer tragen (B64)
  // Straße (B12): der Straßenindex führt jede Adresse einmal — Zahl der Einträge je Haus ist hier nicht bekannt, nur die
  // Summe über die Straße (zeilen im Index). Die Liste zeigt deshalb Häuser und diese Summe, keine „1 Einträge“ je Zeile.
  // Seit dem Export 2026-12-01 führen die Straßenscherben [Adress-ID, Einträge im Haus]; die Liste zeigt die Zahl dann je Zeile
  // (jeHaus). Ältere Pakete mit reinen IDs: wie bisher nur die Summe aus dem Index.
  const strasse = auswahl.art === "strasse" || auswahl.art === "haeuser" ? { zeilen: Number.isFinite(auswahl.zeilen) ? auswahl.zeilen : null, jeHaus: false } : null;
  if (auswahl.art === "strasse") {
    const haeuser = await strassenHaeuser(auswahl, lader);
    for (const [a, n] of haeuser) zaehler.set(a, n);
    strasse.jeHaus = haeuser.jeHaus;
  } else if (auswahl.art === "haeuser") {
    // ausgewählte Häuser einer Hausnummernsuche (B03): [[Adress-ID, Einträge]]
    for (const [a, n] of auswahl.haeuser) zaehler.set(a, n);
    strasse.jeHaus = auswahl.haeuser.every(([, n]) => n != null);
    strasse.zeilen = strasse.jeHaus ? auswahl.haeuser.reduce((s, [, n]) => s + n, 0) : null;
  } else if (auswahl.art === "beruf") {
    const s = await lader.berufeScherbe(praefix2(auswahl.beruf));
    for (const [a, n] of (s && s[auswahl.beruf]) || []) zaehler.set(a, n);
  } else if (auswahl.art === "person") {
    const namen = await personenSuche(auswahl.q, lader);
    // Einträge ohne Vornamen ans Ende (UX-Konzeptprüfung 2026-12-10): bei „Schmitz“ standen sonst 47 Zeilen ohne Vornamen und
    // Beruf vor allen anderen, weil der Index nach „Nachname Vorname“ sortiert ist. Sonst bleibt die Reihenfolge (stabile Sortierung).
    personen = namen.zeilen.map(person).sort((a, b) => (a.vorname ? 0 : 1) - (b.vorname ? 0 : 1));
    suchnotiz = { abkuerzungen: namen.abkuerzungen, vertauscht: namen.vertauscht };
    praefixe = namen.praefixe;
    for (const p of personen) zaehler.set(p.adressId, (zaehler.get(p.adressId) || 0) + 1);
    hinweis = hinweisHJ(auswahl.q, personen);
  } else if (auswahl.art === "firma") {
    zaehler.set(auswahl.adressId, 1);
  } else if (auswahl.art === "vergleich") {
    // Vergleich (Spec Themenbaum §3): je Schlüssel eine Gruppe mit Farbe nach Platz; die Gesamtmenge ist die Vereinigung.
    gruppen = [];
    let normen = null;
    for (const [i, s] of (auswahl.schluessel || []).entries()) {
      const { typ, wert } = schluessel(s);
      let name = wert, z = new Map();
      if (typ === "eig") {
        const sch = await lader.eigentuemerScherbe(praefix2(wert));
        z = new Map((sch && sch[wert]) || []);
      } else if (typ === "rub") {
        // Gewerberubrik (Teil III): Scherbe nach Präfix der Rubrik, Zähler = Betriebe im Haus
        const sch = await lader.rubrikScherbe(praefix2(wert));
        z = new Map((sch && sch[wert]) || []);
      } else if (typ === "norm") {
        normen = normen || (await lader.berufeNorm()) || [];
        const eintrag = normen.find((n) => n[2] === wert);
        if (eintrag) {
          name = eintrag[1];
          const sch = await lader.berufeNormScherbe(praefix2(name));
          z = new Map((sch && sch[wert]) || []);
        }
      }
      for (const [a, n] of z) zaehler.set(a, (zaehler.get(a) || 0) + n);
      gruppen.push({ schluessel: s, name, farbe: FARBEN.gruppen[i % FARBEN.gruppen.length], adressIds: [...z.keys()], zaehler: z });
    }
  }
  // beruf: Schreibung der Berufssuche — der CSV-Export nimmt nur Einträge mit genau dieser Schreibung (B45).
  return { adressIds: [...zaehler.keys()], zaehler, personen, hinweisHJ: hinweis, gruppen, strasse, suchnotiz, praefixe, vorab: auswahl.vorab || null,
           beruf: auswahl.art === "beruf" ? auswahl.beruf : null };
}
