// Suchvorschläge als ARIA-Combobox (B59), auf Karte und Startseite gleich: Der Fokus bleibt im Suchfeld, Pfeil runter/hoch
// markiert einen Vorschlag (aria-activedescendant), Enter wählt ihn, Escape schließt die Liste (auf der Karte erledigt das
// app.js zusammen mit Popup und Ebenenfeld, B38). Die Liste ist role="listbox", jede Gruppe role="group" mit Namen,
// jeder Vorschlag role="option". Maus und Touch funktionieren wie bisher über die Klickhandler der Seiten.
import { esc, teilUntertitel } from "./popup.js";

export const VORSCHLAG_GRUPPEN = [["orte", "Stadtteile und Zechen"], ["personen", "Personen"], ["strassen", "Straßen"], ["firmen", "Firmen"], ["berufe", "Berufe"], ["eigentuemer", "Eigentümer"], ["rubriken", "Rubriken"]];

// Nächste markierte Option nach einer Pfeiltaste; -1 = keine. Am Ende geht es oben weiter und umgekehrt.
export function naechsterIndex(i, n, taste) {
  if (!n) return -1;
  if (taste === "ArrowDown") return i < 0 || i >= n - 1 ? 0 : i + 1;
  if (taste === "ArrowUp") return i <= 0 ? n - 1 : i - 1;
  return i;
}

// Vorschlagsliste als HTML. g: Ergebnis von suche.vorschlaege(). opt.ziel(v) → href (Startseite: echte Links, die man auch
// mit Strg+Klick öffnen kann) oder null (Karte: data-index, app.js wählt). opt.alleZiel(k) → href für „alle n anzeigen“ oder null
// (data-alle). opt.plus(k, v) → Vorschlag fügt zum Vergleich hinzu (Karte, Spec 2026-09-29 §6).
// Rückgabe { html, liste } — liste[i] ist der Vorschlag zur Option mit data-index i.
export function vorschlaegeHtml(g, opt = {}) {
  const liste = []; let html = "";
  if (!g || !g.gesamt) return { html, liste };
  const knoten = (href, klasse, id, attr, inhalt) => href
    ? `<a class="${klasse}" role="option" id="${id}" aria-selected="false" tabindex="-1" href="${esc(href)}"${attr}>${inhalt}</a>`
    : `<div class="${klasse}" role="option" id="${id}" aria-selected="false"${attr}>${inhalt}</div>`;
  for (const [k, titel] of VORSCHLAG_GRUPPEN) {
    if (!g[k] || !g[k].length) continue;
    // Gruppenname über aria-label; die sichtbare Zwischenzeile ist für Screenreader ausgeblendet, sonst stünde sie doppelt da.
    html += `<div role="group" aria-label="${titel}"><div class="gruppe" aria-hidden="true">${titel}</div>`;
    for (const v of g[k]) {
      const plus = opt.plus && opt.plus(k, v) ? `<span class="plus" title="zum Vergleich hinzufügen" aria-hidden="true">+</span><span class="sr-only"> (zum Vergleich hinzufügen)</span>` : "";
      const href = opt.ziel ? opt.ziel(v) : null;
      html += knoten(href, "eintrag", `vs-${liste.length}`, href ? "" : ` data-index="${liste.length}"`, `${esc(v.text)}${plus}<small>${esc(teilUntertitel(v))}</small>`);
      liste.push(v);
    }
    const gesamt = g[`gesamt_${k}`] ?? g[k].length;
    if (gesamt > g[k].length) {
      const href = opt.alleZiel ? opt.alleZiel(k) : null;
      html += knoten(href, "eintrag alle", `vs-alle-${k}`, href ? "" : ` data-alle="${k}"`, `alle ${gesamt} anzeigen`);
    }
    html += `</div>`;
  }
  return { html, liste };
}

// Ansagetext, wenn die Vorschläge erscheinen (B61): Zahl und Bedienung.
export function vorschlagAnsage(n) {
  if (!n) return "";
  return `${n} ${n === 1 ? "Vorschlag" : "Vorschläge"}, Auswahl mit Pfeiltasten und Eingabetaste.`;
}

