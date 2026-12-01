import { falte } from "./schluessel.js";

// ---- Straße aus Freitext (B03, B10) ----
// Vergleichsschlüssel: „str“ und „straße“ gelten als gleich (gefaltet: „alfredstr“ = „alfredstrasse“).
export function strassenKern(k) { return (k || "").replace(/strasse\b/g, "str"); }

// „Alfredstraße 48 (Rüttenscheid)“ → { name: "Alfredstraße", nr: "48", ort: "Rüttenscheid", voll: "Alfredstraße 48" }. Die Hausnummer
// (Ziffern, optional ein Buchstabe) wird nur abgetrennt, wenn davor ein Name mit Buchstaben steht; Klammerzusatz = Stadtteil.
export function zerlegeAdresse(q) {
  const t = (q || "").trim();
  const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(t);
  const voll = (m ? m[1] : t).trim(); const ort = m ? m[2].trim() : null;
  const n = /^(.*?[^\d\s])\s*(\d+)\s*([a-zA-Z])?\s*$/.exec(voll);
  if (n && /[a-z]{2}/.test(falte(n[1]))) return { name: n[1].trim(), nr: n[2] + (n[3] || "").toLowerCase(), ort, voll };
  return { name: voll, nr: null, ort, voll };
}

// Alle Indexzeilen, die zum Namen passen: gleiche Schreibung oder gleicher Kern; mit bekanntem Ort nur dieser Ort.
export function strassenPool(name, ort, strassen) {
  const k = falte(name); if (!k) return [];
  const kern = strassenKern(k);
  const pool = (strassen || []).filter((s) => s.schluessel === k || strassenKern(s.schluessel) === kern);
  return ort && pool.some((s) => s.ort === ort) ? pool.filter((s) => s.ort === ort) : pool;
}

// Wählbare Straßen zu einem Namen (B10), ohne stille Entscheidung zwischen Stadtteilen: je Stadtteil der heutige Name, wo es ihn
// gibt, sonst die Namen von 1936 (genaue Schreibung vor Kern-Gleichheit). Mit Ort genau eine Zeile (heutiger Name vor 1936, sonst die
// mit den meisten Einträgen). Reihenfolge: heutige Namen, dann 1936, jeweils nach Zahl der Häuser.
export function strassenKandidaten(name, ort, strassen) {
  const k = falte(name);
  const pool = strassenPool(name, ort, strassen);
  if (!pool.length) return [];
  const genau = (l) => { const g = l.filter((s) => s.schluessel === k); return g.length ? g : l; };
  if (ort && pool.every((s) => s.ort === ort)) {
    const l = genau(pool);
    return [l.find((s) => s.art === "heute") || l.slice().sort((a, b) => b.zeilen - a.zeilen)[0]];
  }
  const aus = [];
  for (const o of [...new Set(pool.map((s) => s.ort))]) {
    const imOrt = pool.filter((s) => s.ort === o);
    const heute = genau(imOrt.filter((s) => s.art === "heute"));
    if (heute.length) aus.push(heute[0]);
    else aus.push(...genau(imOrt));
  }
  const rang = (s) => (s.art === "heute" ? 0 : 1);
  return aus.sort((a, b) => rang(a) - rang(b) || (b.adressen_n || 0) - (a.adressen_n || 0) || b.zeilen - a.zeilen);
}

// Hausnummer in den Häusern einer oder mehrerer Straßen suchen (B03). pool: Indexzeilen, jeIds: je Zeile die Adress-IDs, eig: Kurzindex.
// Bei einem Namen von 1936 zählt die Nummer im Adressbuch, sonst die heutige. Ohne Treffer: die nächstkleinere und nächstgrößere
// Nummer, aus den heutigen Namen, wenn es welche gibt (die Zählung kann sich seit 1936 geändert haben, also nicht mischen).
export function normNr(nr) { return String(nr || "").toLowerCase().replace(/\s+/g, ""); }
export function findeHausnummer(pool, jeIds, eig, nr) {
  const ziel = normNr(nr);
  const treffer = []; const nummern = [];
  const mitHeute = pool.some((s) => s.art === "heute");
  pool.forEach((s, i) => {
    for (const id of jeIds[i] || []) {
      const e = eig.get(id); if (!e) continue;
      const nummer = normNr(s.art === "1936" ? hausnrAusAdresse(e.historisch) : e.hausnr);
      if (nummer === ziel) { if (!treffer.includes(id)) treffer.push(id); }
      else if (s.art === "heute" || !mitHeute) { const z = parseInt(nummer, 10); if (Number.isFinite(z)) nummern.push([z, nummer, id]); }
    }
  });
  if (treffer.length) return { treffer, naechste: [] };
  const zahl = parseInt(ziel, 10);
  const unter = nummern.filter((x) => x[0] < zahl || (x[0] === zahl && x[1] < ziel)).sort((a, b) => b[0] - a[0] || NATUERLICH.compare(b[1], a[1]))[0];
  const ueber = nummern.filter((x) => x[0] > zahl || (x[0] === zahl && x[1] > ziel)).sort((a, b) => a[0] - b[0] || NATUERLICH.compare(a[1], b[1]))[0];
  return { treffer, naechste: [unter, ueber].filter(Boolean).map((x) => x[2]) };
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
