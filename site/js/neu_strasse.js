// „Straße entlang“ in der Hausansicht der neuen Karte: voriges und nächstes Haus derselben Straße, nach Hausnummer.
// Am 14.12.2026 aus Variante A als beizubehalten entschieden; Prüfszenario S02 zeigte, dass es in der neuen Karte fehlte.
// Rein, auf der Haustabelle (neu_haustabelle.js): keine weiteren Dateien nötig.
//
// Festlegungen:
//   - Eine Straße ist hier ein Name im selben Stadtteil. Zwei gleichnamige Straßen in verschiedenen Stadtteilen werden so nie
//     vermengt; dafür endet der Lauf an der Stadtteilgrenze, auch wenn die Straße weitergeht.
//   - Alle Adressen mit Hausnummer laufen mit, auch nur straßengenau verortete: Die Nummer stammt aus dem Buch, ungenau ist
//     nur ihr Ort auf der Karte. Führt das Datenpaket eine Adresse mehrfach, steht sie auch hier mehrfach.
//   - Adressen nach dem Stadtplan 1935 („Altenhofstr. 5, Katernberg (Stadtplan 1935)“) laufen unter ihrem Namen von 1936.
import { esc } from "./popup.js";

// „Eltingstraße 10a“ → { name: "Eltingstraße", zahl: 10, zusatz: "a", nr: "10a" }; ohne Hausnummer null.
export function hausnummer(adresse) {
  const kern = String(adresse || "").replace(/\s*\(Stadtplan 1935\)\s*$/, "").replace(/,[^,]*$/, "").trim();
  const m = /^(.*?[^\d\s])\s+(\d+)\s*([a-zA-Z]?)$/.exec(kern);
  return m ? { name: m[1].trim(), zahl: Number(m[2]), zusatz: m[3].toLowerCase(), nr: m[2] + m[3].toLowerCase() } : null;
}

// Alle Straßen der Haustabelle: Schlüssel „Name|Stadtteil“ → Häuser in der Reihenfolge der Hausnummern.
export function strassenIndex(T) {
  const st = T.code.stadtteil, index = new Map(), nummern = new Array(T.n).fill(null), schluessel = new Array(T.n).fill("");
  for (let h = 0; h < T.n; h++) {
    const a = hausnummer(T.adresse[h]);
    if (!a) continue;
    nummern[h] = a; schluessel[h] = `${a.name}|${st.werte[st.nr[h]] || ""}`;
    let liste = index.get(schluessel[h]);
    if (!liste) { liste = []; index.set(schluessel[h], liste); }
    liste.push(h);
  }
  for (const liste of index.values()) liste.sort((a, b) => nummern[a].zahl - nummern[b].zahl || nummern[a].zusatz.localeCompare(nummern[b].zusatz, "de") || T.rang[a] - T.rang[b]);
  return { strassen: index, nummern, schluessel };
}

// Lauf eines Hauses: { name, ort, platz (ab 1), anzahl, vor, nach } mit den Nummern der Nachbarhäuser (−1 = keines);
// null, wenn das Haus keine Hausnummer hat oder das einzige seiner Straße ist.
export function strassenlauf(index, T, h) {
  const liste = index.strassen.get(index.schluessel[h]);
  if (!liste || liste.length < 2) return null;
  const i = liste.indexOf(h), [name, ort] = index.schluessel[h].split("|");
  return { name, ort, platz: i + 1, anzahl: liste.length, vor: i > 0 ? liste[i - 1] : -1, nach: i < liste.length - 1 ? liste[i + 1] : -1, nummern: index.nummern };
}

export function strassenlaufHtml(lauf, T) {
  if (!lauf) return "";
  const knopf = (h, richtung) => (h < 0 ? `<span class="ende">${richtung === "vor" ? "Anfang" : "Ende"}</span>`
    : `<button type="button" data-haus="${h}" data-lauf="${richtung}" aria-label="Nr. ${esc(T.adresse[h].split(" ").pop())}, ${richtung === "vor" ? "voriges" : "nächstes"} Haus: ${esc(T.adresse[h])}">` +
      `${richtung === "vor" ? "‹ " : ""}Nr. ${esc(lauf.nummern[h].nr)}${richtung === "nach" ? " ›" : ""}</button>`);
  return `<nav class="strassenlauf" aria-label="Straße entlang">${knopf(lauf.vor, "vor")}` +
    `<span class="mitte">${esc(lauf.name)} · Haus ${lauf.platz} von ${lauf.anzahl}${lauf.ort ? ` · ${esc(lauf.ort)}` : ""}</span>${knopf(lauf.nach, "nach")}</nav>`;
}
