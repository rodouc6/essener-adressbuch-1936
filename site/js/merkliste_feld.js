// Bedienung der Merkliste (merkliste.js): ein Dialogfeld, auf der Karte und in der Auswertung dasselbe.
// merklisteEinrichten({ seite, aktuell, beiAenderung, vergleich }) gibt { merke(), oeffne(), anzahl(), liste() } zurück.
//   seite          "karte" oder "auswertung"
//   aktuell()      → { q, name, beschreibung } der Auswahl, die gerade zu sehen ist
//   beiAenderung() wird gerufen, wenn sich die Zahl der Einträge ändert (auch aus einem anderen Tab)
//   vergleich      nur auf der Vergleichsseite: { ebenen() → [{ seite, q }], hinzu(ebene) }; die Einträge bekommen dann
//                  „Als Ebene hinzufügen“. Auf den anderen Seiten lassen sich zwei bis vier Einträge ankreuzen und vergleichen.
import { lies, schreibe, hinzu, aendere, entferne, setzeZurueck, adresse, datumText, alsCsv, textAusDatei, ausCsv, nimmAuf, aufnahmeText, SCHLUESSEL, SEITEN, ALS_EBENE, MAX_EINTRAEGE, MAX_NAME, MAX_NOTIZ } from "./merkliste.js";
import { schreibe as schreibeVergleich, leer as leerVergleich, ebeneAus, mitEbene, nurAuswahl, MAX_EBENEN, MIN_EBENEN } from "./vg_zustand.js";
import { esc } from "./popup.js";
import { herunterladen } from "./exportcsv.js";

const KEIN_SPEICHER = "Dieser Browser erlaubt hier kein Speichern (etwa im privaten Fenster). Die Auswahl lässt sich trotzdem behalten: Die Adresszeile enthält sie vollständig.";

