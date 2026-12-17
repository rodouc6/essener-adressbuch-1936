// Haustabelle der Karte mit Mehrfachauswahl (karte.html): alle Häuser mit ihren Merkmalen und Zählfeldern im Speicher.
// Quelle: daten/haeuser.json und daten/haeuser.bin aus pipeline/lib/haustabelle.py. Auf dieser Tabelle rechnet neu_auswahl.js
// Auswahl, Zahlen je Wert und Kartenpunkte; ein „Haus“ ist hier die Nummer h seiner Zeile (0 … n − 1).
import { DATEN, VERSION } from "./konfig.js";
import { falte } from "./schluessel.js";
import { strassenKern } from "./strassenwahl.js";

// meta: Inhalt von haeuser.json; puffer: ArrayBuffer von haeuser.bin (je Wert einer Zählspalte ein Byte je Haus).
//   code[k] = { werte, nr }   Merkmal mit einem Wert je Haus (Stadtteil, Eigentümerklasse, Stufe der Verortung); nr[h] = Platz
//                             in werte, 0 = ohne Angabe
//   zahl[k] = { werte, sp }   Merkmal mit Zählspalten; sp[c][h] = Einträge des Werts werte[c] im Haus h
//   ort[h], amOrt[o]          Häuser mit derselben Koordinate teilen sich einen Kartenpunkt (straßengenau Verortetes, B16)
export function entpacke(meta, puffer) {
  const n = meta.n, zahl = {};
  let ab = 0;
  for (const [k, werte] of Object.entries(meta.spalten)) {
    zahl[k] = { werte, sp: werte.map(() => { const a = new Uint8Array(puffer, ab, n); ab += n; return a; }) };
  }
  if (ab !== puffer.byteLength) throw new Error(`Haustabelle: haeuser.bin hat ${puffer.byteLength} Bytes, erwartet sind ${ab}`);
  const code = {};
  for (const [k, c] of Object.entries(meta.codes)) code[k] = { werte: c.werte, nr: Uint16Array.from(c.nr) };
  const grad = meta.grad || 1e6;
  const T = { n, id: meta.id, adresse: meta.adresse, lng: Float64Array.from(meta.lng, (v) => v / grad), lat: Float64Array.from(meta.lat, (v) => v / grad),
    code, zahl, nrVon: new Map(meta.id.map((id, h) => [id, h])), ort: new Uint32Array(n), amOrt: [] };
  const orte = new Map();
  for (let h = 0; h < n; h++) {
    const s = `${meta.lng[h]},${meta.lat[h]}`;
    let o = orte.get(s);
    if (o === undefined) { o = T.amOrt.length; orte.set(s, o); T.amOrt.push([]); }
    T.ort[h] = o; T.amOrt[o].push(h);
  }
  T.rang = adressRang(meta.adresse);
  return T;
}

// Platz jedes Hauses in der nach Adresse geordneten Liste (Hausnummern als Zahlen: „Grendplatz 9“ vor „Grendplatz 10“).
export function adressRang(adressen) {
  const ordnung = new Intl.Collator("de", { numeric: true });
  const reihe = adressen.map((_, h) => h).sort((a, b) => ordnung.compare(adressen[a], adressen[b]) || a - b);
  const rang = new Uint32Array(adressen.length);
  reihe.forEach((h, i) => { rang[h] = i; });
  return rang;
}

// Zusatz (haeuser_zusatz.json, pipeline/lib/hauszusatz.py) auf die Haustabelle legen:
//   alt         Map Haus → Adresse des Adressbuchs, wo sie von der heutigen abweicht
//   belege      Fundstelle eines abgeleiteten Eigentümers → Buchseiten
//   T.code.besitz.einzel = { werte: [Name], klasse: [Eigentümerklasse], haeuser: [Uint32Array], nr: Map Name → Platz }
// Danach gilt T.rang für die angezeigte Adresse (1936 zuerst). Ohne Zusatz bleibt alles bei der heutigen Adresse.
export function legeZusatz(T, zusatz) {
  T.alt = new Map(); T.belege = {};
  const einzel = { werte: [], klasse: [], haeuser: [], nr: new Map() };
  T.code.besitz.einzel = einzel;
  if (!zusatz) return T;
  if (zusatz.n !== T.n) throw new Error(`Zusatz: ${zusatz.n} Häuser, die Haustabelle hat ${T.n}`);
  for (const [h, t] of Object.entries(zusatz.adresse_1936)) T.alt.set(Number(h), t);
  T.belege = zusatz.belege || {};
  for (const [name, klasse, abstaende] of zusatz.eigentuemer) {
    let h = 0;
    einzel.nr.set(name, einzel.werte.length); einzel.werte.push(name); einzel.klasse.push(klasse);
    einzel.haeuser.push(Uint32Array.from(abstaende, (d) => (h += d)));
  }
  T.rang = adressRang(Array.from({ length: T.n }, (_, h) => T.alt.get(h) || T.adresse[h]));
  return T;
}
// Adresse eines Hauses für Listen und Vorschläge (Christos 2026-12-14, S01.F1): die von 1936 zuerst, die heutige als Zusatz, wenn
// sie abweicht. Gleiche Hausnummer: im Zusatz genügt die Straße. Gibt { text, heute } zurück; heute = "" ohne Abweichung.
export function adresseVon(T, h) {
  const heute = T.adresse[h], alt = T.alt && T.alt.get(h);
  if (!alt) return { text: heute, heute: "" };
  const nr = (t) => (/ (\d+\s*[a-z]?)$/i.exec(t) || ["", ""])[1].replace(/\s/g, "").toLowerCase(), gleich = nr(heute) && alt.split(" / ").every((t) => nr(t) === nr(heute));
  return { text: alt, heute: gleich ? heute.replace(/ \d+\s*[a-z]?$/i, "") : heute };
}
// In einer Zeile: „Von-Epp-Straße 81, Schonnebeck · heute Matthias-Erzberger-Straße“.
export function adressZeile(T, h) {
  const a = adresseVon(T, h), st = T.code.stadtteil, ort = st.werte[st.nr[h]];
  return `${a.text}${ort ? `, ${ort}` : ""}${a.heute ? ` · heute ${a.heute}` : ""}`;
}

