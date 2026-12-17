// Suchmarken der Karte (karte.html) auflösen: die Treffer einer Suche (suche.js) auf die Häuser der Haustabelle legen.
// Gebraucht von der Karte (neu_app.js) und vom Vergleich (vg_app.js), der gemerkte Auswahlen ohne die Kartenseite nachrechnet.
import { treffer } from "./suche.js";

export const markenSchluessel = (m) => `${m.art}:${m.wert}`;
// Straße als Text der Marke: „Name (Ort)“, bei einem Namen von 1936 mit „ [1936]“ — beides zusammen bestimmt die Straße.
const STRASSE = /^(.*) \(([^()]*)\)( \[1936\])?$/;
// Marke { art, wert } → Auswahl, wie suche.js sie versteht; null, wenn die Marke nicht zu deuten ist.
export function auswahlFuer(m) {
  if (m.art === "person") return { art: "person", q: m.wert };
  if (m.art === "beruf") return { art: "beruf", beruf: m.wert };
  if (m.art === "strasse") { const t = STRASSE.exec(m.wert); return t ? { art: "strasse", name: t[1], ort: t[2], artName: t[3] ? "1936" : "heute" } : null; }
  return { art: "vergleich", schluessel: [`${m.art}:${m.wert}`] };
}
// Aufgelöste Marke: n = Treffer je Haus der Haustabelle T, fremd = Treffer in Einträgen ohne Kartenpunkt.
export async function loeseMarke(m, T, lader) {
  const a = auswahlFuer(m);
  if (!a) return null;
  const e = await treffer(a, lader);
  const n = new Uint16Array(T.n);
  let fremd = 0;
  for (const [id, zahl] of e.zaehler) { const h = T.nrVon.get(id); if (h === undefined) fremd += zahl || 1; else n[h] = Math.min(65535, n[h] + (zahl || 1)); }
  const personen = e.personen ? e.personen.map((p) => ({ text: p.text, beruf: p.beruf, untertitel: p.untertitel, teil: p.teil, eintragId: p.eintragId, h: T.nrVon.get(p.adressId) })).filter((p) => p.h !== undefined) : null;
  const text = m.text || (m.art === "norm" && e.gruppen && e.gruppen[0] ? e.gruppen[0].name : m.art === "strasse" ? m.wert.replace(/ \[1936\]$/, "") : m.wert);
  return { art: m.art, wert: m.wert, text, n, personen, fremd, hinweisHJ: !!e.hinweisHJ };
}
