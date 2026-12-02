// Tastaturfokus über ein Neuzeichnen hinweg retten (B60): Seitenleiste, Themenbaum und Hausansicht werden per innerHTML neu
// gezeichnet; das fokussierte Element verschwindet dabei, und der Fokus fiele auf <body> zurück (nächster Tab beginnt oben).
// Vorher wird ein stabiler Selektor des fokussierten Elements gemerkt (aus seinen data-Attributen), danach dasselbe Element im
// neuen Inhalt fokussiert — oder, wenn es nicht mehr da ist, ein Ersatz.

// Attribute, die ein Bedienelement eindeutig kennzeichnen, in dieser Reihenfolge geprüft.
export const FOKUS_ATTRIBUTE = ["data-klasse", "data-nur", "data-auf", "data-alle", "data-alle-an", "data-alle-aus", "data-text-auf",
  "data-thema-aus", "data-vorschlaege", "data-schluessel", "data-ebene", "data-thema", "data-filter", "data-praez", "data-export",
  "data-teil", "data-weg", "data-wahl", "data-q", "data-zitat", "data-mehr", "data-zurueck", "data-stadtteil-aus", "data-filter-aus"];

// Wert für einen CSS-Attributselektor in doppelten Anführungszeichen.
export function cssWert(w) { return String(w).replace(/["\\]/g, "\\$&").replace(/\n/g, "\\a "); }

// attribute: { name: wert } des fokussierten Elements → Selektor oder null. Trefferzeilen über Adresse und Eintrag.
export function fokusSelektor(attribute) {
  if (!attribute) return null;
  if (attribute["data-adresse"] != null && attribute["data-wahl"] == null) {
    const e = attribute["data-eintrag"];
    return `.treffer[data-adresse="${cssWert(attribute["data-adresse"])}"]` + (e != null ? `[data-eintrag="${cssWert(e)}"]` : ":not([data-eintrag])");
  }
  for (const a of FOKUS_ATTRIBUTE) if (attribute[a] != null) return `[${a}="${cssWert(attribute[a])}"]`;
  return null;
}

// { sel, tastatur } des fokussierten Elements, wenn es in container liegt, sonst null. tastatur: der Fokus war sichtbar
// (:focus-visible, also per Tastatur gesetzt) — nur dann darf ein Ersatzziel wie das Suchfeld den Fokus bekommen; nach einem
// Tipp am Handy öffnete das Suchfeld sonst die Bildschirmtastatur.
export function fokusMerken(container, dok = document) {
  const el = dok.activeElement;
  if (!el || el === dok.body || !container.contains(el)) return null;
  const attribute = {};
  for (const a of el.attributes) attribute[a.name] = a.value;
  const sel = fokusSelektor(attribute);
  let tastatur = false;
  try { tastatur = el.matches(":focus-visible"); } catch { /* ältere Browser */ }
  return sel ? { sel, tastatur } : null;
}

// Der Fokus ist verloren (auf <body>), etwa weil das Element beim Laden verschwand.
export function fokusVerloren(dok = document) { return !dok.activeElement || dok.activeElement === dok.body; }

// Erstes Ziel fokussieren, das es gibt und das den Fokus annimmt (nicht disabled, nicht verborgen). ziele: Selektoren (in
// container gesucht) oder Elemente. Gibt das fokussierte Element zurück oder null.
export function fokusSetzen(container, ziele, dok = document) {
  for (const z of ziele) {
    if (!z) continue;
    const el = typeof z === "string" ? container.querySelector(z) : z;
    if (!el || el.disabled) continue;
    el.focus();
    if (dok.activeElement === el) return el;
  }
  return null;
}

// Ersatzziele, wenn das gemerkte Element nach dem Neuzeichnen fehlt oder gesperrt ist (Selektor → Selektoren):
// „alle an“/„alle aus“ sperren sich selbst → der andere Knopf; „alle n anzeigen“ verschwindet → die erste neu gezeigte Pill;
// „×“ einer Vergleichsgruppe → die nächste Gruppe; „Filter aufheben“ → die Stadtteilwahl bzw. der Filterkopf; ein Reiter → der aktive.
export function fokusErsatz(selektor, { pillsKurz = 15 } = {}) {
  const s = String(selektor || "");
  if (s.startsWith("[data-alle-an=")) return ["[data-alle-aus]"];
  if (s.startsWith("[data-alle-aus=")) return ["[data-alle-an]"];
  if (s.startsWith("[data-alle=")) return [`.pills-s > .pill-s:nth-child(${pillsKurz + 1})`];
  if (s.startsWith("[data-weg=")) return ["[data-weg]"];
  if (s.startsWith("[data-filter-aus=") || s.startsWith("[data-stadtteil-aus=")) return ['[data-filter="stadtteil"]', "details.filter > summary"];
  if (s.startsWith("[data-teil=")) return ['.reiter [aria-pressed="true"]'];
  return [];
}
