// Eigentümer-Vergleich (Spec 2026-09-29 §5/§6): reine Hilfsfunktionen ohne DOM und Karte.
import { esc, anzahl, gruppenMarke } from "./popup.js";
import { schluessel, STANDARD } from "./zustand.js";
import { filterAktiv, PRAEZ_TEXT } from "./trefferfilter.js";

// Grundgesamtheit je Schlüsseltyp (Spec Themenbaum §3): steht unter der Vergleichsleiste, nicht im Popup.
const GRUNDGESAMTHEIT = {
  norm: "Berufe: Einträge des Einwohnerverzeichnisses mit geprüftem Beruf; fast alle Nachnamen mit H, I und J fehlen dort in der Transkription (Seiten 186–258).",
  eig: "Eigentümer: auch Häuser aus Sammelzeilen des Adressbuchs („2–84 E. …“).",
  rub: "Gewerbe: Betriebe des Branchenverzeichnisses (Teil III), ein Punkt je Haus mit Betrieb.",
};
export function grundgesamtheitSaetze(gruppen) {
  const typen = [...new Set(gruppen.map((g) => schluessel(g.schluessel || "").typ))];
  return ["norm", "eig", "rub"].filter((t) => typen.includes(t)).map((t) => GRUNDGESAMTHEIT[t]);
}
const zahl = (n) => n.toLocaleString("de-DE");
// Punkte zeigen Vorkommen, keine Anteile: bei Gruppen über Faktor 10 sagt die Leiste das (Spec §3).
export function ungleichSatz(gruppen) {
  const n = gruppen.map((g) => g.adressIds.length).filter((x) => x > 0);
  if (n.length < 2) return null;
  const max = Math.max(...n), min = Math.min(...n);
  if (max <= 10 * min) return null;
  return `Die Gruppen sind sehr ungleich groß (${zahl(max)} gegen ${zahl(min)} Häuser); Punkte zeigen Vorkommen, keine Anteile.`;
}

// Adresse → { gruppe: Index der ersten Gruppe, mehrfach: in mehr als einer Gruppe }
export function gruppenZuordnung(gruppen) {
  const z = new Map();
  gruppen.forEach((g, i) => {
    for (const id of g.adressIds) {
      const alt = z.get(id);
      if (alt) alt.mehrfach = true; else z.set(id, { gruppe: i, mehrfach: false });
    }
  });
  return z;
}

export function mehrfachZahl(gruppen) {
  let n = 0;
  for (const z of gruppenZuordnung(gruppen).values()) if (z.mehrfach) n++;
  return n;
}