export function merklisteEinrichten({ seite, aktuell, beiAenderung = () => {}, vergleich = null }) {
  const speicher = (() => { try { return window.localStorage; } catch { return null; } })();
  let { liste, fehler } = lies(speicher), geloescht = null, status = "";
  const angekreuzt = new Set();                             // Kennungen der Einträge, die verglichen werden sollen
  // in der Reihenfolge des Ankreuzens: die zuerst gewählte Auswahl wird Ebene 1
  const kreuze = () => [...angekreuzt].map((id) => liste.find((e) => e.id === id)).filter((e) => e && ALS_EBENE.includes(e.seite));
  const vergleichsAdresse = () => `${SEITEN.vergleich.datei}?${schreibeVergleich({ ...leerVergleich(), ebenen: kreuze().reduce((a, e) => mitEbene(a, ebeneAus(e.seite, e.q, e.name)), []) })}`;
  // Zeile eines Eintrags, der Ebene sein kann: Kästchen zum Vergleichen oder, auf der Vergleichsseite, der Knopf zum Hinzufügen.
  function ebenenTeil(e) {
    if (!ALS_EBENE.includes(e.seite)) return "";
    if (vergleich) {
      const da = vergleich.ebenen(), schon = da.some((x) => x.seite === e.seite && x.q === nurAuswahl(e.seite, e.q));
      return `<button type="button" data-ml-ebene="${esc(e.id)}"${schon || da.length >= MAX_EBENEN ? " disabled" : ""}>${schon ? "ist Ebene des Vergleichs" : "Als Ebene hinzufügen"}</button>`;
    }
    const an = angekreuzt.has(e.id);
    return `<label class="ml-vgl"><input type="checkbox" data-ml-vgl="${esc(e.id)}"${an ? " checked" : ""}${!an && kreuze().length >= MAX_EBENEN ? " disabled" : ""}> vergleichen</label>`;
  }
  const feld = document.createElement("dialog");
  feld.className = "merkliste"; feld.setAttribute("aria-labelledby", "ml-titel");
  document.body.appendChild(feld);

  const sichere = () => { if (schreibe(speicher, liste)) return true; status = KEIN_SPEICHER; return false; };
  const zeile = (e, offen) => `<li data-ml="${esc(e.id)}"${offen ? ' class="offen"' : ""}>` +
    `<label class="sr-only" for="ml-n-${esc(e.id)}">Name</label><input type="text" class="ml-name" id="ml-n-${esc(e.id)}" value="${esc(e.name)}" maxlength="${MAX_NAME}">` +
    `<div class="klein"><b>${SEITEN[e.seite].titel}</b>${e.zeit ? ` · gemerkt am ${datumText(e.zeit)}` : ""}${offen ? " · gerade geöffnet" : ""}${e.beschreibung ? `<br>${esc(e.beschreibung)}` : ""}</div>` +
    `<label class="sr-only" for="ml-t-${esc(e.id)}">Notiz</label><textarea class="ml-notiz" id="ml-t-${esc(e.id)}" rows="2" maxlength="${MAX_NOTIZ}" placeholder="Notiz: wozu, was fällt auf?">${esc(e.notiz)}</textarea>` +
    `<div class="ml-knoepfe"><a href="${esc(adresse(e))}">Öffnen ›</a>${ebenenTeil(e)}<button type="button" data-ml-weg="${esc(e.id)}" aria-label="${esc(e.name)} aus der Merkliste löschen">Löschen</button></div></li>`;
  function zeichne() {
    const jetzt = aktuell(), q = String(jetzt.q || "").replace(/^\?/, "");
    feld.innerHTML = `<div class="ml-kopf"><h2 id="ml-titel">Merkliste</h2><button type="button" class="zu" data-ml-zu="1" aria-label="Merkliste schließen">✕</button></div>` +
      `<p class="klein">Gemerkte Auswahlen von Karte und Auswertung. Die Liste liegt nur in diesem Browser auf diesem Gerät und geht verloren, wenn der Browser seine Daten löscht. Zum Aufbewahren, Weitergeben oder für ein anderes Gerät: Liste als CSV sichern und dort einlesen.</p>` +
      `<div class="ml-status" role="status">${status ? esc(status) : ""}${geloescht ? ` <button type="button" class="textknopf" data-ml-zurueck="1">Rückgängig</button>` : ""}</div>` +
      (liste.length ? `<ol class="ml-liste">${liste.map((e) => zeile(e, e.seite === seite && e.q === q)).join("")}</ol>`
        : `<p class="ml-leer">${fehler ? esc(KEIN_SPEICHER) : "Noch nichts gemerkt. „Merken“ legt die Auswahl, die gerade zu sehen ist, hier ab."}</p>`) +
      `<div class="ml-fuss"><button type="button" data-ml-merken="1">Aktuelle Auswahl merken</button>` +
      (liste.length ? `<button type="button" data-ml-csv="komma" title="Trennzeichen Komma, für R, Python, LibreOffice">Liste als CSV</button><button type="button" data-ml-csv="semikolon" title="Trennzeichen Semikolon, für Excel">CSV für Excel</button>` : "") +
      `<button type="button" data-ml-einlesen="1" title="Eine früher gesicherte Merkliste (CSV) hinzufügen; Vorhandenes bleibt">Liste einlesen</button><input type="file" data-ml-datei="1" accept=".csv,text/csv" hidden>` +
      `<span class="klein">${liste.length} von höchstens ${MAX_EINTRAEGE}</span></div>` +
      (vergleich || liste.filter((e) => ALS_EBENE.includes(e.seite)).length < MIN_EBENEN ? "" : `<div class="ml-vergleich">` +
        (kreuze().length >= MIN_EBENEN ? `<a href="${esc(vergleichsAdresse())}" target="_blank" rel="noopener">${kreuze().length} Auswahlen vergleichen ›</a> <span class="klein">übereinander oder nebeneinander (neuer Tab)</span>`
          : `<span class="klein">Vergleichen: zwei bis vier Einträge ankreuzen, dann erscheint hier der Verweis.</span>`) + `</div>`);
  }
  function oeffne() { status = ""; geloescht = null; zeichne(); if (!feld.open) feld.showModal(); }
  async function leseEin(datei) {
    geloescht = null;
    let gelesen = null;
    try { gelesen = datei.size > 5e6 ? null : ausCsv(textAusDatei(await datei.arrayBuffer())); } catch (f) { console.error(f); }
    if (!gelesen) status = `„${datei.name}“ ist keine gesicherte Merkliste. Gebraucht wird die Datei aus „Liste als CSV“ oder „CSV für Excel“.`;
    else {
      const r = nimmAuf(liste, gelesen.eintraege);
      liste = r.liste; status = aufnahmeText(r, gelesen.unlesbar);
      if ((r.neu || r.ergaenzt) && !sichere()) status = KEIN_SPEICHER;
      beiAenderung();
    }
    zeichne(); feld.scrollTop = 0;
    feld.querySelector("[data-ml-einlesen]")?.focus({ preventScroll: true });
  }
  function merke() {
    const r = hinzu(liste, { seite, ...aktuell() }, Date.now());
    geloescht = null;
    if (r.voll) status = `Die Merkliste ist voll (${MAX_EINTRAEGE} Einträge). Erst etwas löschen.`;
    else if (r.schon) status = "Diese Auswahl steht schon in der Merkliste.";
    else { liste = r.liste; status = sichere() ? "Gemerkt. Der Name lässt sich gleich ändern." : KEIN_SPEICHER; beiAenderung(); }
    zeichne();
    if (!feld.open) feld.showModal();
    const name = r.eintrag && feld.querySelector(`#ml-n-${CSS.escape(r.eintrag.id)}`);
    if (name) { name.focus(); name.select(); }
  }

  feld.addEventListener("click", (ev) => {
    if (ev.target === feld) return feld.close();           // Klick neben das Feld
    const b = (sel) => ev.target.closest(sel);
    let x;
    if (b("[data-ml-zu]")) return feld.close();
    if (b("[data-ml-einlesen]")) return feld.querySelector("[data-ml-datei]").click();
    if (b("[data-ml-merken]")) return merke();
    if ((x = b("[data-ml-ebene]")) && vergleich) {
      const e = liste.find((y) => y.id === x.dataset.mlEbene);
      if (e) { vergleich.hinzu(ebeneAus(e.seite, e.q, e.name)); status = `„${e.name}“ ist jetzt Ebene des Vergleichs.`; zeichne(); }
      return;
    }
    if ((x = b("[data-ml-weg]"))) {
      const platz = liste.findIndex((e) => e.id === x.dataset.mlWeg);
      if (platz < 0) return;
      geloescht = { eintrag: liste[platz], platz };
      liste = entferne(liste, x.dataset.mlWeg);
      status = sichere() ? `Gelöscht: „${geloescht.eintrag.name}“.` : KEIN_SPEICHER;
      beiAenderung(); zeichne();
      return feld.querySelector("[data-ml-zurueck]")?.focus();
    }
    if (b("[data-ml-zurueck]") && geloescht) {
      liste = setzeZurueck(liste, geloescht.eintrag, geloescht.platz);
      const id = geloescht.eintrag.id; geloescht = null;
      status = sichere() ? "Wiederhergestellt." : KEIN_SPEICHER;
      beiAenderung(); zeichne();
      return feld.querySelector(`#ml-n-${CSS.escape(id)}`)?.focus();
    }
    if ((x = b("[data-ml-csv]"))) {
      const semikolon = x.dataset.mlCsv === "semikolon";
      return herunterladen(alsCsv(liste, new URL(".", location.href).href, semikolon ? ";" : ","), `essen1936-merkliste${semikolon ? "-semikolon" : ""}.csv`);
    }
  });
  // Name und Notiz gelten, sobald das Feld verlassen wird; neu gezeichnet wird dabei nicht (der Fokus bliebe sonst hängen).
  feld.addEventListener("change", (ev) => {
    if (ev.target.matches("[data-ml-datei]")) { if (ev.target.files[0]) leseEin(ev.target.files[0]); return; }
    const li = ev.target.closest("[data-ml]");
    if (!li) return;
    const id = li.dataset.ml;
    if (ev.target.matches("[data-ml-vgl]")) {
      if (ev.target.checked) angekreuzt.add(id); else angekreuzt.delete(id);
      zeichne();
      return feld.querySelector(`[data-ml-vgl="${CSS.escape(id)}"]`)?.focus();
    }
    if (ev.target.classList.contains("ml-name")) { liste = aendere(liste, id, { name: ev.target.value }); ev.target.value = liste.find((e) => e.id === id).name; }
    else if (ev.target.classList.contains("ml-notiz")) liste = aendere(liste, id, { notiz: ev.target.value });
    else return;
    const el = feld.querySelector(".ml-status");
    if (!sichere() && el) el.textContent = status;
  });
  // Enter im Namensfeld übernimmt den Namen, statt nichts zu tun.
  feld.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && ev.target.classList.contains("ml-name")) { ev.preventDefault(); ev.target.blur(); ev.target.closest("li").querySelector(".ml-notiz").focus(); } });
  // Ein anderer Tab (Karte neben Auswertung) hat die Liste geändert.
  window.addEventListener("storage", (ev) => {
    if (ev.key !== null && ev.key !== SCHLUESSEL) return;
    ({ liste, fehler } = lies(speicher)); geloescht = null;
    beiAenderung();
    if (feld.open) { status = "Die Liste wurde in einem anderen Tab geändert."; zeichne(); }
  });

  return { merke, oeffne, anzahl: () => liste.length, liste: () => liste };
}
