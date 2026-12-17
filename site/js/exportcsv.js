import { heutigeAdresse, faksimileUrl } from "./popup.js";
import { schluessel } from "./zustand.js";
import { PRAEZ_TEXT } from "./trefferfilter.js";

// Trenner der beiden CSV-Fassungen (B47): Komma für Programme, Semikolon für Excel mit deutscher Ländereinstellung.
export const TRENNER = { komma: ",", semikolon: ";" };

export function csvZeile(felder, trenner = ",") {
  const muss = new RegExp(`["\\n\\r${trenner === "," ? "," : ";"}]`);
  return felder.map((f) => { const s = ohneFormel(String(f ?? "")); return muss.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(trenner);
}

// Adress-IDs mit Präfix (B47): „026327182752“ oder „27255320e196“ wären für Tabellenprogramme Zahlen (führende Null weg,
// 2,7E+203) und taugten nicht mehr für karte.html?id= — „a:“ hält sie als Text. karte.html liest die ID auch mit Präfix.
export const ID_PRAEFIX = "a:";
export const idText = (id) => (id ? ID_PRAEFIX + id : "");

// stellung/stellung_quelle (B35): Stellung des geprüften Berufs (Schlüssel wie im Thema Berufe) und ob sie von Hand geprüft
// („hand“) oder ein Vorschlag der Automatik („vorschlag“) ist; leer ohne geprüften Beruf und in Teil II/III.
// faksimile_url/karte_url (B46): Seitenbild in der DigiBib und das Haus (mit Eintrag) auf der Karte.
// firma (B45): Firmenzeile des Buchs — bei Eigentümerzeilen (Teil II) und Gewerbe (Teil III) steht der Name oft nur dort.
const KOPF_E = ["eintrag_id", "teil", "seite", "name", "vorname", "firma", "beruf", "stellung", "stellung_quelle", "etage", "stand", "adresse_heute", "adresse_1936", "stadtteil", "praezision", "flags", "adress_id", "faksimile_url", "karte_url"];
const KOPF_A = ["adress_id", "adresse_heute", "adresse_1936", "stadtteil", "praezision", "eintraege", "karte_url"];

// CSV-Formel-Injektion: ein Feld, das mit =, +, - oder @ beginnt, würde manche Tabellenprogramme
// (Excel, LibreOffice) beim Öffnen als Formel ausführen. Ein führendes ' entschärft das, ohne den
// sichtbaren Wert zu ändern.
function ohneFormel(s) {
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

// Gehört ein Eintrag zur Gruppe eines Vergleichs (B45)? Dieselben Regeln wie die Scherben des Exports
// (pipeline/lib/karte_export.py): Beruf = Teil-I-Eintrag mit diesem OhdAB-Schlüssel, Eigentümer = Teil-II-Zeile mit diesem
// kanonischen Namen, Rubrik = Teil-III-Eintrag dieser Rubrik. Andere Schlüssel: kein Eintrag.
export function eintragPasst(e, s) {
  const { typ, wert } = schluessel(s || "");
  if (typ === "norm") return e.teil === "I" && e.ohdab === wert;
  if (typ === "eig") return e.teil === "II" && e.eigentuemer_kanon === wert;
  if (typ === "rub") return e.teil === "III" && e.rubrik === wert;
  return false;
}

// Erklärung für ein Haus einer Eigentümergruppe ohne eigene Zeile dieses Eigentümers (B45): der Besitz kommt dann aus einer
// Sammelzeile des Adressbuchs („2–84 E. …“) oder von der Teil-II-Zeile derselben Hausnummer in anderer Schreibung — Wortlaut
// wie in Popup und Hausansicht. p: Punkteigenschaften aus den Adressscherben (besitz_quelle, besitz_spanne).
const BESITZ_HERKUNFT = { spanne: "Hausnummernspanne", nummer: "gleiche Hausnummer, andere Schreibung" };
export function ohneZeileHinweis(p) {
  const h = p && BESITZ_HERKUNFT[p.besitz_quelle];
  return h ? `kein eigener Eintrag im Haus; Eigentümer laut Adressbuch (${h}): ${p.besitz_spanne}` : "kein eigener Eintrag dieser Gruppe im Haus";
}

// Dateiname (B46): Umlaute und ß umschreiben (ß → ss), Akzente weg, sonst nur Buchstaben, Ziffern und „_“.
const UMSCHRIFT = { ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss" };
export function dateiTeil(text) {
  return String(text || "").replace(/[äöüÄÖÜß]/g, (c) => UMSCHRIFT[c]).normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}
// name: Suche, Beruf oder Gruppe; filter: Stadtteil/Präzision (trefferfilter.filterText ohne Vorsätze); art: komma | semikolon.
export function dateiname(name, { vergleich = false, filter = [], art = "komma" } = {}) {
  const teile = [vergleich ? "vergleich" : dateiTeil(name) || "treffer", ...filter.map(dateiTeil).filter(Boolean), ...(art === "semikolon" ? ["semikolon"] : [])];
  return `essen1936-${teile.join("-")}_CC-BY-SA.csv`;
}

// Fortschritt eines großen Exports (Nachtrag B45): „Fried. Krupp AG“ lädt alle 256 Hausscherben und 256 Adressscherben, mehrere
// Sekunden lang. Gezählt werden Häuser (die Zahl steht vorher fest; wie viele Datenteile noch kommen, nicht). Die Anzeige erscheint
// erst nach `nach` ms, damit kleine Exporte nicht flackern. zeige(text) setzt sie, zeige(null) nimmt sie weg; ende() sagt, ob sie
// zu sehen war. uhr: setTimeout/clearTimeout (für Tests austauschbar).
const zahl = (n) => Number(n).toLocaleString("de-DE");
export const fortschrittText = (fertig, gesamt) =>
  gesamt ? `CSV wird zusammengestellt … ${zahl(fertig)} von ${zahl(gesamt)} ${gesamt === 1 ? "Haus" : "Häusern"}` : "CSV wird zusammengestellt …";
// Eigene Pfeilfunktionen: window.setTimeout als Methode eines anderen Objekts wirft im Browser „Illegal invocation“.
const UHR = { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (t) => clearTimeout(t) };
export function exportFortschritt(zeige, { nach = 300, uhr = UHR } = {}) {
  let sichtbar = false, text = fortschrittText(0, 0);
  const zeit = uhr.setTimeout(() => { sichtbar = true; zeige(text); }, nach);
  return {
    schritt(fertig, gesamt) { text = fortschrittText(fertig, gesamt); if (sichtbar) zeige(text); },
    ende() { uhr.clearTimeout(zeit); const war = sichtbar; if (sichtbar) zeige(null); sichtbar = false; return war; },
  };
}

// opt (B46, B47): { maxEintraege, trenner, faksimile (Seite → Bildnummer), karte (URL von karte.html),
// fortschritt(fertig, gesamt) — nach jedem Haus, Nachtrag B45 }; eine Zahl gilt als maxEintraege.
// Über maxEintraege liefert csvAusTreffern die Häuserliste; zu erkennen an der Kopfzeile.
export const nurHaeuser = (csv) => !csv.slice(0, 40).includes("eintrag_id");
export const HAEUSER_HINWEIS = "Mehr als 5.000 Einträge: Die Datei enthält die Liste der Häuser, nicht die einzelnen Einträge. Für die Einträge die Auswahl verkleinern.";

// Welche Einträge eines Hauses in die Datei kommen (B45): bei der Namenssuche die gefundenen Personen, beim Beruf (Rohtext) die
// Einträge mit genau dieser Schreibung, im Vergleich die Einträge, deren Schlüssel zur Gruppe passt — nicht mehr alle Bewohner.
export async function csvAusTreffern(ergebnis, lader, eig, opt = {}) {
  const { maxEintraege = 5000, trenner = ",", faksimile = null, karte = "karte.html", fortschritt = null } = typeof opt === "number" ? { maxEintraege: opt } : opt;
  const zeile = (felder) => csvZeile(felder, trenner);
  const gesamt = [...ergebnis.zaehler.values()].reduce((a, b) => a + b, 0);
  const zeilen = [];
  // eintrag: Zeile der Einträge-Fassung — adresse_1936 ist dann seine eigene Buchschreibung (zusammengeführtes Haus, B37).
  const adr = (id, eintrag = null) => { const e = eig.get(id) || {}; return [e.historisch ? heutigeAdresse(e) : "", (eintrag && eintrag.schreibung) || e.historisch || "", e.stadtteil || "", PRAEZ_TEXT[e.stufe] || e.stufe || ""]; };
  const kartenUrl = (id, eintrag) => `${karte}?id=${encodeURIComponent(eintrag ? `${id}.${eintrag}` : id)}`;
  const fak = (seite) => (faksimile && faksimileUrl(faksimile[seite])) || "";
  // Vergleich (Spec Themenbaum §3): Spalten gruppe und hinweis; ohne Gruppen ein Block ohne Zusatzspalten.
  const nurIds = ergebnis.personen ? new Set(ergebnis.personen.map((p) => p.eintragId)) : null;
  const bloecke = ergebnis.gruppen
    ? ergebnis.gruppen.map((g) => ({ ids: g.adressIds, zaehler: g.zaehler, gruppe: g.name, passt: (e) => eintragPasst(e, g.schluessel), eig: schluessel(g.schluessel || "").typ === "eig" }))
    : [{ ids: ergebnis.adressIds, zaehler: ergebnis.zaehler, gruppe: null,
         // ergebnis.passt: eigene Regel des Aufrufers (Karte mit Mehrfachauswahl, neu_export.js)
         passt: ergebnis.passt || (nurIds ? (e) => nurIds.has(e.id) : ergebnis.beruf ? (e) => e.beruf === ergebnis.beruf && !e.ohdab : () => true) }];
  const kopfZusatz = ergebnis.gruppen ? ["gruppe", "hinweis"] : [];
  const haeuser = bloecke.reduce((s, b) => s + b.ids.length, 0);
  let fertig = 0;
  if (gesamt <= maxEintraege) {
    zeilen.push(zeile([...KOPF_E, ...kopfZusatz]));
    if (fortschritt) fortschritt(0, haeuser);
    for (const b of bloecke) for (const id of b.ids) {
      const eintraege = ((await lader.scherbe(id)) || []).filter((e) => b.passt(e, id));   // id: Haus des Eintrags, für Regeln je Haus
      for (const e of eintraege) {
        zeilen.push(zeile([e.id, e.teil, e.seite, e.name, e.vorname, e.firma, e.beruf, e.stellung, e.stellung_quelle, e.etage, e.stand, ...adr(id, e), (e.flags || []).join(";"),
          idText(id), fak(e.seite), kartenUrl(id, e.id), ...(b.gruppe != null ? [b.gruppe, ""] : [])]));
      }
      // Haus einer Eigentümergruppe ohne eigene Zeile: eine Zeile für das Haus mit der Herkunft des Besitzes statt nichts.
      if (b.gruppe != null && !eintraege.length) {
        const hinweis = b.eig ? ohneZeileHinweis(await lader.adresse(id).catch(() => null)) : "kein Eintrag dieser Gruppe im Haus";
        zeilen.push(zeile(["", "", "", "", "", "", "", "", "", "", "", ...adr(id), "", idText(id), "", kartenUrl(id), b.gruppe, hinweis]));
      }
      if (fortschritt) fortschritt(++fertig, haeuser);
    }
  } else {
    zeilen.push(zeile([...KOPF_A, ...(ergebnis.gruppen ? ["gruppe"] : [])]));
    for (const b of bloecke) for (const id of b.ids) zeilen.push(zeile([idText(id), ...adr(id), b.zaehler.get(id), kartenUrl(id), ...(b.gruppe != null ? [b.gruppe] : [])]));
  }
  return "\ufeff" + zeilen.join("\r\n") + "\r\n";
}

export function herunterladen(text, dateiname) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = dateiname;
  // Manche Browser (u. a. Firefox) lösen click() nur zuverlässig aus, wenn der Anker im DOM hängt.
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