// Verhalten am Suchfeld. eingabe: <input>, liste: Container der Optionen.
// opt.schliesse(): Liste schließen (Seite blendet aus und ruft aktualisiere()).
// opt.escape: Escape hier behandeln (Startseite); auf der Karte entscheidet app.js der Reihe nach.
// opt.auswahl: Selektor der Optionen, die die Pfeiltasten ansteuern (neue Karte: ohne die „+“ neben den Vorschlägen).
// opt.dazu(el): Umschalt+Enter auf der markierten Option; true = erledigt (neue Karte: Vorschlag dazustellen).
// opt.bleibtOffen(el): Fokuswechsel auf el lässt die Liste offen (Karte: Knopf „Suche leeren“, Griff des Blatts).
export class Combobox {
  constructor(eingabe, liste, { schliesse, escape = false, auswahl = '[role="option"]', dazu = null, bleibtOffen = () => false } = {}) {
    this.auswahl = auswahl; this.dazu = dazu;
    this.eingabe = eingabe; this.liste = liste; this.i = -1; this.schliesse = schliesse || (() => {});
    eingabe.setAttribute("role", "combobox");
    eingabe.setAttribute("aria-autocomplete", "list");
    eingabe.setAttribute("aria-controls", liste.id);
    eingabe.setAttribute("aria-expanded", "false");
    liste.setAttribute("role", "listbox");
    liste.setAttribute("aria-label", "Vorschläge");
    liste.tabIndex = -1;   // sonst macht der Browser die scrollende Liste selbst zum Tab-Halt (axe: scrollable-region-focusable)
    eingabe.addEventListener("keydown", (ev) => this._taste(ev, escape));
    // Tab aus dem Feld heraus schließt die Liste (sie enthält keine Tab-Halte). Fokus auf eine Option (Mausklick) oder einen
    // ausgenommenen Knopf lässt sie offen; ohne neues Ziel (Fenster verlassen, Klick ins Leere) entscheidet der Klickhandler.
    eingabe.addEventListener("focusout", (ev) => {
      const z = ev.relatedTarget;
      if (z && z !== eingabe && !liste.contains(z) && !bleibtOffen(z) && !liste.hidden) this.schliesse();
    });
  }
  optionen() { return this.liste.hidden ? [] : [...this.liste.querySelectorAll(this.auswahl)]; }
  // Nach jedem Neuzeichnen oder Ausblenden der Liste: Markierung weg, aria-expanded nachziehen.
  aktualisiere() {
    this.i = -1;
    this.eingabe.removeAttribute("aria-activedescendant");
    this.eingabe.setAttribute("aria-expanded", String(this.optionen().length > 0));
  }
  markiere(i) {
    const o = this.optionen();
    o.forEach((el, j) => { el.setAttribute("aria-selected", String(j === i)); el.classList.toggle("aktiv", j === i); });
    this.i = i;
    if (i >= 0 && o[i]) {
      this.eingabe.setAttribute("aria-activedescendant", o[i].id);
      o[i].scrollIntoView({ block: "nearest" });
    } else this.eingabe.removeAttribute("aria-activedescendant");
  }
  aktiveOption() { const o = this.optionen(); return this.i >= 0 ? o[this.i] || null : null; }
  _taste(ev, escape) {
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.isComposing) return;
    const o = this.optionen();
    if ((ev.key === "ArrowDown" || ev.key === "ArrowUp") && o.length) {
      ev.preventDefault();
      this.markiere(naechsterIndex(this.i, o.length, ev.key));
    } else if (ev.key === "Enter" && this.aktiveOption()) {
      ev.preventDefault();   // app.js/start.js prüfen defaultPrevented: keine freie Suche über die Wahl hinweg
      if (!(ev.shiftKey && this.dazu && this.dazu(this.aktiveOption()))) this.aktiveOption().click();
    } else if (ev.key === "Escape" && escape && o.length) {
      ev.preventDefault();
      this.schliesse();
    }
  }
}
