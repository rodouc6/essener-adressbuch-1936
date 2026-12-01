import { falte } from "./schluessel.js";

// Reiner Nachschlag im Straßenindex (kein DOM, kein Netzwerk) — testbar ohne Lader/Browser.
// q kann "Name" oder "Name (Ort)" sein: Letzteres liefern die Vorschlagslinks der Startseite/
// Sidebar sowie ein alter Browserverlaufs-Eintrag (q= aus schreibeZustand vor Fix-Runde 1, wo
// noch v.text statt v.name geschrieben wurde) — der Klammerzusatz wird toleriert, nicht verlangt.
// Rückgabe: { art: "strasse", name, artName, ort } oder null, wenn kein Straßenname passt.
export function strasseAusText(q, strassen) {
  const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec((q || "").trim());
  const name = m ? m[1] : (q || "");
  const ort = m ? m[2] : null;
  const k = falte(name);
  if (!k) return null;
  const alle = (strassen || []).filter((s) => s.schluessel === k);
  if (!alle.length) return null;
  // Ist der Klammer-Ort unter den Treffern bekannt, geht er den anderen Auswahlregeln vor —
  // sonst bliebe z. B. bei zwei Orten mit gleichem Straßennamen der falsche mit mehr Zeilen übrig.
  const kandidaten = ort && alle.some((s) => s.ort === ort) ? alle.filter((s) => s.ort === ort) : alle;
  const treffer = kandidaten.find((s) => s.art === "heute") || kandidaten.slice().sort((a, b) => b.zeilen - a.zeilen)[0];
  return { art: "strasse", name: treffer.name, artName: treffer.art, ort: treffer.ort, zeilen: treffer.zeilen };
}

// Straßenlisten natürlich nach Hausnummer (B11): 1, 1a, 2, 10 statt Speicherreihenfolge. Bei einem Straßennamen von
// 1936 zählt die historische Hausnummer (Ende der Adresse im Adressbuch; die Schreibung der Straße schwankt dort,
// „Alfredstr.“/„Alfredstraße“), bei einem heutigen Namen heutige Straße und Hausnummer. Ohne Nummer oder ohne
// Kurzindex-Eintrag (bzw. ohne heutige Straße) ans Ende; bei Gleichstand bleibt die bisherige Reihenfolge.
const NATUERLICH = new Intl.Collator("de", { numeric: true, sensitivity: "base" });
export function hausnrAusAdresse(text) {
  const m = /\s(\d[^\s]*(?:\s*[-–/]\s*\d[^\s]*)?)\s*$/.exec(text || "");
  return m ? m[1] : "";
}
export function sortiereNachHausnummer(ids, eig, artName) {
  const schluessel = (id) => {
    const e = eig.get(id);
    if (!e) return null;
    if (artName === "1936") return ["", hausnrAusAdresse(e.historisch)];
    return e.strasse_heute ? [e.strasse_heute, e.hausnr || ""] : null;
  };
  const vergleiche = (a, b) => {
    if (!a || !b) return a ? -1 : b ? 1 : 0;
    const s = NATUERLICH.compare(a[0], b[0]);
    if (s) return s;
    if (!a[1] || !b[1]) return a[1] ? -1 : b[1] ? 1 : 0;
    return NATUERLICH.compare(a[1], b[1]);
  };
  return ids.map((id, i) => ({ id, i, k: schluessel(id) }))
    .sort((x, y) => vergleiche(x.k, y.k) || x.i - y.i).map((x) => x.id);
}
