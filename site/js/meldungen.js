// Rückmeldungen der Kartenseite: Ladetexte (B32, B63) und Hinweise, wenn eine Kartenquelle ausfällt (B17, B26).
// Die reinen Funktionen (ladeText, fehlerQuelle, fehlerText) sind ohne DOM testbar; Kartenmeldungen zeichnet die Zeilen.
import { esc } from "./popup.js";

// Text, solange eine Treffermenge lädt (B32): sofort in #inhalt, statt den alten Inhalt (Starttext) stehen zu lassen.
export function ladeText(auswahl) {
  if (!auswahl) return "Wird geladen …";
  if (auswahl.art === "vergleich") return (auswahl.schluessel || []).length > 1 ? "Vergleich wird zusammengestellt …" : "Häuser der Gruppe werden geladen …";
  if (auswahl.art === "person") return `Suche nach „${auswahl.q}“ läuft …`;
  if (auswahl.art === "strasse" || auswahl.art === "haeuser") return "Häuser werden geladen …";
  if (auswahl.art === "beruf") return "Häuser mit diesem Beruf werden geladen …";
  return "Treffer werden geladen …";
}

// Quelle eines MapLibre-Fehlerereignisses → Schlüssel des Hinweises. Eigene Quellen mit eigenem Text: Adresspunkte, Themenpunkte,
// Stadtplan 1935. Alles andere mit Quellen-ID gehört zur Grundkarte (OpenFreeMap); ohne Quellen-ID nur, wenn die URL auf
// OpenFreeMap zeigt (Schriften, Symbole) — andere Fehler (z. B. Programmfehler) bekommen keinen Hinweis, nur die Konsole.
const EIGENE = { adressen: "adressen", thema: "thema", "stadtplan-1935": "stadtplan" };
const STILLE = new Set(["treffer", "zechen", "stadtteile"]);   // eigene Quellen ohne eigenen Hinweis (Daten liegen auch anderswo)
export function fehlerQuelle(e) {
  if (!e) return null;
  if (e.sourceId) return EIGENE[e.sourceId] || (STILLE.has(e.sourceId) ? null : "grundkarte");
  const text = `${(e.error && (e.error.url || e.error.message)) || ""}`;
  return /openfreemap/i.test(text) ? "grundkarte" : null;
}

// Hinweistexte je Quelle; kontext.thema = Titel des aktiven Themas, kontext.ersatz = Grundkarte durch leeren Stil ersetzt.
export function fehlerText(quelle, kontext = {}) {
  if (quelle === "grundkarte") return kontext.ersatz
    ? "Die Hintergrundkarte (OpenFreeMap) ist gerade nicht erreichbar. Die Adresspunkte stehen deshalb auf leerem Grund; Suche, Listen und Hausansicht funktionieren."
    : "Die Hintergrundkarte (OpenFreeMap) lädt gerade nicht vollständig. Die Adresspunkte sind davon nicht betroffen.";
  if (quelle === "adressen") return "Die Adresspunkte der Karte konnten nicht geladen werden. Suche, Listen und Hausansicht funktionieren weiter; bitte die Seite später neu laden.";
  if (quelle === "thema") return `Die Punkte des Themas${kontext.thema ? ` „${kontext.thema}“` : ""} konnten nicht geladen werden. Die Karte zeigt stattdessen eine Auswahl der Adressen in den Themenfarben.`;
  if (quelle === "stadtplan") return "Der Stadtplan 1935 lädt nicht (Server der Stadt Essen). Die heutige Karte bleibt sichtbar.";
  return "";
}

// Zeilen über der Karte: je Schlüssel höchstens eine. art "laden" verschwindet von selbst (entferne), art "fehler" bleibt, bis
// sie weggeklickt wird; ein weggeklickter Fehler erscheint auf dieser Seite nicht noch einmal („je Quelle einmal“, B26).
export class Kartenmeldungen {
  constructor(el) {
    this.el = el; this.weg = new Set(); this.aktionen = new Map();
    el.addEventListener("click", (ev) => {
      const zu = ev.target.closest("[data-meldung-zu]");
      if (zu) { this.weg.add(zu.dataset.meldungZu); this.entferne(zu.dataset.meldungZu); return; }
      const a = ev.target.closest("[data-meldung-aktion]");
      if (a && this.aktionen.has(a.dataset.meldungAktion)) this.aktionen.get(a.dataset.meldungAktion)();
    });
  }
  hat(schluessel) { return !!this.el.querySelector(`[data-meldung="${CSS.escape(schluessel)}"]`); }
  // aktion: { text, fn } — ein Knopf in der Zeile (z. B. „erneut versuchen“).
  zeige(schluessel, text, { art = "fehler", aktion = null } = {}) {
    if (art === "fehler" && this.weg.has(schluessel)) return;
    let z = this.el.querySelector(`[data-meldung="${CSS.escape(schluessel)}"]`);
    if (!z) { z = document.createElement("div"); z.dataset.meldung = schluessel; this.el.appendChild(z); }
    z.className = `meldung ${art}`;
    if (aktion) this.aktionen.set(schluessel, aktion.fn); else this.aktionen.delete(schluessel);
    z.innerHTML = `<span class="text">${esc(text)}</span>` +
      (aktion ? `<button type="button" class="aktion" data-meldung-aktion="${esc(schluessel)}">${esc(aktion.text)}</button>` : "") +
      (art === "fehler" ? `<button type="button" class="zu" data-meldung-zu="${esc(schluessel)}" aria-label="Hinweis schließen">✕</button>` : "");
    this.el.hidden = false;
  }
  entferne(schluessel) {
    this.el.querySelector(`[data-meldung="${CSS.escape(schluessel)}"]`)?.remove();
    this.aktionen.delete(schluessel);
    this.el.hidden = !this.el.children.length;
  }
}
