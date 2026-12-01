// Lücke H–J (B76): ein Wortlaut für alle Seiten. Die Transkription des Vereins für Computergenealogie enthält im
// Einwohnerverzeichnis (Teil I) die Seiten 186–258 nicht; das gedruckte Buch ist vollständig, daher immer „fehlen in der
// Transkription“, nie „in der Vorlage“. Teil II und III sind nicht betroffen. Die Seiten liegen im Faksimile der DigiBib
// (B73); die Bildnummer kommt wie bei den Faksimile-Links der Hausansicht aus daten/faksimile.json.
import { faksimileUrl, esc } from "./popup.js";

export const LUECKE_SEITE = "I-186";
export const LUECKE_LANG = "Im Einwohnerverzeichnis (Teil I) fehlen in der Transkription die Seiten 186–258, also fast alle Nachnamen mit H, I und J. "
  + "Als Eigentümer (Teil II) und im Gewerbeteil (Teil III) sind sie enthalten. Die Originalseiten lassen sich im Faksimile ansehen.";
export const LUECKE_KURZ = "Einwohner (Teil I) mit H, I und J fehlen in der Transkription (Seiten 186–258). "
  + "Als Eigentümer (Teil II) und im Gewerbeteil (Teil III) sind sie enthalten.";
export const LUECKE_LINKTEXT = "Originalseiten im Faksimile ansehen (Teil I, S. 186)";

// Link auf die erste fehlende Seite oder null, wenn die Faksimile-Tabelle fehlt oder die Seite nicht kennt.
export function lueckeFaksimileUrl(faksimile) {
  return faksimile ? faksimileUrl(faksimile[LUECKE_SEITE]) : null;
}

// Hinweis in der Suche: Kurzform, bei 0 Treffern mit „Keine Treffer.“ davor, Link aufs Faksimile, soweit bekannt.
export function lueckeHinweisHtml(faksimile, keineTreffer = false) {
  const url = lueckeFaksimileUrl(faksimile);
  const link = url ? ` <a href="${esc(url)}" target="_blank" rel="noopener">${LUECKE_LINKTEXT}</a>` : "";
  return `<div class="hinweis warn luecke-hj">${keineTreffer ? "Keine Treffer. " : ""}${esc(LUECKE_KURZ)}${link}</div>`;
}

// Statische Seiten (Start, Über): <a data-faksimile="I-186"> bekommt das Ziel aus der Faksimile-Tabelle; ohne Tabelle
// bleibt es Text ohne Link.
export function setzeFaksimileLinks(wurzel, faksimile) {
  for (const a of wurzel.querySelectorAll("a[data-faksimile]")) {
    const url = faksimile ? faksimileUrl(faksimile[a.dataset.faksimile]) : null;
    if (!url) continue;
    a.href = url; a.target = "_blank"; a.rel = "noopener";
  }
}
