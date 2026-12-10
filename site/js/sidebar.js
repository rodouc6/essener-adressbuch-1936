import { EBENEN, WERKSTATT_FREIGEGEBEN } from "./konfig.js";
import { esc, hausHtml, trefferzeileHtml, heutigeAdresse, anzahl, faksimileUrl } from "./popup.js";
import { zitatText } from "./zitat.js";
import { ansichtTitel } from "./ansicht_farben.js";
import { nennerText } from "./formen/skalen.js";
import { vergleichsleisteHtml, gruppenZuordnung } from "./vergleich.js";
import { gefiltert, filterText } from "./trefferfilter.js";
import { STANDARD, schreibeZustand } from "./zustand.js";
import { baumHtml, kopfHtml, PILLS_KURZ } from "./themenbaum.js";
import { fokusMerken, fokusSetzen, fokusVerloren, fokusErsatz, fokusSelektor, cssWert } from "./fokus.js";
import { LUECKE_KURZ, lueckeHinweisHtml } from "./luecke.js";
import { naechsteStufe, stufeFuerTaste, stufeNachZug, stufenHoehen, griffBeschriftung } from "./blatt.js";
import { trefferSatz, wahlSatz } from "./meldungen.js";
import { Combobox, vorschlaegeHtml } from "./combobox.js";
const BUCHTEIL_TITEL = {
  I: "Teil I des Adressbuchs (Einwohner) auf der Karte ein- oder ausblenden; ein Teil bleibt immer an",
  II: "Teil II des Adressbuchs (Häuser und Eigentümer) auf der Karte ein- oder ausblenden; ein Teil bleibt immer an",
  III: "Teil III des Adressbuchs (Gewerbe) auf der Karte ein- oder ausblenden; ein Teil bleibt immer an",
};

// Zahlen des Trefferkopfs als [fett, Rest]: Straße (B12) „116 Häuser“ · „515 Einträge“, sonst „3139 Treffer“ · „2870 Häuser“.
export function kopfZahlen(ergebnis, n) {
  const haeuser = anzahl(ergebnis.adressIds.length, "Haus", "Häuser");
  if (ergebnis.strasse) return [haeuser, ergebnis.strasse.zeilen != null ? anzahl(ergebnis.strasse.zeilen, "Eintrag", "Einträge") : ""];
  return [`${n} Treffer`, haeuser];
}

// Tooltips der CSV-Knöpfe (B47): Trenner, Kodierung und der Schutz der Adress-IDs.
export const CSV_TITEL = {
  komma: "CSV-Datei, Trenner Komma, Kodierung UTF-8 – für R, Python oder LibreOffice (im Importdialog Komma wählen). Adress-IDs beginnen mit „a:“, damit Tabellenprogramme sie nicht in Zahlen umwandeln.",
  semikolon: "CSV-Datei, Trenner Semikolon, Kodierung UTF-8 – gedacht für Excel mit deutscher Ländereinstellung (dort Standardtrenner). Adress-IDs beginnen mit „a:“, damit Tabellenprogramme sie nicht in Zahlen umwandeln.",
};

// Geöffneter Eintrag als Fokusziel (Nachtrag B60): per Skript fokussierbar (tabindex -1, nicht in der Tab-Reihenfolge), als Gruppe
// mit dem Namen des Eintrags (aria-labelledby auf die Namenszeile), damit ein Screenreader beim Fokus sagt, welcher Eintrag es ist.
export function eintragFokussierbar(el) {
  const name = el.querySelector(".ename");
  if (!name) return null;
  if (!name.id) name.id = `${el.id}-name`;
  el.setAttribute("tabindex", "-1"); el.setAttribute("role", "group"); el.setAttribute("aria-labelledby", name.id);
  return el;
}

export class Sidebar {
  constructor(el, lader, aktionen) {
    this.el = el; this.lader = lader; this.a = aktionen;
    this.inhalt = el.querySelector("#inhalt");
    this.pills = el.querySelector("#pills");
    this.vorschlaegeEl = el.querySelector("#vorschlaege");
    this.themenkopf = el.querySelector("#themenkopf");
    // Fehlt das Element (altes karte.html aus dem Browser-Cache, Befund 2026-09-29), wird es angelegt statt abzustürzen.
    this.themenliste = el.querySelector("#themenliste") || this.pills.insertAdjacentElement("afterend", Object.assign(document.createElement("div"), { className: "themenliste", id: "themenliste", hidden: true }));
    this.themenliste.addEventListener("click", (ev) => { const th = ev.target.closest("[data-thema]"); if (th) this.a.onZustand({ thema: th.dataset.thema === this._themaAktiv ? "" : th.dataset.thema }); });
    this.ansichtkopf = el.querySelector("#ansichtkopf");
    this.suche = el.querySelector("#suche");
    // Vorschläge als Combobox (B59): Pfeiltasten, Enter, aria-activedescendant. Tab aus dem Feld schließt die Liste wie Escape
    // (app.js verwirft dabei auch einen noch laufenden Abruf); der Knopf „Suche leeren“ und der Griff des Blatts (B50) nicht.
    this.combobox = new Combobox(this.suche, this.vorschlaegeEl, {
      schliesse: () => (this.a.onVorschlaegeZu ? this.a.onVorschlaegeZu() : this.setzeVorschlaege(null)),
      bleibtOffen: (z) => !!z.closest(".griff"),
    });
    // Sprunglink „Zur Trefferliste“ hinter dem Suchfeld (B59): erspart die Tab-Schritte über Buchteile, Themen, Filter und CSV.
    this.sprung = el.querySelector("#zur-liste");
    if (this.sprung) this.sprung.addEventListener("click", (ev) => {
      ev.preventDefault();
      const z = this.inhalt.querySelector("#liste .treffer");
      if (z) z.focus();
    });
    this.stadtteile = []; this.berufe = [];
    this.baumZustand = { offen: null, alle: null };   // Klappzustand des Themenbaums — nicht in der URL (Spec Themenbaum §2)
    this._griffBedienen(el.querySelector("#griff"));
    this.themenkopf.addEventListener("click", (ev) => this._themenKlick(ev));
    this.themenkopf.addEventListener("change", (ev) => {
      const vs = ev.target.closest("[data-vorschlaege]");   // B35
      if (vs) return this.a.onZustand({ vorschlaege: vs.checked ? "aus" : "" });
      const cb = ev.target.closest("[data-klasse]"); if (!cb || !this._thema) return;
      const alle = this._thema.schalter.klassen;
      const an = alle.filter((k) => this.themenkopf.querySelector(`[data-klasse="${CSS.escape(k)}"]`).checked);
      this.a.onKlassen(an.length === alle.length ? "" : an.length ? an.join(",") : "keine");
    });
    this.inhalt.addEventListener("click", (ev) => this._klick(ev));
    this.vorschlaegeEl.addEventListener("click", (ev) => {
      const e = ev.target.closest("[data-index]");
      if (e) return this.a.onVorschlag(this._vorschlagListe[+e.dataset.index]);
      const alle = ev.target.closest("[data-alle]");
      if (alle) this.a.onAlleVorschlaege(alle.dataset.alle);
    });
  }

