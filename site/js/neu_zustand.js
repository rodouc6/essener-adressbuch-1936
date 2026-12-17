// Zustand der Karte mit Mehrfachauswahl (karte.html) in der Adresse der Seite: reproduzierbare, teilbare Links.
//   stadtteil=Katernberg|Steele   gewählte Werte je Merkmal, Trenner | (Namen der Parameter: MERKMALE[].param)
//   s=person:Krupp|rub:Bäcker     Suchmarken: person | strasse | beruf | norm (geprüfter Beruf) | eig (Eigentümer) | rub (Rubrik)
//   farbe=stellung                von Hand gewählte Färbung: ein Merkmal, "suche" = nach Suchmarke, "einheitlich". Ohne
//                                 Angabe folgt die Farbe der Auswahl (autoFarbe): gleiche Auswahl, gleiches Bild
//   id=<Haus>[.<Eintrag>]         geöffnetes Haus;  punkt=<Haus>: Liste der Häuser auf demselben Kartenpunkt
//   karte, plan, zechen, z, c     wie bei der bisherigen Karte (zustand.js)
// Links der bisherigen Karte (q, beruf, vergleich, ebene, thema, klassen) werden gelesen und übersetzt, aber nicht mehr geschrieben.
import { MERKMALE, EINFAERBEN } from "./neu_merkmale.js";

export const MAX_MARKEN = 5;
export const MARKENARTEN = ["person", "strasse", "beruf", "norm", "eig", "rub"];
const KARTEN = ["positron", "liberty"];
// Themen der bisherigen Karte → Merkmal der Einfärbung
const THEMA_MERKMAL = { berufe: "stellung", besitz: "besitz", bergbau: "bergbau" };

export function leer() {
  return { wahl: Object.fromEntries(MERKMALE.map((m) => [m.k, []])), s: [], farbe: "", hand: false, id: "", punkt: "", karte: "positron", plan: 0, zechen: 0, z: null, c: null, alt: null, entfallen: [], zeche: "" };
}

// Färbung, die sich allein aus der Auswahl ergibt (Entscheidung Christos 2026-12-17, S05.F1): mehrere Suchmarken nach der Suche;
// sonst nach dem Merkmal mit gewählten Werten, schon ab dem ersten; bei mehreren Merkmalen nach dem mit den meisten gewählten
// Werten, bei gleich vielen nach dem ersten in der Reihenfolge der Leiste; sonst eine einzelne Suche; sonst einheitlich.
export function autoFarbe(z) {
  if (z.s.length > 1) return "suche";
  let best = "", n = 0;
  for (const m of MERKMALE) if (m.faerbbar && z.wahl[m.k].length > n) { best = m.k; n = z.wahl[m.k].length; }
  return best || (z.s.length ? "suche" : "");
}
// Färbung von Hand wählen; entspricht sie der selbsttätigen, gilt wieder die selbsttätige.
export function setzeFarbe(z, farbe) { z.farbe = farbe; z.hand = farbe !== autoFarbe(z); }

const eindeutig = (liste) => [...new Set(liste)];
function marke(text) {
  const i = String(text).indexOf(":");
  if (i < 1) return null;
  const art = text.slice(0, i), wert = text.slice(i + 1).trim();
  return MARKENARTEN.includes(art) && wert ? { art, wert } : null;
}
function zahl(wert, min, max, standard) {
  if (wert === null || wert === "") return standard;
  const n = Number(wert);
  return Number.isNaN(n) ? standard : Math.min(Math.max(n, min), max);
}

