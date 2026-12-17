// Zustand des Vergleichs (vergleich.html) in der Adresse der Seite: zwei bis vier Ebenen nebeneinander.
// Eine Ebene ist eine Auswahl der Karte oder der Auswertung mit einem Namen; gerechnet wird sie auf der Seite neu.
//   e=k:stadtteil=Katernberg&…   eine Ebene je „e“: k = Auswahl der Karte, a = Auswahl der Auswertung, dahinter deren Adresse
//   n=Name                       Name der Ebene, ein „n“ je „e“ in derselben Reihenfolge
//   form=punkte|flaechen         Punkte in einer Karte übereinander oder Flächenkarten nebeneinander
//   feld=stadtteile|hex          Felder der Flächenkarten;  skala=stadt|eigen|gemeinsam  Farben im Vergleich
//                                zur Stadt (Vorgabe), Klassen je Karte oder über alle Karten
//   aus=2,3                      ausgeblendete Ebenen (zählen ab 1)
import { lies as liesKarte, schreibe as schreibeKarte, leer as leerKarte } from "./neu_zustand.js";
import { lies as liesAuswertung, schreibe as schreibeAuswertung, leer as leerAuswertung } from "./aw_zustand.js";

export const MAX_EBENEN = 4, MIN_EBENEN = 2;
export const FORMEN = ["punkte", "flaechen"], FELDER = ["stadtteile", "hex"], SKALEN = ["stadt", "eigen", "gemeinsam"];
const KURZ = { karte: "k", auswertung: "a" }, LANG = { k: "karte", a: "auswertung" };

export function leer() { return { ebenen: [], form: "punkte", feld: "stadtteile", skala: "stadt", aus: [] }; }

// Die Adresse einer Auswahl ohne alles, was nur ihre Darstellung betrifft (Kartenausschnitt, Einfärbung, geöffnetes Haus,
// Form der Karte, Reiter): Zwei Einträge der Merkliste mit derselben Auswahl sind dieselbe Ebene.
export function nurAuswahl(seite, q) {
  if (seite === "karte") { const z = liesKarte(q); return schreibeKarte({ ...leerKarte(), wahl: z.wahl, s: z.s }); }
  const z = liesAuswertung(q); return schreibeAuswertung({ ...leerAuswertung(), wahl: z.wahl });
}
export function ebeneAus(seite, q, name) {
  if (!KURZ[seite]) return null;
  return { seite, q: nurAuswahl(seite, q), name: String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 80) };
}
// Nimmt Ebenen auf, bis vier erreicht sind; dieselbe Auswahl derselben Seite nur einmal.
export function mitEbene(ebenen, e) {
  if (!e || ebenen.length >= MAX_EBENEN || ebenen.some((x) => x.seite === e.seite && x.q === e.q)) return ebenen;
  return [...ebenen, e];
}

export function lies(search) {
  const p = new URLSearchParams((search || "").replace(/^[?#]/, "")), z = leer(), namen = p.getAll("n");
  p.getAll("e").forEach((text, i) => {
    const seite = LANG[text.slice(0, 1)];
    if (!seite || text.slice(1, 2) !== ":") return;
    z.ebenen = mitEbene(z.ebenen, ebeneAus(seite, text.slice(2), namen[i] || ""));
  });
  if (FORMEN.includes(p.get("form"))) z.form = p.get("form");
  if (FELDER.includes(p.get("feld"))) z.feld = p.get("feld");
  if (SKALEN.includes(p.get("skala"))) z.skala = p.get("skala");
  z.aus = [...new Set((p.get("aus") || "").split(",").map((t) => Number(t) - 1).filter((i) => Number.isInteger(i) && i >= 0 && i < z.ebenen.length))].sort();
  return z;
}
export function schreibe(z) {
  const p = new URLSearchParams(), l = leer();
  for (const e of z.ebenen) { p.append("e", `${KURZ[e.seite]}:${e.q}`); p.append("n", e.name); }
  if (z.form !== l.form) p.set("form", z.form);
  if (z.feld !== l.feld) p.set("feld", z.feld);
  if (z.skala !== l.skala) p.set("skala", z.skala);
  if (z.aus.length) p.set("aus", z.aus.map((i) => i + 1).join(","));
  // Lesbarer: Doppelpunkt, Gleichheitszeichen, Strich und Komma bleiben stehen (ein „=“ im Wert stört nicht, getrennt wird
  // am ersten); das „&“ innerhalb einer Ebene muss kodiert bleiben.
  return p.toString().replace(/%3A/g, ":").replace(/%3D/g, "=").replace(/%7C/g, "|").replace(/%2C/g, ",");
}
// Nimmt eine Ebene heraus und rückt die Nummern der ausgeblendeten nach.
export function ohneEbene(z, i) {
  return { ...z, ebenen: z.ebenen.filter((_, j) => j !== i), aus: z.aus.filter((j) => j !== i).map((j) => (j > i ? j - 1 : j)) };
}