// Eingabe „Straße Hausnummer“ → die Häuser mit genau dieser Adresse, heute oder 1936 (S14: „Schützenbahn 56“ gibt es nur im
// Ostviertel, die Straße in mehreren Stadtteilen). Ein Vorschlag je Kartenpunkt; n = Adressdatensätze an diesem Punkt.
// Liegt dieselbe Adresse an mehreren Stellen, stehen alle zur Wahl: Es wird keine still bevorzugt.
const adressKern = (t) => strassenKern(falte(t)).replace(/(\d) ([a-z])$/, "$1$2");
export function hausVorschlaege(T, q) {
  const k = adressKern(q);
  if (!/[a-z].* \d+[a-z]?$/.test(k)) return [];
  if (!T.adressIndex) {
    T.adressIndex = new Map();
    const lege = (t, h) => { const s = adressKern(t), l = T.adressIndex.get(s); if (!l) T.adressIndex.set(s, [h]); else if (l[l.length - 1] !== h) l.push(h); };
    for (let h = 0; h < T.n; h++) { lege(T.adresse[h], h); const alt = T.alt && T.alt.get(h); if (alt) for (const t of alt.split(" / ")) lege(t, h); }
  }
  const jeOrt = new Map(), st = T.code.stadtteil;
  for (const h of T.adressIndex.get(k) || []) { const v = jeOrt.get(T.ort[h]); if (v) v.n++; else jeOrt.set(T.ort[h], { art: "haus", gruppe: "Haus", h, n: 1 }); }
  return [...jeOrt.values()].map((v) => {
    const a = adresseVon(T, v.h);
    return { ...v, text: a.text, untertitel: [st.werte[st.nr[v.h]] || "ohne Stadtteil", a.heute ? `heute ${a.heute}` : "", v.n > 1 ? `${v.n} Adressdatensätze an dieser Stelle` : ""].filter(Boolean).join(" · ") };
  });
}

// Trägt das Haus diese Nummer? Bei einem Straßennamen von 1936 zählt die Nummer von 1936: Umnummerierte Häuser hätten sonst
// die heutige Nummer unter dem alten Straßennamen.
export function hatNummer(T, h, nr, art) {
  const letzte = (t) => adressKern(t).split(" ").pop(), alt = art === "1936" && T.alt ? T.alt.get(h) : "";
  return (alt ? alt.split(" / ") : [T.adresse[h]]).some((t) => letzte(t) === falte(nr).replace(/ /g, ""));
}

// Lädt beide Dateien und den Zusatz (fehlt er in einem älteren Datenpaket, geht es ohne); die Versionsmarke hängt wie beim Lader (daten.js) an der Adresse.
export async function ladeHaustabelle(fetchFn = (u) => fetch(u), basis = DATEN, version = VERSION) {
  const marke = version && version !== "dev" ? `?v=${version}` : "";
  const hole = async (datei) => { const r = await fetchFn(`${basis}${datei}${marke}`); if (!r.ok) throw new Error(`Laden fehlgeschlagen: ${datei} (${r.status})`); return r; };
  const [meta, puffer, zusatz] = await Promise.all([hole("haeuser.json").then((r) => r.json()), hole("haeuser.bin").then((r) => r.arrayBuffer()),
    hole("haeuser_zusatz.json").then((r) => r.json()).catch(() => null)]);
  return legeZusatz(entpacke(meta, puffer), zusatz);
}
