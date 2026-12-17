// Auswertung (auswertung.html): Eintragstabelle im Browser und die Merkmale, nach denen sich auswerten lässt.
// Quelle: daten/eintraege.json und daten/eintraege.bin aus pipeline/lib/eintragstabelle.py, dazu die Haustabelle der Karte
// (neu_haustabelle.js) für alles, was dem Haus gehört (Stadtteil, Verortung, Eigentümerklasse, Lage).
// Die Karte fragt „Häuser, in denen es mindestens einen … gibt“; die Auswertung rechnet je Eintrag: Stellung UND Berufsgruppe
// meinen hier dieselbe Person. Beide Tabellen folgen denselben Zählregeln (im Export gegeneinander geprüft).
import { DATEN, VERSION, EBENEN, FARBEN } from "./konfig.js";
import { merkmal as kartenMerkmal, OHNE } from "./neu_merkmale.js";

export const ZAEHLT_BRANCHE = 1, ZAEHLT_RUBRIK = 2;   // Bits der Spalte „zaehlt“, wie in eintragstabelle.py

// meta: Inhalt von eintraege.json; puffer: ArrayBuffer von eintraege.bin; T: Haustabelle.
//   haus[i]              Nummer des Hauses (Zeile der Haustabelle) des Eintrags i
//   sp[k] = { werte, nr } Merkmal des Eintrags: nr[i] = Platz in werte, 0 = ohne Angabe
//   vomHaus[k]           Merkmal des Hauses, auf die Einträge gelegt (gleiche Form wie sp[k])
//   zaehlt[i]            Bit 1: erste Zeile des Betriebs in seiner Branche im Haus, Bit 2: in seiner Rubrik
//   ab[h]                erster Eintrag des Hauses h (ab[h + 1] der erste des nächsten)
export function entpackeEintraege(meta, puffer, T) {
  if (meta.haeuser !== T.n) throw new Error(`Eintragstabelle: ${meta.haeuser} Häuser, die Haustabelle hat ${T.n}`);
  const roh = {};
  let stelle = 0;
  for (const s of meta.spalten) {
    roh[s.k] = { werte: s.werte || null, nr: s.bytes === 2 ? new Uint16Array(puffer, stelle, s.laenge) : new Uint8Array(puffer, stelle, s.laenge) };
    stelle += s.bytes * s.laenge;
  }
  if (stelle !== puffer.byteLength) throw new Error(`Eintragstabelle: eintraege.bin hat ${puffer.byteLength} Bytes, erwartet sind ${stelle}`);
  const n = meta.n, jeHaus = roh.je_haus.nr, haus = new Uint32Array(n), ab = new Uint32Array(T.n + 1);
  let i = 0;
  for (let h = 0; h < T.n; h++) { ab[h] = i; for (let k = 0; k < jeHaus[h]; k++) haus[i++] = h; }
  ab[T.n] = i;
  if (i !== n) throw new Error(`Eintragstabelle: je_haus ergibt ${i} Einträge, angegeben sind ${n}`);
  const sp = {}, vomHaus = {};
  for (const [k, s] of Object.entries(roh)) if (s.werte) sp[k] = s;
  for (const k of Object.keys(T.code)) {
    const nr = new Uint16Array(n), vom = T.code[k].nr;
    for (let j = 0; j < n; j++) nr[j] = vom[haus[j]];
    vomHaus[k] = { werte: T.code[k].werte, nr };
  }
  return { n, haus, ab, sp, vomHaus, zaehlt: roh.zaehlt.nr, T, abweichungen: meta.abweichungen || [] };
}

export async function ladeEintraege(T, fetchFn = (u) => fetch(u), basis = DATEN, version = VERSION) {
  const marke = version && version !== "dev" ? `?v=${version}` : "";
  const hole = async (datei) => { const r = await fetchFn(`${basis}${datei}${marke}`); if (!r.ok) throw new Error(`Laden fehlgeschlagen: ${datei} (${r.status})`); return r; };
  const [meta, puffer] = await Promise.all([hole("eintraege.json").then((r) => r.json()), hole("eintraege.bin").then((r) => r.arrayBuffer())]);
  return entpackeEintraege(meta, puffer, T);
}