export function lies(search) {
  const p = new URLSearchParams((search || "").replace(/^[?#]/, ""));
  const z = leer();
  for (const m of MERKMALE) z.wahl[m.k] = eindeutig((p.get(m.param) || "").split("|").map((w) => w.trim()).filter(Boolean));
  const marken = (p.get("s") || "").split("|").map(marke).filter(Boolean);
  const gewaehlt = p.get("farbe");
  z.hand = gewaehlt === "einheitlich" || (!!gewaehlt && EINFAERBEN.includes(gewaehlt));
  z.farbe = z.hand && gewaehlt !== "einheitlich" ? gewaehlt : "";
  z.id = p.get("id") || "";
  const punkt = p.get("punkt") || (p.get("stapel") || "").replace(/^a:/, "");   // stapel: Name der bisherigen Karte
  z.punkt = /^[0-9a-f]{6,40}$/i.test(punkt) ? punkt : "";
  z.karte = KARTEN.includes(p.get("karte")) ? p.get("karte") : "positron";
  z.plan = zahl(p.get("plan"), 0, 1, 0);
  z.zeche = p.get("zeche") || "";                          // eine Zeche ansteuern (Startseite); wird nicht wieder geschrieben
  z.zechen = p.get("zechen") === "1" || z.zeche ? 1 : 0;
  z.z = p.get("z") && Number.isFinite(Number(p.get("z"))) ? Math.min(Math.max(Number(p.get("z")), 9), 18) : null;
  const c = p.get("c") ? p.get("c").split(",").map(Number) : null;
  z.c = c && c.length === 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90 ? c : null;

  // ---- Links der bisherigen Karte ----
  if (p.get("ebene") && !z.wahl.teil.length) {
    const teile = p.get("ebene").split(",").filter((t) => ["I", "II", "III"].includes(t));
    if (teile.length && teile.length < 3) z.wahl.teil = eindeutig(teile);
  }
  if (p.get("beruf")) marken.push({ art: "beruf", wert: p.get("beruf") });
  for (const s of (p.get("vergleich") || "").split("|")) { const m = marke(s); if (m) marken.push(m); }
  for (const n of (p.get("eigentuemer") || "").split("|")) if (n.trim()) marken.push({ art: "eig", wert: n.trim() });
  if (p.get("ohdab")) marken.push({ art: "norm", wert: p.get("ohdab") });
  const thema = THEMA_MERKMAL[p.get("thema")];
  if (thema && !z.hand) {
    z.farbe = thema; z.hand = true;
    const klassen = p.get("klassen");
    if (klassen && klassen !== "keine" && !z.wahl[thema].length) z.wahl[thema] = eindeutig(klassen.split(",").map((k) => k.trim()).filter(Boolean));
    if (p.get("thema") === "bergbau" && p.get("zechen") === null) z.zechen = 1;   // das Thema Bergbau blendete die Zechen mit ein
  }
  // Einschränkungen der bisherigen Karte, die es hier nicht gibt: nicht still mehr zeigen, als der Link meinte (neu_app.js meldet sie)
  z.entfallen = [["praez", "nach Genauigkeit der Verortung"], ["vorschlaege", "ohne Vorschläge der Automatik"]].filter(([k]) => p.get(k)).map(([, t]) => t);
  // Freitext der bisherigen Karte: ob Straße oder Name, entscheidet erst die Suche (neu_app.js)
  if (p.get("q") && !marken.length) z.alt = { q: p.get("q") };
  z.s = [];
  for (const m of marken) if (!z.s.some((x) => x.art === m.art && x.wert === m.wert) && z.s.length < MAX_MARKEN) z.s.push(m);
  setzeFarbe(z, z.hand ? z.farbe : autoFarbe(z));
  return z;
}

export function schreibe(z) {
  const p = new URLSearchParams();
  for (const m of MERKMALE) if (z.wahl[m.k] && z.wahl[m.k].length) p.set(m.param, z.wahl[m.k].join("|"));
  if (z.s && z.s.length) p.set("s", z.s.map((m) => `${m.art}:${m.wert}`).join("|"));
  if (z.hand) p.set("farbe", z.farbe || "einheitlich");
  if (z.id) p.set("id", z.id);
  if (z.punkt) p.set("punkt", z.punkt);
  if (z.karte && z.karte !== "positron") p.set("karte", z.karte);
  if (z.plan > 0) p.set("plan", String(z.plan));
  if (z.zechen) p.set("zechen", "1");
  if (z.z !== null && z.z !== undefined) p.set("z", String(z.z));
  if (z.c) p.set("c", z.c.join(","));
  // URLSearchParams kodiert Komma, Pipe und Doppelpunkt; für lesbare Links zurücknehmen (wie zustand.js).
  return p.toString().replace(/%2C/g, ",").replace(/%7C/g, "|").replace(/%3A/g, ":");
}

// Übergabe an die Auswertung und Vergleich zweier Zustände ohne Kartenausschnitt.
export function ohneAusschnitt(z) { return { ...z, z: null, c: null }; }
export function gleich(a, b) { return schreibe(a) === schreibe(b); }