  // vomNutzer: Griff getippt, gezogen oder per Taste bedient — app.js setzt die Stufe dann nicht mehr von sich aus (B58).
  setzeStufe(s, vomNutzer = false) {
    this.el.dataset.stufe = s;
    const g = this.el.querySelector("#griff");
    if (g) { g.setAttribute("aria-expanded", String(s !== "griff")); g.setAttribute("aria-label", griffBeschriftung(s)); }
    if (vomNutzer && this.a.onStufeVomNutzer) this.a.onStufeVomNutzer(s);
  }
  naechsteStufe() { this.setzeStufe(naechsteStufe(this.el.dataset.stufe), true); }

  // Griff (B49): ein echter Knopf über die ganze Breite (44 px hoch). Tippen, Enter und Leertaste schalten weiter,
  // ↑/↓/Pos1/Ende wählen gezielt, Ziehen (Pointer Events) lässt das Blatt dem Finger folgen und rastet beim Loslassen
  // ein. touch-action: none am Griff (stil.css) hält Seitenscrollen und Kartengesten heraus; der Zeiger wird
  // eingefangen, damit die Karte unter dem Finger nichts abbekommt.
  _griffBedienen(g) {
    if (!g) return;
    this.setzeStufe(this.el.dataset.stufe);
    let zug = null, nachZug = false;
    g.addEventListener("click", () => { if (nachZug) { nachZug = false; return; } this.naechsteStufe(); });
    g.addEventListener("keydown", (ev) => {
      const s = stufeFuerTaste(this.el.dataset.stufe, ev.key);
      if (s) { ev.preventDefault(); this.setzeStufe(s, true); }
    });
    g.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      zug = { id: ev.pointerId, y: ev.clientY, start: this.el.dataset.stufe, hoehe: this.el.getBoundingClientRect().height, bewegt: false };
      nachZug = false;
      try { g.setPointerCapture(ev.pointerId); } catch { /* ältere Browser: ohne Einfangen */ }
    });
    g.addEventListener("pointermove", (ev) => {
      if (!zug || ev.pointerId !== zug.id) return;
      const dy = ev.clientY - zug.y;
      if (!zug.bewegt && Math.abs(dy) < 6) return;
      zug.bewegt = true;
      const max = stufenHoehen(innerHeight).voll;
      this.el.style.transition = "none";
      this.el.style.height = `${Math.round(Math.min(Math.max(zug.hoehe - dy, 60), max))}px`;
    });
    const ende = (ev) => {
      if (!zug || ev.pointerId !== zug.id) return;
      const z = zug; zug = null;
      if (!z.bewegt) return;   // kein Zug: das folgende click schaltet weiter
      this.el.style.transition = ""; this.el.style.height = "";
      // Abbruch durch den Browser zählt nicht als Wunsch: zurück auf die Ausgangsstufe.
      this.setzeStufe(ev.type === "pointercancel" ? z.start : stufeNachZug(z.start, ev.clientY - z.y, stufenHoehen(innerHeight)), true);
      nachZug = ev.type === "pointerup";   // Maus: nach dem Loslassen folgt noch ein click, der sonst weiterschalten würde
      if (nachZug) setTimeout(() => { nachZug = false; }, 400);
    };
    g.addEventListener("pointerup", ende);
    g.addEventListener("pointercancel", ende);
  }
  // Link einer Trefferzeile (B59): derselbe Kartenzustand mit dieser Hausansicht — teilbar und mit Strg+Klick in neuem Tab.
  _zeilenLink(z, adressId, eintragId) { return `karte.html?${schreibeZustand({ ...z, id: eintragId ? `${adressId}.${eintragId}` : adressId })}`; }
  _zeigeSprung(an) { if (this.sprung) this.sprung.hidden = !an; }

  // ---- Fokus über das Neuzeichnen retten (B60) ----
  // Gemerktes Element wieder fokussieren, sonst ein Ersatz (fokus.js), zuletzt das Suchfeld — nie <body>.
  _fokusZurueck(container, merk) {
    return fokusSetzen(container, [merk.sel, ...fokusErsatz(merk.sel, { pillsKurz: PILLS_KURZ }), merk.tastatur ? this.suche : null]);
  }
  // #inhalt neu zeichnen. Ein Ladehinweis (laden) verschluckt den Fokus; das gemerkte Ziel wird dann beim nächsten Zeichnen
  // gesetzt, solange der Fokus inzwischen nicht woanders hingegangen ist.
  _inhaltZeichnen(html, { laden = false } = {}) {
    const merk = fokusMerken(this.inhalt) || (fokusVerloren() ? this._fokusOffen : null);
    this.inhalt.innerHTML = html;
    if (laden) { this._fokusOffen = merk; return; }
    this._fokusOffen = null;
    if (merk && !this._zeileZurueck) this._fokusZurueck(this.inhalt, merk);
  }
  _pillsZeichnen(z) {
    const merk = fokusMerken(this.pills);
    this.pills.innerHTML = this._pillsHtml(z);
    if (merk) this._fokusZurueck(this.pills, merk);
  }
  // Nach „‹ zurück“: die Zeile fokussieren, aus der das Haus geöffnet wurde — auch wenn sie erst hinter „weitere 50“ steht.
  // ziel = { adresse, eintrag, tastatur }.
  _zeileFokussieren(ziel) {
    const sel = fokusSelektor({ "data-adresse": ziel.adresse, ...(ziel.eintrag ? { "data-eintrag": ziel.eintrag } : {}) });
    let el = this.inhalt.querySelector(sel);
    const i = (this._alleZeilen || []).findIndex((r) => r.adressId === ziel.adresse && (r.eintragId || "") === (ziel.eintrag || ""));
    if (!el && i >= 0) { while (this._gezeigt <= i) this._mehrZeilen(); el = this.inhalt.querySelector(sel); }
    return fokusSetzen(this.inhalt, [el, ziel.tastatur ? this.suche : null]);
  }

  setzeFilteroptionen(stadtteile, berufe) { this.stadtteile = stadtteile || []; this.berufe = berufe || []; }

  // plus: mindestens ein Eigentümer ist gewählt — Eigentümer-Vorschläge fügen dann hinzu statt zu ersetzen (Spec 2026-09-29 §6).
  // Gibt die Zahl der Vorschläge zurück (für die Ansage, B61).
  setzeVorschlaege(g, plus = false) {
    if (!g || g.gesamt === 0) { this.vorschlaegeEl.hidden = true; this._vorschlagListe = []; this.combobox.aktualisiere(); return 0; }
    const { html, liste } = vorschlaegeHtml(g, { plus: (k, v) => plus && (k === "eigentuemer" || k === "rubriken" || v.art === "ohdab") });
    this._vorschlagListe = liste; this.vorschlaegeEl.innerHTML = html; this.vorschlaegeEl.hidden = false;
    this.combobox.aktualisiere();
    return liste.length;
  }

  // Buchteil-Schalter mit Überschrift wie die Themenzeile und Erklärung je Knopf (B79); Bezeichnungen wie auf der Über-Seite.
  _pillsHtml(z) {
    return `<span class="gruppe" id="buchteile-titel">Buchteile</span>` + ["I", "II", "III"].map((t) =>
      `<button class="pill ${t}" data-ebene="${t}" aria-pressed="${z.ebene.includes(t)}" title="${BUCHTEIL_TITEL[t]}">${EBENEN[t]}</button>`).join("");
  }

  _filterHtml(z) {
    const st = ['<option value="">alle Stadtteile</option>', ...this.stadtteile.map((s) =>
      `<option value="${esc(s.name)}"${z.stadtteil === s.name ? " selected" : ""}>${esc(s.name)} (${Number(s.zeilen).toLocaleString("de-DE")} Einträge)</option>`)].join("");
    const pr = [["haus", "hausgenau"], ["strasse", "nur Straße"], ["stadtplan", "Stadtplan 1935"]].map(([k, t]) =>
      `<label><input type="checkbox" data-praez="${k}"${z.praez.includes(k) ? " checked" : ""}> ${t}</label>`).join("");
    return `<details class="filter" ${z.stadtteil || z.beruf || z.praez.length < 3 ? "open" : ""}><summary>Filter</summary>
      <label>Stadtteil <select data-filter="stadtteil">${st}</select></label>
      <div class="praez-filter">Präzision ${pr}</div>
      <label>Beruf / Zweig <input type="text" data-filter="beruf" list="berufsliste" value="${esc(z.beruf)}" placeholder="z. B. Bergm."></label>
      <datalist id="berufsliste">${this.berufe.slice(0, 2000).map((b) => `<option value="${esc(b[1])}">${esc(b[2])}</option>`).join("")}</datalist>
      </details>`;
  }

  // Gewählter Stadtteil (B68): Name, Zahl und was man jetzt tun kann, statt einer stummen Karte; „Filter aufheben“ daneben.
  _stadtteilHtml(z) {
    if (!z.stadtteil) return "";
    const s = this.stadtteile.find((x) => x.name === z.stadtteil);
    const zahl = s ? ` · ${Number(s.zeilen).toLocaleString("de-DE")} ${Number(s.zeilen) === 1 ? "Eintrag" : "Einträge"}` : "";
    return `<div class="stadtteilzeile"><b>Stadtteil ${esc(z.stadtteil)}</b>${zahl}` +
      `<p>Die Karte zeigt nur Adressen in diesem Stadtteil. Ein Klick auf einen Punkt öffnet das Haus; oben lässt sich nach Namen, Straßen oder Berufen suchen. Trefferliste, Vergleich und CSV beschränken sich dann ebenfalls auf den Stadtteil; die Zahlen im Themenbaum bleiben stadtweit.</p>` +
      `<button type="button" data-stadtteil-aus="1">Filter aufheben</button></div>`;
  }

  // Ladehinweis an Stelle des Inhalts (B32, B63): sofort sichtbar, bis der neue Inhalt steht — statt den alten Inhalt (etwa den
  // Starttext) während des Ladens stehen zu lassen. Vorgelesen über die eine Statusregion (B61), nicht als eigene Live-Region.
  zeigeLaden(text) {
    this._zeigeSprung(false);
    this._inhaltZeichnen(`<div class="hinweis laden">${esc(text)}</div>`, { laden: true });
    this._ansage(text);
  }
  _ansage(text, opt) { if (this.a.onAnsage) this.a.onAnsage(text, opt); }

  // Fortschritt des CSV-Exports unter der Kopfzeile der Liste (Nachtrag B45); text null nimmt ihn weg. Die CSV-Knöpfe sind solange
  // aria-disabled (nicht disabled: ein fokussierter Knopf behielte sonst den Fokus nicht). Nach einem Neuzeichnen legt der nächste
  // Schritt die Zeile wieder an.
  zeigeExportFortschritt(text) {
    this.inhalt.querySelectorAll("[data-export]").forEach((b) => { if (text) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled"); });
    let el = this.inhalt.querySelector(".export-fortschritt");
    if (!text) { if (el) el.remove(); return; }
    const kopf = this.inhalt.querySelector(".kopf");
    if (!el && kopf) { el = Object.assign(document.createElement("div"), { className: "export-fortschritt laden" }); kopf.after(el); }
    if (el) el.textContent = text;
  }

  // Filterstand für den Themenbaum (B30): dessen Zahlen sind stadtweit, bei aktivem Filter sagt er das.
  _setzeFilterStand(z) {
    const text = filterText(z);
    if (text === (this._filterStand || "")) return;
    this._filterStand = text;
    if (this._thema) this._baumZeichnen();
  }

  zeigeSuche(z) {
    this._setzeFilterStand(z);
    this._zeigeSprung(false);
    this._zeileZurueck = null;
    this._pillsZeichnen(z);
    this._inhaltZeichnen(this._stadtteilHtml(z) + this._filterHtml(z) +
      `<div class="hinweis">Tippe einen Namen, eine Straße, eine Firma, einen Beruf oder eine Gewerberubrik. ${esc(LUECKE_KURZ)}</div>`);
    this._filterEreignisse(z);
  }

  // ergebnis: aus suche.treffer(); eig: Map adressId → Punkteigenschaften (soweit geladen)
  // ergebnis wird hier auf Stadtteil und Präzision gefiltert (B30) — wie die Trefferebene der Karte; app.js exportiert
  // dieselbe gefilterte Menge.
  zeigeTreffer(z, roh, eig, titel) {
    this._setzeFilterStand(z);
    const ergebnis = gefiltert(roh, eig, z);
    this._pillsZeichnen(z);
    const n = ergebnis.personen ? ergebnis.personen.length : [...ergebnis.zaehler.values()].reduce((a, b) => a + b, 0);
    let html = this._filterHtml(z);
    if (ergebnis.filter) html += this._filterzeileHtml(ergebnis.filter, roh);
    // Eigentümer-Vergleich (Spec 2026-09-29 §6): Leiste je Gruppe vor der Kopfzeile, Farbpunkt je Zeile, Gruppenreihenfolge.
    const zuordnung = ergebnis.gruppen ? gruppenZuordnung(ergebnis.gruppen) : null;
    if (ergebnis.gruppen) html += vergleichsleisteHtml(ergebnis.gruppen, eig, z);
    const [vorn, hinten] = kopfZahlen(ergebnis, n);
    // CSV nur, wenn es etwas zu laden gibt (B07): bei 0 Treffern enthielte die Datei nur die Kopfzeile.
    // Zwei Fassungen (B47): Komma für Programme, Semikolon für Tabellenprogramme mit deutscher Einstellung; beide UTF-8.
    html += `<div class="kopf"><b>${vorn}</b>${hinten ? ` · ${hinten}` : ""}` +
      (ergebnis.adressIds.length ? `<span class="export">` +
        `<button data-export="komma" title="${esc(CSV_TITEL.komma)}">CSV</button>` +
        `<button data-export="semikolon" title="${esc(CSV_TITEL.semikolon)}">CSV für Excel</button></span>` : "") + `</div>`;
    // Personensuche (B02, B09): sagen, wenn abgekürzte Vornamen oder die Reihenfolge „Vorname Nachname“ mitgezählt sind.
    const sn = ergebnis.suchnotiz;
    if (sn && ergebnis.personen && ergebnis.personen.length && (sn.abkuerzungen.length || sn.vertauscht)) {
      const saetze = [];
      if (sn.abkuerzungen.length) saetze.push(`Mitgefunden sind abgekürzte Vornamen: ${sn.abkuerzungen.slice(0, 4).map((a) => `„${esc(a)}“`).join(", ")}${sn.abkuerzungen.length > 4 ? " …" : ""}.`);
      if (sn.vertauscht) saetze.push("Die Eingabe wurde auch als „Vorname Nachname“ gelesen.");
      html += `<div class="hinweis suchnotiz">${saetze.join(" ")}</div>`;
    }
    // Lücke H–J (B01, B73): auch neben Treffern aus Teil II/III, mit Link auf die Seiten im Faksimile.
    if (ergebnis.hinweisHJ) html += lueckeHinweisHtml(this.faksimile, n === 0);
    if (ergebnis.personen && !ergebnis.personen.length) html += this._leerHtml(titel, ergebnis);
    // Hausnummernsuche (B03): Hinweis über der Straßenliste, ggf. mit den nächsten Nummern als wählbaren Zeilen.
    if (ergebnis.vorab) html += `<div class="hinweis warn vorab">${esc(ergebnis.vorab.text)}</div>` + (ergebnis.vorab.ids || []).map((id) => {
      const e = eig.get(id) || {};
      return trefferzeileHtml({ adressId: id, titel: e.historisch ? heutigeAdresse(e) : id, untertitel: [ergebnis.zaehler.has(id) && ergebnis.strasse && ergebnis.strasse.jeHaus ? anzahl(ergebnis.zaehler.get(id), "Eintrag", "Einträge") : "", e.historisch || ""].filter(Boolean).join(" · "), stufe: e.stufe || "unbekannt", href: this._zeilenLink(z, id) });
    }).join("");
    const ids = zuordnung ? [...ergebnis.adressIds].sort((a, b) => zuordnung.get(a).gruppe - zuordnung.get(b).gruppe) : ergebnis.adressIds;
    const zeilen = ergebnis.personen
      ? ergebnis.personen.map((p) => ({ adressId: p.adressId, eintragId: p.eintragId, titel: p.text, untertitel: p.untertitel, teil: p.teil, stufe: (eig.get(p.adressId) || {}).stufe || "unbekannt", href: this._zeilenLink(z, p.adressId, p.eintragId) }))
      : ids.map((id) => { const e = eig.get(id) || {}; const g = zuordnung && zuordnung.get(id);
          // Straße: Einträge je Haus, sobald das Datenpaket sie führt (Nachtrag zu B12), sonst nur die Schreibung im Buch.
          const zahl = !ergebnis.strasse || ergebnis.strasse.jeHaus ? anzahl(ergebnis.zaehler.get(id), "Eintrag", "Einträge") : "";
          return { adressId: id, titel: e.historisch ? heutigeAdresse(e) : id, untertitel: [zahl, e.historisch || ""].filter(Boolean).join(" · "), stufe: e.stufe || "unbekannt", href: this._zeilenLink(z, id),
                   farbe: g ? ergebnis.gruppen[g.gruppe].farbe : undefined, nr: g ? g.gruppe + 1 : undefined, mehrfach: !!(g && g.mehrfach) }; });
    this._alleZeilen = zeilen; this._gezeigt = 0;
    // Liste als <ul> (B59): Screenreader nennen die Zahl der Zeilen und springen zeilenweise.
    html += `<ul class="liste" id="liste" aria-label="Treffer"></ul><button class="mehr" data-mehr="1" hidden>weitere 50</button>`;
    this._inhaltZeichnen(html);
    this._filterEreignisse(z);
    this._mehrZeilen();
    this._zeigeSprung(zeilen.length > 0);
    if (this._zeileZurueck) { const ziel = this._zeileZurueck; this._zeileZurueck = null; this._zeileFokussieren(ziel); }   // B60
    if (!ergebnis.gruppen && !z.stadtteil && ergebnis.adressIds.length >= 500) this._verteilung(ergebnis, eig);
    // Satz für die Statusregion (B61); app.js sagt ihn an — nach einer Suche immer, nach bloßem Neuzeichnen nur, wenn er neu ist.
    return trefferSatz({ n, haeuser: ergebnis.adressIds.length, strasse: ergebnis.strasse, personen: !!ergebnis.personen, q: titel,
      hinweisHJ: !!ergebnis.hinweisHJ, gruppen: ergebnis.gruppen, filter: ergebnis.filter && ergebnis.filter.text });
  }

  // Aktiver Filter über einer Trefferliste (B30): woran sich Zahlen, Liste und CSV halten, die stadtweiten Zahlen daneben und
  // ein Knopf, der Stadtteil und Präzision zurücksetzt. Gestaltet wie die Stadtteilzeile (B68).
  _filterzeileHtml(f, roh) {
    const [vorn, hinten] = kopfZahlen(roh, f.stadtweit.n);
    return `<div class="stadtteilzeile filterzeile"><b>Filter: ${esc(f.text)}</b>` +
      `<button type="button" data-filter-aus="1">Filter aufheben</button>` +
      `<p>Zahlen, Liste, Vergleich und CSV gelten nur für diesen Filter. Stadtweit: ${vorn}${hinten ? ` · ${hinten}` : ""}.</p></div>`;
  }

  // Leere Personensuche (B07, B08): sagen, dass nichts gefunden wurde, und Auswege anbieten — ähnliche Schreibweise, einzelne
  // Wörter, Einträge anderer Art, Tipps. Klick auf data-q sucht neu, auf data-wahl wählt den Eintrag wie einen Vorschlag.
  _leerHtml(q, ergebnis) {
    const h = ergebnis.leer || { varianten: [], woerter: [], andere: [] };
    this._wahlListe = h.andere;
    const knopf = (x) => `<button type="button" class="wahlknopf" data-q="${esc(x.q)}">${esc(x.q)} <small>${anzahl(x.n, "Treffer", "Treffer")}</small></button>`;
    let html = `<div class="leer">`;
    if (!ergebnis.hinweisHJ) html += `<p><b>Keine Personen zu „${esc(q)}“ gefunden.</b></p>`;
    if (h.varianten.length) html += `<p>Ähnliche Schreibweise mit Treffern: ${h.varianten.map(knopf).join(" ")}</p>`;
    if (h.woerter.length) html += `<p>Nur ein Wort als Nachname suchen: ${h.woerter.map(knopf).join(" ")}</p>`;
    if (h.andere.length) html += `<p>Andere Einträge zu „${esc(q)}“:</p><ul class="wahlliste">` + h.andere.map((v, i) =>
      `<li><button type="button" class="treffer" data-wahl="${i}"><b>${esc(v.text)}</b><small>${esc(v.gruppe)} · ${esc(v.untertitel)}</small></button></li>`).join("") + `</ul>`;
    html += `<p class="tipps">Tipps: Nur den Anfang des Nachnamens eingeben (z. B. „Kanneng“). Umlaute dürfen als ä oder ae stehen, ß als ss. ` +
      `Vornamen stehen im Adressbuch oft abgekürzt („Wilh.“) oder nur als Anfangsbuchstabe („W.“) – dann nur den Nachnamen suchen.` +
      (/\d/.test(q || "") ? ` Eine Hausnummer wird hinter einem Straßennamen erkannt („Alfredstraße 48“).` : "") + `</p></div>`;
    return html;
  }

  // Mehrere Straßen passen zur Eingabe (B10): Auswahl statt stiller Entscheidung. wahl = { q, kand: [Vorschläge], nr }.
  zeigeStrassenwahl(z, wahl) {
    this._setzeFilterStand(z);
    this._zeigeSprung(false);
    this._zeileZurueck = null;
    this._pillsZeichnen(z);
    this._wahlListe = wahl.kand;
    const kopf = esc(wahl.text || `„${wahl.q}“ gibt es in mehreren Stadtteilen oder Schreibweisen. Bitte wählen:`);
    this._inhaltZeichnen(this._filterHtml(z) + `<div class="kopf"><b>${anzahl(wahl.kand.length, "Straße", "Straßen")}</b></div>` +
      `<p class="hinweis">${kopf}</p><ul class="wahlliste">` +
      wahl.kand.map((v, i) => `<li><button type="button" class="treffer" data-wahl="${i}"><b>${esc(v.text)}</b><small>${esc(v.untertitel)}</small></button></li>`).join("") + `</ul>`);
    this._filterEreignisse(z);
    this.setzeStufe("halb");
    return wahlSatz(wahl.kand.length);
  }

  _mehrZeilen() {
    const liste = this.inhalt.querySelector("#liste");
    const teil = this._alleZeilen.slice(this._gezeigt, this._gezeigt + 50);
    liste.insertAdjacentHTML("beforeend", teil.map((t) => `<li>${trefferzeileHtml(t)}</li>`).join(""));
    this._gezeigt += teil.length;
    this.inhalt.querySelector("[data-mehr]").hidden = this._gezeigt >= this._alleZeilen.length;
  }

  _verteilung(ergebnis, eig) {
    const je = new Map();
    for (const id of ergebnis.adressIds) { const s = (eig.get(id) || {}).stadtteil || "unbekannt"; je.set(s, (je.get(s) || 0) + ergebnis.zaehler.get(id)); }
    const top = [...je.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([s, n]) => `${esc(s)} ${n}`).join(" · ");
    this.inhalt.querySelector(".kopf").insertAdjacentHTML("afterend", `<div class="verteilung">Einträge nach Stadtteil: ${top}</div>`);
  }

  // ebenen: aktive Kartenebenen — bei genau einer startet die Hausansicht im Reiter dieses Teils; ein
  // hervorgehobener Eintrag zieht seinen Teil vor, damit er sichtbar ist.
  // gruppen: Gruppen des laufenden Vergleichs — deren Treffer werden farbig hervorgehoben, der Reiter springt auf
  // den Teil des ersten Treffers, und die Ansicht scrollt dorthin (Sichtprüfung Christos 2026-09-29).
  // klasse: Themenklasse des Hauses (B39) für die Kennzeile.
  // fokus: vom Nutzer geöffnet (Zeile, Popup, Vorschlag) — der Fokus geht auf die Überschrift des Hauses (B60); nicht beim
  // Laden eines geteilten Links. Stand er auf einer Trefferzeile, merkt sich die Ansicht sie für „‹ zurück“.
  // stapel: Zahl der Adressen auf demselben Kartenpunkt (B16), sonst 0.
  zeigeHaus(eig, eintraege, hervorgehoben, faksimile = null, ebenen = [], gruppen = null, klasse = null, fokus = false, stapel = 0, steine = null) {
    const hv = hervorgehoben ? eintraege.find((e) => e.id === hervorgehoben) : null;
    const reiter = hv ? hv.teil : ebenen.length === 1 ? ebenen[0] : "auto";
    this._haus = { eig, eintraege, faksimile, gruppen, klasse, stapel, steine, gewaehlt: hv ? hv.id : null };   // bleibt beim Reiterwechsel
    this._zeigeSprung(false);
    const zeile = document.activeElement && document.activeElement.closest && this.inhalt.contains(document.activeElement) ? document.activeElement.closest(".treffer[data-adresse]") : null;
    this._zurueckZiel = zeile ? { adresse: zeile.dataset.adresse, eintrag: zeile.dataset.eintrag || "" } : null;
    this._zeileZurueck = null; this._fokusOffen = null;
    const ziel = this._hausZeichnen(reiter, hervorgehoben);
    // Fokus beim Öffnen durch die Nutzerin (B60): auf den geöffneten Eintrag (Trefferzeile einer Person, Personenvorschlag,
    // Name im Popup), sonst auf die Überschrift des Hauses. preventScroll: am Handy springt das Blatt nicht.
    if (fokus) {
      const eintrag = hervorgehoben && ziel && ziel.id === `e-${hervorgehoben}` ? eintragFokussierbar(ziel) : null;
      (eintrag || this.inhalt.querySelector(".haus-kopf h2"))?.focus({ preventScroll: true });
    }
    // Scrollt die Sidebar als Ganzes (Handy quer, B52), beginnt die Hausansicht oben im Bild statt unter Suchfeld und Themen.
    if (!ziel && getComputedStyle(this.el).overflowY === "auto") this.el.scrollTop = this.inhalt.offsetTop;
    // „halb“ statt „voll“ (B40): am Handy bleibt das Haus auf der Karte über dem Blatt sichtbar.
    this.setzeStufe("halb");
  }

  // „Zitat kopieren“ (B46): Text aus zitat.js in die Zwischenablage; der Knopf meldet „Zitat kopiert“. Geht das nicht (alter
  // Browser, keine Berechtigung), steht der Text markiert unter dem Knopf zum Kopieren von Hand.
  async _zitatKopieren(knopf) {
    const { eig, eintraege, faksimile } = this._haus || {};
    const e = (eintraege || []).find((x) => x.id === knopf.dataset.zitat);
    if (!e) return;
    const karte = new URL(`karte.html?id=${encodeURIComponent(`${eig.id}.${e.id}`)}`, location.href).href;
    const text = zitatText({ e, adresse: e.schreibung || eig.historisch || "", faksimile: faksimile ? faksimileUrl(faksimile[e.seite]) : null, karte });
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch { ok = false; }
    const alt = knopf.parentElement.querySelector(".zitat-text");
    if (alt) alt.remove();
    if (ok) {
      knopf.textContent = "Zitat kopiert";
      knopf.setAttribute("role", "status");
      clearTimeout(knopf._zeit); knopf._zeit = setTimeout(() => { knopf.textContent = "Zitat kopieren"; knopf.removeAttribute("role"); }, 2500);
      return;
    }
    const feld = Object.assign(document.createElement("textarea"), { className: "zitat-text", readOnly: true, value: text, rows: 4 });
    feld.setAttribute("aria-label", "Zitat zum Kopieren");
    knopf.parentElement.appendChild(feld);
    feld.focus(); feld.select();
  }

  _hausZeichnen(reiter, hervorgehoben = null) {
    const { eig, eintraege, faksimile, gruppen, klasse, stapel, steine, gewaehlt } = this._haus;
    this.inhalt.innerHTML = `<button class="zurueck" data-zurueck="1">‹ zurück</button>` + hausHtml(eig, eintraege, faksimile, reiter, gruppen, klasse, stapel, steine, gewaehlt);
    // Reiter: neu zeichnen und den Fokus auf dem gewählten Reiter lassen (B60).
    this.inhalt.querySelectorAll("[data-teil]").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.teil, hatte = document.activeElement === b;
      this._hausZeichnen(k); this.inhalt.scrollTop = 0;
      if (hatte) fokusSetzen(this.inhalt, [`[data-teil="${cssWert(k)}"]`]);
    }));
    const ziel = hervorgehoben ? this.inhalt.querySelector(`#e-${CSS.escape(hervorgehoben)}`) : this.inhalt.querySelector(".eintrag.hervor");
    if (ziel) ziel.scrollIntoView({ block: "center" });   // Markierung steht schon im HTML (gewaehlt bzw. Vergleich)
    return ziel;
  }

  // Themenkopf (Spec Themenbaum §2): Kopf, Baum (Kästchen = Schalter, Pfeil = Klappliste, Pills = Vergleich), Grundlage.
  zeigeThema(thema, liste = null, vergleich = [], farben = [], klassen = "", vorschlaege = "") {
    if (!thema || !this._thema || thema.id !== this._thema.id) this.baumZustand = { offen: null, alle: null };   // anderes Thema: nichts offen (Spec §2)
    this._thema = thema; this._liste = liste; this._vergleich = vergleich; this._farben = farben; this._klassen = klassen; this._vorschlaege = vorschlaege;
    const altId = this._themaVorher, imKopf = this.themenkopf.contains(document.activeElement);
    this._themaVorher = thema ? thema.id : "";
    this.markiereThema(thema ? thema.id : "");
    if (!thema) {
      this.themenkopf.hidden = true; this.themenkopf.innerHTML = ""; this.baumZustand = { offen: null, alle: null };
      // „Thema verlassen“ per Tastatur: Fokus auf den Themenknopf in der Themenzeile statt auf <body> (B60).
      if (imKopf && altId) fokusSetzen(this.themenliste, [`[data-thema="${cssWert(altId)}"]`]);
      return;
    }
    this._baumZeichnen();
    this.themenkopf.hidden = false;
  }
  _baumZeichnen() {
    const t = this._thema;
    const baum = t.schalter ? baumHtml(t, this._liste, { klassen: this._klassen, vorschlaege: this._vorschlaege, vergleich: this._vergleich, farben: this._farben, filter: this._filterStand || "", ...this.baumZustand }) : "";
    // Neurendern darf die Scrollposition der offenen Pill-Liste nicht verlieren (Review 2026-09-29) und den Fokus nicht (B60).
    const alt = this.themenkopf.querySelector(".pills-s");
    const scroll = alt ? alt.scrollTop : 0;
    const merk = fokusMerken(this.themenkopf);
    this.themenkopf.innerHTML = kopfHtml(t, !!this.baumZustand.text) + baum;   // Grundlage steht im ausgeklappten Kopf (B34)
    const neu = this.themenkopf.querySelector(".pills-s");
    if (neu && scroll) neu.scrollTop = scroll;
    if (merk) this._fokusZurueck(this.themenkopf, merk);
  }
  // Gewählte Pills in ihrer Gruppenfarbe füllen (Spec Themenbaum §2).
  markiereVergleich(vergleich, farben) { this._vergleich = vergleich; this._farben = farben; if (this._thema) this._baumZeichnen(); }
  setzeKlassen(klassen, vorschlaege = this._vorschlaege) { this._klassen = klassen; this._vorschlaege = vorschlaege; if (this._thema) this._baumZeichnen(); }
  _themenKlick(ev) {
    const t = ev.target;
    if (t.closest("[data-thema-aus]")) return this.a.onZustand({ thema: "" });
    if (t.closest("[data-text-auf]")) { this.baumZustand.text = !this.baumZustand.text; this._baumZeichnen(); return this.themenkopf.querySelector("[data-text-auf]").focus(); }
    if (t.closest("[data-alle-an]")) return this.a.onKlassen("");
    if (t.closest("[data-alle-aus]")) return this.a.onKlassen("keine");
    const nur = t.closest("[data-nur]"); if (nur) return this.a.onKlassen(nur.dataset.nur);   // Farbpunkt = nur diese Klasse
    const auf = t.closest("[data-auf]");
    if (auf) { const k = auf.dataset.auf; this.baumZustand = { offen: this.baumZustand.offen === k ? null : k, alle: null }; return this._baumZeichnen(); }
    const alle = t.closest("[data-alle]"); if (alle) { this.baumZustand.alle = alle.dataset.alle; return this._baumZeichnen(); }
    const s = t.closest("[data-schluessel]"); if (s) return this.a.onVergleich(s.dataset.schluessel, true);
  }

  // Kurzer Hinweis oben im Inhalt (z. B. „Höchstens fünf Eigentümer“), verschwindet nach 2 s (oder nach `dauer` ms).
  zeigeHinweis(text, dauer = 2000) {
    const el = document.createElement("div"); el.className = "hinweis warn fluechtig"; el.textContent = text;
    this.inhalt.prepend(el);
    this._ansage(text);   // B61: sichtbar nur 2 s, vorgelesen über die Statusregion
    setTimeout(() => el.remove(), dauer);
  }

  // Kopf einer aktiven Ansicht (Spec §8). `roh` ist der unveränderte URL-String, damit der Link in
  // die Werkstatt genau dieselbe Ansicht öffnet. Die Werkstatt kommt erst in 5c — bis dahin kein Link (B80).
  zeigeAnsicht(ansicht, roh = "", fehler = false) {
    const el = this.ansichtkopf;
    if (!el) return;
    if (!ansicht) {
      // Kaputter ?ansicht=-Parameter: sagen, dass nichts gefärbt ist, statt eine andere Ansicht zu zeigen.
      if (!fehler) { el.hidden = true; el.innerHTML = ""; return; }
      el.innerHTML = `<div class="thema ansicht"><b>Ansicht nicht lesbar – Karte ungefärbt.</b>` +
        `<button data-ansicht-aus="1">Ansicht verlassen</button></div>`;
      el.hidden = false;
      el.querySelector("[data-ansicht-aus]").addEventListener("click", () => this.a.onZustand({ ansicht: "" }));
      return;
    }
    const gruppen = ansicht.gruppen.map((g) => g.name).join(", ");
    el.innerHTML = `<div class="thema ansicht"><b>${esc(ansichtTitel(ansicht))}</b>` +
      `<p>${ansicht.bezug ? `Bezug: ${esc(ansicht.bezug)}. ` : ""}Gruppen: ${esc(gruppen) || "keine"}.` +
      (ansicht.min_n > 0 ? `<br>Einheiten mit weniger als ${ansicht.min_n} ${esc(nennerText(ansicht))} bleiben grau.` : "") + `</p>` +
      (WERKSTATT_FREIGEGEBEN ? `<a href="werkstatt.html?ansicht=${encodeURIComponent(roh)}">In der Werkstatt öffnen</a>` : "") +
      `<button data-ansicht-aus="1">Ansicht verlassen</button></div>`;
    el.hidden = false;
    el.querySelector("[data-ansicht-aus]").addEventListener("click", () => this.a.onZustand({ ansicht: "" }));
  }

  // Feste Zeile unter den Ebenen-Pills, in jedem Zustand sichtbar (Wunsch Christos 2026-09-29): Klick wechselt das Thema
  // direkt, ein Klick auf das aktive Thema verlässt es.
  zeigeThemenliste(themen, aktiv = "") {
    const el = this.themenliste;
    if (!themen.length) { el.hidden = true; return; }
    el.innerHTML = `<span class="gruppe">Themen</span>` + themen.map((t) => `<button class="themaknopf" data-thema="${esc(t.id)}" aria-pressed="${t.id === aktiv}">${esc(t.titel)}</button>`).join("");
    el.hidden = false; this._themaAktiv = aktiv;
  }
  markiereThema(aktiv) {
    this._themaAktiv = aktiv;
    this.themenliste.querySelectorAll("[data-thema]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.thema === aktiv)));
  }

  _filterEreignisse(z) {
    this.pills.querySelectorAll("[data-ebene]").forEach((b) => b.addEventListener("click", () => {
      const e = b.dataset.ebene; const neu = z.ebene.includes(e) ? z.ebene.filter((x) => x !== e) : [...z.ebene, e];
      if (neu.length) this.a.onZustand({ ebene: ["I", "II", "III"].filter((x) => neu.includes(x)) });
    }));
    const sel = this.inhalt.querySelector('[data-filter="stadtteil"]');
    if (sel) sel.addEventListener("change", () => this.a.onZustand({ stadtteil: sel.value }));
    this.inhalt.querySelectorAll("[data-praez]").forEach((c) => c.addEventListener("change", () => {
      const praez = [...this.inhalt.querySelectorAll("[data-praez]:checked")].map((x) => x.dataset.praez);
      // Mindestens eine Präzisionsstufe muss aktiv bleiben, sonst gäbe es keine Punkte mehr zu
      // zeigen — das Abwählen der letzten wird zurückgenommen, statt den Zustand kaputtzuschreiben.
      if (praez.length) this.a.onZustand({ praez }); else c.checked = true;
    }));
    const beruf = this.inhalt.querySelector('[data-filter="beruf"]');
    if (beruf) beruf.addEventListener("change", () => this.a.onZustand({ beruf: beruf.value.trim(), vergleich: [] }));
  }

  _klick(ev) {
    const t = ev.target;
    const zu = t.closest("[data-zurueck]");
    if (zu) {   // B60: Fokus zurück auf die Zeile, aus der das Haus geöffnet wurde
      this._zeileZurueck = this._zurueckZiel && { ...this._zurueckZiel, tastatur: zu.matches(":focus-visible") };
      return this.a.onZurueck();
    }
    if (t.closest("[data-stadtteil-aus]")) return this.a.onZustand({ stadtteil: "" });
    if (t.closest("[data-filter-aus]")) return this.a.onZustand({ stadtteil: "", praez: [...STANDARD.praez] });
    const mehr = t.closest("[data-mehr]");
    if (mehr) {
      // Per Tastatur (oder fokussiertem Knopf): Fokus auf die erste neue Zeile, sonst verschwände er mit dem Knopf (B60).
      const erste = this._gezeigt, hatte = document.activeElement === mehr;
      this._mehrZeilen();
      if (hatte) fokusSetzen(this.inhalt, [this.inhalt.querySelectorAll("#liste .treffer")[erste], mehr]);
      return;
    }
    const ex = t.closest("[data-export]"); if (ex) return this.a.onExport(ex.dataset.export);
    if (t.closest("[data-stapel]") && this._haus) return this.a.onStapel(this._haus.eig.id);   // „Alle als Liste ›“ (B16)
    const zt = t.closest("[data-zitat]"); if (zt) return this._zitatKopieren(zt);
    // Dieselbe Person in einem anderen Teil (Personen Stufe 1): diesen Eintrag im Haus zeigen, wie aus einer Trefferzeile.
    const pv = t.closest("[data-person]"); if (pv && this._haus) return this.a.onEintragWaehlen(pv.dataset.person, this._haus.eig.id);
    const neu = t.closest("[data-q]"); if (neu) return this.a.onSuche(neu.dataset.q);
    const wahl = t.closest("[data-wahl]"); if (wahl) return this.a.onVorschlag(this._wahlListe[+wahl.dataset.wahl]);
    const th = t.closest("[data-thema]"); if (th) return this.a.onZustand({ thema: th.dataset.thema });
    const weg = t.closest("[data-weg]"); if (weg) return this.a.onVergleich(weg.dataset.weg, true);
    const s = t.closest("[data-schluessel]"); if (s) return this.a.onVergleich(s.dataset.schluessel, false);
    const z = t.closest(".treffer");
    if (z) {
      // Link mit Strg/Cmd/Umschalt (neuer Tab oder neues Fenster) dem Browser überlassen (B59); sonst die Hausansicht hier öffnen.
      if (z.tagName === "A") { if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey || ev.button) return; ev.preventDefault(); }
      return z.dataset.eintrag ? this.a.onEintragWaehlen(z.dataset.eintrag, z.dataset.adresse) : this.a.onHausWaehlen(z.dataset.adresse);
    }
  }
}