// Top n Stadtteile nach Einträgen; Adressen ohne Kurzindex-Eintrag zählen als „unbekannt“.
export function verteilung(adressIds, zaehler, eig, n = 3) {
  const je = new Map();
  for (const id of adressIds) { const s = (eig.get(id) || {}).stadtteil || "unbekannt"; je.set(s, (je.get(s) || 0) + (zaehler.get(id) || 0)); }
  return [...je.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}
// Top n Stadtteile nach Häusern (B44): die Leiste nennt Häuser wie die Punkte der Karte, nicht Einträge.
export function haeuserJeStadtteil(adressIds, eig, n = 3) {
  return verteilung(adressIds, new Map(adressIds.map((id) => [id, 1])), eig, n);
}

// Zählwort des Zählers je Schlüsseltyp (B44): die Rubrik-Scherben zählen Betriebe (ein Betrieb mit zwei Zeilen zählt einmal).
export function zaehlwort(g) {
  return schluessel(g.schluessel || "").typ === "rub" ? ["Betrieb", "Betriebe"] : ["Eintrag", "Einträge"];
}
// Kurzname des Filters vor den gefilterten Zahlen: der Stadtteil, sonst die Präzision; beides „Bredeney (hausgenau)“.
function filterEtikett(z) {
  const praez = z.praez && z.praez.length < STANDARD.praez.length ? STANDARD.praez.filter((p) => z.praez.includes(p)).map((p) => PRAEZ_TEXT[p]).join(", ") : "";
  return z.stadtteil ? (praez ? `${z.stadtteil} (${praez})` : z.stadtteil) : praez;
}

// z: Zustand mit stadtteil/praez — bei aktivem Filter (Gruppen aus trefferfilter.gefiltert mit `stadtweit`) stehen die Zahlen
// des Filters vorn („Altendorf: 347 Häuser · 349 Einträge“), dahinter die stadtweiten und die größten Stadtteile (B30, B44).
export function vergleichsleisteHtml(gruppen, eig, z = null) {
  const etikett = z && filterAktiv(z) ? filterEtikett(z) : "";
  const zahlen = (haeuser, n, g) => `${anzahl(haeuser, "Haus", "Häuser")} · ${anzahl(n, ...zaehlwort(g))}`;
  const zeilen = gruppen.map((g, i) => {
    const eintraege = [...g.zaehler.values()].reduce((a, b) => a + b, 0);
    const sw = g.stadtweit;
    // Größte Stadtteile stadtweit, in Häusern (B44); bei Stadtteilfilter dessen Zahl schon vorn.
    const top = haeuserJeStadtteil(sw ? sw.adressIds : g.adressIds, eig).map(([s, n]) => `${esc(s)} ${n}`).join(" · ");
    const titel = schluessel(g.schluessel || "").typ === "norm" ? ` title="${esc(g.schluessel)}"` : "";
    const vorn = etikett && sw ? `${esc(etikett)}: ${zahlen(g.adressIds.length, eintraege, g)}` : zahlen(g.adressIds.length, eintraege, g);
    const orte = etikett && sw ? `stadtweit ${zahlen(sw.haeuser, sw.eintraege, g)}${top ? ` · meiste Häuser: ${top}` : ""}` : top ? `meiste Häuser: ${top}` : "";
    return `<div class="zeile">${gruppenMarke(i, g.farbe)} <b${titel}>${esc(g.name)}</b> <small>${vorn}</small>` +
      (orte ? `<small class="orte">${orte}</small>` : "") +
      `<button class="weg" data-weg="${esc(g.schluessel)}" title="${esc(g.name)} entfernen">×</button></div>`;
  });
  const m = mehrfachZahl(gruppen);
  const ring = m ? `<div class="zeile klein">${m} ${m === 1 ? "Haus" : "Häuser"} mit mehreren gewählten Gruppen (Ring)</div>` : "";
  const saetze = grundgesamtheitSaetze(gruppen).map((s) => `<div class="zeile klein">${esc(s)}</div>`).join("");
  const u = ungleichSatz(gruppen);
  return `<div class="vergleich">${zeilen.join("")}${ring}${saetze}${u ? `<div class="zeile klein">${esc(u)}</div>` : ""}</div>`;
}

// Trefferebene (2026-09-29, Befund Christos): alle Treffer als eigene Punktquelle aus dem Kurzindex — unabhängig
// von Kachel-Ausdünnung, Thema und Ebenenfilter. gruppe -1 = ohne Gruppen (schlichte Trefferfarbe).
export function trefferGeoJson(adressIds, zaehler, gruppen, punkte) {
  const zuordnung = gruppen ? gruppenZuordnung(gruppen) : null;
  const features = [];
  for (const id of adressIds) {
    const p = punkte.get(id);
    if (!p || p.lon == null || p.lat == null) continue;
    const z = zuordnung && zuordnung.get(id);
    features.push({ type: "Feature", geometry: { type: "Point", coordinates: [p.lon, p.lat] },
      properties: { id, stufe: p.stufe, stadtteil: p.stadtteil, n: zaehler.get(id) || 0, gruppe: z ? z.gruppe : -1, mehrfach: !!(z && z.mehrfach) } });
  }
  return { type: "FeatureCollection", features };
}