// Merkmale der Auswertung in der Reihenfolge der Leiste.
//   haus: das Merkmal gehört dem Haus und gilt für alle Einträge darin; im Auswertungsblatt zählen dann Häuser.
//   fehl: Wert für „nicht bestimmbar“. Er steht im Blatt eigens, Anteile rechnen ohne ihn (gültige Prozente).
//   gewicht: Bit der Spalte „zaehlt“; gezählt werden Betriebe, nicht Zeilen.
//   einheit: was ein Wert dieses Merkmals zählt.
//   ordnung: feste Reihenfolge der Werte (Rang) statt der Häufigkeit.
//   leer: Bezeichnung für „kein Wert“, wenn das selbst eine Angabe ist (Stand: ohne Vermerk). Solche Einträge zählen dann
//         im Nenner der Anteile mit, statt wie „unbestimmt“ herauszufallen.
const von = (k) => { const m = kartenMerkmal(k); return { text: m.text, farbe: m.farbe }; };
export const MERKMALE = [
  { k: "stadtteil", param: "stadtteil", titel: "Stadtteil", gruppe: "Wo und was", haus: true, suche: true, einheit: "Häuser",
    hinweis: "Heutige Stadtteilgrenzen. Mehrere Stadtteile lassen sich zusammen wählen; das Blatt zeigt dann zum Vergleich die ganze Stadt." },
  { k: "stufe", param: "verortung", titel: "Verortung", gruppe: "Wo und was", haus: true, einheit: "Häuser",
    text: { haus: "hausgenau", strasse: "nur straßengenau", stadtplan: "nach dem Stadtplan 1935" },
    hinweis: "Wie genau das Haus auf der heutigen Karte liegt. Einträge ohne verortete Adresse (rund 7 %) fehlen in Karte und Auswertung." },
  { k: "teil", param: "teil", titel: "Buchteil", gruppe: "Wo und was", einheit: "Einträge", text: EBENEN, farbe: { I: FARBEN.I, II: FARBEN.II, III: FARBEN.III },
    hinweis: "Teil I Einwohner, Teil II Häuser und Eigentümer, Teil III Gewerbe." },
  { k: "stellung", param: "stellung", titel: "Stellung im Beruf", kurz: "Stellung", gruppe: "Einwohner (Teil I)", einheit: "Einwohner", fehl: "unbestimmt", ...von("stellung"),
    hinweis: "Die Position im Beruf, aus der Berufsangabe der Einwohner abgeleitet. Wer keine geprüfte Berufsangabe hat, ist „unbestimmt“ und zählt bei den Anteilen nicht mit. Eigentümerzeilen (Teil II) zählen nicht: dieselbe Person steht oft auch als Einwohner im Buch." },
  { k: "hgruppe", param: "gruppe", titel: "Berufsgruppe", gruppe: "Einwohner (Teil I)", einheit: "Einwohner", fehl: "ungeprueft", suche: true,
    hinweis: "Das Tätigkeitsfeld der Einwohner (Hauptgruppen der Ontologie historischer Berufsbezeichnungen). Ohne geprüfte Berufsangabe: „ohne geprüften Beruf“, bei den Anteilen nicht mitgezählt." },
  { k: "bergbau", param: "bergbau", titel: "Rang im Bergbau", kurz: "Bergbau", gruppe: "Einwohner (Teil I)", einheit: "Einwohner", ordnung: ["leitung", "aufsicht", "belegschaft", "invaliden"], ...von("bergbau"),
    hinweis: "Einwohner mit einem Bergbauberuf, nach Gruppe: Leitung und Beamte, Aufsicht, Belegschaft, Berginvaliden." },
  { k: "beruf", param: "beruf", titel: "Beruf", gruppe: "Einwohner (Teil I)", einheit: "Einwohner", suche: true, max: 60,
    hinweis: "Vereinheitlichte Bezeichnung der geprüften Berufe. Gezeigt sind die häufigsten; die Suche findet alle." },
  { k: "besitz", param: "besitz", titel: "Eigentümer des Hauses", kurz: "Eigentümer", gruppe: "Häuser, Gewerbe, Vermerke", haus: true, einheit: "Häuser", fehl: "ungeprueft", einzeln: true, suche: true, ...von("besitz"),
    hinweis: "Wem das Haus gehörte, nach Art des Eigentümers. Die Klasse gilt für das Haus und damit für alle Einträge darin, auch für Einwohner und Gewerbe." },
  { k: "branche", param: "branche", titel: "Branche", gruppe: "Häuser, Gewerbe, Vermerke", einheit: "Betriebe", gewicht: ZAEHLT_BRANCHE, ...von("branche"),
    hinweis: "Betriebe des Branchenverzeichnisses (Teil III). Jeder Betrieb zählt je Branche einmal, auch wenn er unter mehreren Rubriken steht." },
  { k: "rubrik", param: "rubrik", titel: "Rubrik", gruppe: "Häuser, Gewerbe, Vermerke", einheit: "Betriebe", gewicht: ZAEHLT_RUBRIK, suche: true, max: 60,
    hinweis: "Rubrik im Branchenverzeichnis (Teil III). Gezeigt sind die häufigsten; die Suche findet alle." },
  { k: "stand", param: "stand", titel: "Stand", gruppe: "Häuser, Gewerbe, Vermerke", einheit: "Einträge", leer: "ohne Vermerk",
    hinweis: "Wie im Adressbuch vermerkt (Witwe, Frau, Fräulein, Erben …). Nur wenige Einträge tragen einen solchen Vermerk; verheiratete Frauen sind selten eigens verzeichnet. Anteile gelten für alle Einträge der Auswahl, auch die ohne Vermerk; für den Anteil an den Einwohnern zusätzlich den Buchteil „Einwohner“ wählen." },
  { k: "pruef", param: "pruef", titel: "Prüfstand", gruppe: "Häuser, Gewerbe, Vermerke", einheit: "Einträge",
    text: { hand: "von Hand geprüft", regel: "per Regel gesetzt", claude: "von Claude entschieden", vorschlag: "Vorschlag der Automatik" },
    hinweis: "Wie die Zuordnung zustande kam: Stellung (Teil I), Eigentümerklasse (Teil II), Branche (Teil III). Wer nur mit Handgeprüftem rechnen will, wählt hier „von Hand geprüft“." },
];
export const merkmal = (k) => MERKMALE.find((m) => m.k === k) || null;
// Wonach sich Punkte einfärben lassen: Merkmale mit festen Farben.
export const EINFAERBEN = ["teil", "stellung", "bergbau", "besitz", "branche"];
// Blöcke des Auswertungsblatts: Merkmal und höchste Zahl der Zeilen (0 = alle).
export const BLATT = [["teil", 0], ["stellung", 0], ["hgruppe", 10], ["bergbau", 0], ["besitz", 0], ["branche", 0], ["stand", 0], ["pruef", 0]];
export const FORMEN = ["stadtteile", "hex", "punkte"];

// Spalte eines Merkmals in der Eintragstabelle: eigene Spalte oder die des Hauses.
export const spalte = (E, m) => (m.haus ? E.vomHaus[m.k] : E.sp[m.k]);
export function wertText(m, wert, namen = {}) {
  if (!wert) return m.leer || "ohne Angabe";
  if (m.text && m.text[wert]) return m.text[wert];
  if (m.k === "hgruppe") { const n = namen[wert]; return (n && (n.kurz || n.bezeichnung)) || (wert === "ungeprueft" ? "ohne geprüften Beruf" : wert); }
  return wert;
}
export const wertFarbe = (m, wert) => (m.farbe && m.farbe[wert]) || (wert ? "#6b7280" : OHNE);
