// Zustand der Auswertung (auswertung.html) in der Adresse der Seite, und die Übergabe aus der Karte (karte.html).
//   stadtteil=Katernberg|Steele   gewählte Werte je Merkmal, Trenner | (Namen der Parameter: MERKMALE[].param in aw_daten.js)
//   form=stadtteile|hex|punkte    Darstellung auf der Karte;  farbe=stellung  Einfärbung der Punkte
//   mit=stadt|auswahl|k:…|a:…     Vergleichswert je Zeile im Blatt: ganze Stadt, dieselbe Auswahl in der ganzen Stadt oder eine
//                                 gemerkte Auswahl der Karte (k) bzw. der Auswertung (a), mitn=Name; ohne Angabe selbsttätig
//   reiter=verteilung|stadtteile  Blatt rechts;  ohne=Name: Krupp|…  was die Karte nicht übergeben konnte (nur Hinweis)
import { MERKMALE, EINFAERBEN, FORMEN } from "./aw_daten.js";

export const REITER = ["verteilung", "stadtteile"];
export function leer() {
  return { wahl: Object.fromEntries(MERKMALE.map((m) => [m.k, []])), form: "stadtteile", farbe: "stellung", reiter: "verteilung", mit: "", mitn: "", ohne: [] };
}
const liste = (text) => [...new Set((text || "").split("|").map((w) => w.trim()).filter(Boolean))];

export function lies(search) {
  const p = new URLSearchParams((search || "").replace(/^[?#]/, "")), z = leer();
  for (const m of MERKMALE) z.wahl[m.k] = liste(p.get(m.param));
  if (FORMEN.includes(p.get("form"))) z.form = p.get("form");
  if (EINFAERBEN.includes(p.get("farbe"))) z.farbe = p.get("farbe");
  if (REITER.includes(p.get("reiter"))) z.reiter = p.get("reiter");
  const mit = p.get("mit") || "";
  if (mit === "stadt" || mit === "auswahl" || /^[ka]:/.test(mit)) { z.mit = mit; z.mitn = /^[ka]:/.test(mit) ? (p.get("mitn") || "").trim().slice(0, 80) : ""; }
  z.ohne = liste(p.get("ohne"));
  return z;
}
export function schreibe(z) {
  const p = new URLSearchParams(), l = leer();
  for (const m of MERKMALE) if (z.wahl[m.k] && z.wahl[m.k].length) p.set(m.param, z.wahl[m.k].join("|"));
  if (z.form !== l.form) p.set("form", z.form);
  if (z.farbe !== l.farbe) p.set("farbe", z.farbe);
  if (z.reiter !== l.reiter) p.set("reiter", z.reiter);
  if (z.mit) { p.set("mit", z.mit); if (z.mitn) p.set("mitn", z.mitn); }
  if (z.ohne && z.ohne.length) p.set("ohne", z.ohne.join("|"));
  return p.toString().replace(/%2C/g, ",").replace(/%7C/g, "|").replace(/%3A/g, ":");
}

// Werte aus der Adresse, die das Datenpaket nicht kennt (anderer Datenstand, Tippfehler, ein Beruf unter anderem Namen):
// sie fallen aus der Auswahl und werden gemeldet, statt still eine größere Auswahl zu zeigen. werteVon(m) → Werteliste.
export function bereinige(z, werteVon) {
  const unbekannt = [];
  for (const m of MERKMALE) {
    const bekannt = new Set(werteVon(m));
    const gut = z.wahl[m.k].filter((w) => bekannt.has(w));
    for (const w of z.wahl[m.k]) if (!bekannt.has(w)) unbekannt.push(`${m.titel}: ${w}`);
    z.wahl[m.k] = gut;
  }
  return unbekannt;
}

// Übergabe aus der Karte: dieselben Parameter für die gemeinsamen Merkmale; Suchmarken nach geprüftem Beruf und Rubrik werden
// zu Filtern, ebenso gesuchte Eigentümer; alles andere (Name, Straße, Berufsschreibung) kennt die Eintragstabelle nicht und steht unter „ohne“.
// kartenZustand: Zustand aus neu_zustand.js; marken: aufgelöste Suchmarken mit art, wert, text.
const KARTE_ZU_AUSWERTUNG = { stadtteil: "stadtteil", teil: "teil", stellung: "stellung", hgruppe: "hgruppe", bergbau: "bergbau", besitz: "besitz", branche: "branche" };
const MARKENART = { person: "Name", strasse: "Straße", beruf: "Berufsschreibung", eig: "Eigentümer" };
export function ausKarte(kartenZustand, marken = []) {
  const z = leer();
  for (const [von, nach] of Object.entries(KARTE_ZU_AUSWERTUNG)) z.wahl[nach] = [...(kartenZustand.wahl[von] || [])];
  // Gesuchte Eigentümer werden zu einzeln gewählten. Ist schon nach Eigentümern gefiltert, müssten beide Bedingungen zugleich gelten;
  // das kann die Auswertung nicht ausdrücken und meldet es.
  const eigFrei = !z.wahl.besitz.length;
  for (const m of marken) {
    if (m.art === "eig" && eigFrei) z.wahl.besitz.push(m.wert);
    else if (m.art === "norm") z.wahl.beruf.push(m.text);
    else if (m.art === "rub") z.wahl.rubrik.push(m.wert);
    else z.ohne.push(`${MARKENART[m.art] || "Suche"}: ${m.text || m.wert}`);
  }
  if (EINFAERBEN.includes(kartenZustand.farbe)) z.farbe = kartenZustand.farbe;
  return schreibe(z);
}
