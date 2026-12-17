// Einzelne Eigentümer im Merkmal „Eigentümer des Hauses“ (Christos 2026-12-14, S06.F1 und S06.F3): Neben den Klassen (Bergbau,
// Industrie …) lassen sich benannte Eigentümer wählen, auf der Karte wie in der Auswertung. Innerhalb des Merkmals genügt einer der
// gewählten Werte: „Bergbau“ und „Vereinigte Stahlwerke AG“ zusammen sind die Häuser der Klasse oder dieses Konzerns.
// In der Wahl stehen Klassen mit ihrem Schlüssel, Eigentümer mit ihrem Namen. Rein, ohne DOM.
import { KATEGORIEN } from "./kategorien.js";
import { esc } from "./popup.js";
import { falte } from "./schluessel.js";

const zahlText = (n) => Number(n).toLocaleString("de-DE");
// einzel: T.code.besitz.einzel aus neu_haustabelle.js { werte, klasse, haeuser, nr }
export const einzelVon = (T) => (T.code.besitz && T.code.besitz.einzel) || null;
export const istEinzel = (m, wert) => m.k === "besitz" && !!wert && !(wert in KATEGORIEN) && !(wert in (m.text || {}));
export const klasseVon = (T, name) => { const e = einzelVon(T), i = e ? e.nr.get(name) : undefined; return i === undefined ? "" : e.klasse[i]; };

// Je Haus 1, wenn es einem der gewählten Eigentümer gehört; null, wenn keiner einzeln gewählt ist.
export function einzelMaske(T, m, werte) {
  const e = m.k === "besitz" ? einzelVon(T) : null, gewaehlt = e ? (werte || []).filter((w) => e.nr.has(w)) : [];
  if (!gewaehlt.length) return null;
  const maske = new Uint8Array(T.n);
  for (const w of gewaehlt) for (const h of e.haeuser[e.nr.get(w)]) maske[h] = 1;
  return maske;
}
// Häuser je Eigentümer in einer Menge von Häusern (Auswahl ohne das Merkmal selbst). Gibt ein Feld in der Reihenfolge von einzel.werte.
export function einzelZahlen(T, haeuser) {
  const da = new Uint8Array(T.n);
  for (const h of haeuser) da[h] = 1;
  return einzelVon(T).haeuser.map((l) => { let n = 0; for (const h of l) n += da[h]; return n; });
}

// Liste einzelner Eigentümer im Ausklappfeld: aufgeklappte Klasse oder Treffer der Suche im Feld, höchstens MAX, gewählte zuerst.
const MAX = 40;
export function einzelHtml(T, { klasse = "", q = "", wahl = [], zahlen, farbfleck = () => "" }) {
  const e = einzelVon(T), such = falte(q.trim());
  if (!e || (!klasse && !such)) return "";
  let l = e.werte.map((name, i) => ({ name, i })).filter((x) => (such ? falte(x.name).includes(such) : e.klasse[x.i] === klasse));
  const gesamt = l.length;
  l.sort((a, b) => wahl.includes(b.name) - wahl.includes(a.name) || zahlen[b.i] - zahlen[a.i] || a.name.localeCompare(b.name, "de"));
  if (!such) l = l.filter((x) => zahlen[x.i] || wahl.includes(x.name));
  const mehr = l.length - MAX;
  l = l.slice(0, MAX);
  return `<div class="einzel" id="einzel-${esc(klasse || "suche")}">` + (such ? `<div class="klein">Einzelne Eigentümer</div>` : "") + (l.length ? l.map((x) => {
    const an = wahl.includes(x.name);
    return `<button type="button" class="wert${an ? " gewaehlt" : ""}${zahlen[x.i] ? "" : " null"}" data-wert="besitz:${esc(x.name)}" aria-pressed="${an}">${an ? farbfleck(x.name) : ""}${esc(x.name)}${such ? ` <small>${esc(KATEGORIEN[e.klasse[x.i]] || e.klasse[x.i])}</small>` : ""} <small>${zahlText(zahlen[x.i])}</small></button>`;
  }).join("") : `<div class="klein">${gesamt ? "In dieser Auswahl hat keiner Häuser." : "Kein benannter Eigentümer passt."}</div>`) + (mehr > 0 ? `<div class="klein">${zahlText(mehr)} weitere: über die Suche oben.</div>` : "") + `</div>`;
}
// Schalter neben einer Klasse; nichts, wenn die Klasse keine benannten Eigentümer hat.
export function klasseSchalter(T, klasse, offen) {
  const e = einzelVon(T), n = e ? e.klasse.filter((k) => k === klasse).length : 0;
  return n ? `<button type="button" class="einzel-auf" data-klasse="${esc(klasse)}" aria-expanded="${offen}" aria-label="Einzelne Eigentümer der Klasse ${esc(KATEGORIEN[klasse] || klasse)}">einzelne ${offen ? "⌃" : "›"}</button>` : "";
}
export const EINZEL_HINWEIS = "Über „einzelne ›“ oder die Suche lassen sich auch benannte Eigentümer wählen, etwa die Fried. Krupp AG.";

// Die Klassen folgen der Kuratierung: Montankonzerne sind „Industrie“. Wer Zechenhäuser sucht, sähe unter „Bergbau“ nur einen Teil
// (Katernberg: 22 Häuser gegen 1.473); der Hinweis steht deshalb an der Klasse selbst (Christos 2026-12-17, S06.F2).
export const BERGBAU_HINWEIS = "Häuser von Montankonzernen wie den Vereinigten Stahlwerken stehen unter „Industrie“.";
export const klassenHinweis = (m, w) => (m.k === "besitz" && w === "bergbau" ? `<p class="klein klassenhinweis">${BERGBAU_HINWEIS}</p>` : "");
// In der Legende nur, wenn „Bergbau“ ohne „Industrie“ gewählt ist: Dann fehlen diese Häuser auf der Karte.
export const bergbauOhneIndustrie = (m, wahl) => m.k === "besitz" && wahl.includes("bergbau") && !wahl.includes("industrie");
