// Hausansicht der neuen Karte (karte.html), rein und ohne DOM. Anders als auf der bisherigen Karte (popup.js, hausHtml), nach
// Entscheidungen von Christos vom 2026-12-14:
//   - Jeder Eintrag zeigt zuerst, was im Buch steht, mit Seite, Faksimile und Zitat; darunter abgesetzt die „Einordnung des
//     Projekts“ (S01.F3). So ist nie unklar, was Quelle und was Deutung ist.
//   - Ein Eigentümer, der nur aus einer Hausnummernspanne (oder derselben Nummer in anderer Schreibung) folgt, steht als eigener
//     Abschnitt „Eigentümer“ mit Herkunft und Buchseite (S02.F2).
//   - Neben „hausgenau verortet“ erklärt ein Info-Zeichen, dass die Adresse verortet ist, nicht das Gebäude (S02.F4).
import { esc, schriftFarbe, heutigeAdresse, praezisionText, schreibungen, faksimileUrl, gruppeFuerEintrag, personHtml, lebensdatenHtml, verweiseHtml, stolpersteinEintragHtml,
  stolpersteineHausHtml, stapelHausHtml, quelleHtml, eigKnopf, normKnopf, statusText, FLAGTEXT } from "./popup.js";
import { EBENEN, FARBEN } from "./konfig.js";
import { KATEGORIEN, NIVEAUS, STELLUNGEN } from "./kategorien.js";
import { eintragText } from "./zitat.js";

const TEILE = ["I", "II", "III"];
export const ABGELEITET = { spanne: "spanne", nummer: "nummer" };
export const VERORTET_HINWEIS = "Verortet ist die Adresse: Straße und Hausnummer liegen heute an dieser Stelle. Ob dort noch das Gebäude von 1936 steht und ob die Hausnummer damals dasselbe Grundstück meinte, ist nicht geprüft.";

const zeilen = (felder) => felder.filter(([, w]) => w).map(([k, w, roh]) => `<div><span class="k">${k}</span> ${roh ? w : esc(w)}</div>`).join("");

// Was im Buch steht: die Zeile der Transkription, dazu die übrigen Angaben des Eintrags.
function buchHtml(e, eig) {
  const bezug = [e.bezug_vorname, e.bezug_beruf].filter(Boolean).join(", "), zeile = eintragText(e), adresse = e.schreibung || eig.historisch || "";
  return `<div class="buchzeile"><b>${esc(zeile || e.firma || "ohne Namen")}</b>${adresse ? `, ${esc(adresse)}` : ""}${e.etage ? ` <span class="etage">${esc(e.etage)}</span>` : ""}</div>` +
    zeilen([["Bezugsperson", bezug], ["Firma", e.teil === "III" ? "" : e.firma], ["Eigentümer", e.eigentuemer], ["Verwalter", e.verwalter], ["Wohnort", e.wohnort]]);
}
// Was das Projekt daraus macht: aufgelöster Beruf, Niveau, Stellung, zugeordneter Eigentümer, Verknüpfungen, Vorbehalte.
function einordnungHtml(e, nachId, st) {
  const vorschlag = `<span class="kenn" title="Von der Automatik vorgeschlagen, nicht von Hand geprüft">Vorschlag</span>`;
  const felder = zeilen([
    ["Beruf", e.beruf_norm ? `${normKnopf(e)}${e.status ? `, ${esc(statusText(e.status))}` : ""}` : "", true],
    ["Niveau", e.beruf_norm && e.niveau ? esc(NIVEAUS[e.niveau] || e.niveau) : "", true],
    ["Stellung", e.stellung ? `${esc(STELLUNGEN[e.stellung] || e.stellung)}${e.stellung_quelle === "vorschlag" ? ` ${vorschlag}` : ""}` : "", true],
    ["Eigentümer", e.eigentuemer_kanon ? `${eigKnopf(e.eigentuemer_kanon)} · ${esc(KATEGORIEN[e.kategorie] || e.kategorie)}`
      : e.pruefung === "regel" ? `${esc(KATEGORIEN[e.kategorie] || e.kategorie)} <span class="klein">(nach Regel: Person ohne Firmenname, nicht von Hand geprüft)</span>` : "", true],
    ["Branche", e.teil === "III" && e.rubrik ? `Rubrik <button class="eiglink" data-schluessel="${esc(`rub:${e.rubrik}`)}">${esc(e.rubrik)}</button>` : "", true],
    ["Dieselbe Person", personHtml(e, nachId), true], ["Lebensdaten", lebensdatenHtml(e.normdaten), true], ["Genannt in", verweiseHtml(e.normdaten), true],
    ["Stolperstein", stolpersteinEintragHtml(e, st), true]]);
  const flags = (e.flags || []).map((f) => `<div class="flag">${esc(FLAGTEXT[f] || f)}</div>`).join("");
  return felder || flags ? `<div class="einordnung"><div class="einordnung-kopf">Einordnung des Projekts</div>${felder}${flags}</div>` : "";
}
export function eintragHtml(e, eig, { faksimile = null, gruppen = null, nachId = new Map(), st = null, gewaehlt = false } = {}) {
  const g = gruppeFuerEintrag(e, gruppen), farbe = g ? g.farbe : gewaehlt ? FARBEN[e.teil] : "";
  return `<div class="${["eintrag", "neu-eintrag", g ? "hervor" : "", gewaehlt ? "gewaehlt" : ""].filter(Boolean).join(" ")}" id="e-${esc(e.id)}"${farbe ? ` style="--f:${esc(farbe)}"` : ""}>` +
    (gewaehlt ? `<div class="gewaehlt-kenn"><span class="buchteil" style="--f:${FARBEN[e.teil]}">${esc(EBENEN[e.teil] || "")}</span>gewählt</div>` : "") +
    (g ? `<span class="etikett" style="background:${esc(g.farbe)};color:${schriftFarbe(g.farbe)}">${g.index + 1} · ${esc(g.name)}</span>` : "") +
    buchHtml(e, eig) + quelleHtml(e.seite, faksimile ? faksimile[e.seite] : null, e.id) + einordnungHtml(e, nachId, st) + `</div>`;
}

// Fundstellen eines abgeleiteten Eigentümers: „Hermannstr. 50–60 · Gewerkschaft Viktoria Mathias“ → [{ ort, name }]. Ein Name kann
// selbst „ | “ enthalten; eine neue Fundstelle beginnt nur, wo wieder „Adresse · Name“ folgt (wie pipeline/lib/hauszusatz.py).
export function fundstellen(text) {
  return String(text || "").split(/ \| (?=[^|]* · )/).filter(Boolean).map((s) => { const i = s.indexOf(" · "); return i < 0 ? { ort: "", name: s } : { ort: s.slice(0, i), name: s.slice(i + 3) }; });
}
// Abschnitt „Eigentümer“ für ein Haus ohne eigene Zeile im Eigentümerverzeichnis. belege: Text → Buchseiten (T.belege).
export function abgeleitetHtml(eig, belege = {}, faksimile = null) {
  if (!ABGELEITET[eig.besitz_quelle]) return "";
  const f = fundstellen(eig.besitz_spanne), seiten = (belege && belege[eig.besitz_spanne]) || [], spanne = eig.besitz_quelle === "spanne";
  const orte = [...new Set(f.map((x) => x.ort).filter(Boolean))], namen = [...new Set(f.map((x) => x.name))];
  const link = (s) => { const u = faksimileUrl(faksimile ? faksimile[s] : null); return `Seite ${esc(s)}${u ? ` · <a href="${u}" target="_blank" rel="noopener">Faksimile in der DigiBib</a>` : ` · <span class="kein-bild">im Digitalisat nicht vorhanden</span>`}`; };
  return `<h3 id="abgeleitet">${EBENEN.II}</h3><div class="eintrag neu-eintrag abgeleitet"><div class="buchzeile"><b>${namen.map(esc).join("; ")}</b></div>` +
    `<div class="herkunft">${spanne ? `Im Buch für ${orte.length === 1 ? "die Hausnummern" : "mehrere Hausnummernbereiche"} <b>${orte.map(esc).join("; ")}</b> genannt, nicht eigens für dieses Haus. Das Projekt bezieht die Angabe auf dieses Haus.`
      : `Im Buch unter derselben Hausnummer in anderer Schreibung genannt: <b>${orte.map(esc).join("; ")}</b>. Das Projekt bezieht die Angabe auf dieses Haus.`}</div>` +
    `<div class="quelle">${seiten.length ? seiten.map(link).join("<br>") : "Buchseite nicht ermittelt"}</div>` +
    `<div class="einordnung"><div class="einordnung-kopf">Einordnung des Projekts</div><div><span class="k">Eigentümer</span> ${esc(KATEGORIEN[eig.besitz] || eig.besitz)}${eig.besitz_pruefung === "regel" ? ` <span class="klein">(nach Regel: Person ohne Firmenname, nicht von Hand geprüft)</span>` : ""}</div></div></div>`;
}

// Parameter wie hausHtml in popup.js; dazu belege (Buchseiten abgeleiteter Eigentümer).
export function hausHtml(eig, eintraege, { faksimile = null, reiter = "alle", gruppen = null, stapel = 0, st = null, gewaehlt = null, belege = {} } = {}) {
  const je = new Map(TEILE.map((t) => [t, eintraege.filter((e) => e.teil === t)])), nachId = new Map(eintraege.map((e) => [e.id, e]));
  const abgeleitet = je.get("II").length ? "" : abgeleitetHtml(eig, belege, faksimile);
  const vorhanden = TEILE.filter((t) => je.get(t).length || (t === "II" && abgeleitet));
  if (reiter === "auto") { const erster = eintraege.find((e) => gruppeFuerEintrag(e, gruppen)); reiter = erster ? erster.teil : "alle"; }
  const aktiv = vorhanden.includes(reiter) ? reiter : "alle", n = schreibungen(eintraege).length;
  const reiterZeile = vorhanden.length > 1 ? `<div class="reiter">` + [["alle", `Alle ${eintraege.length}`], ...vorhanden.map((t) => [t, je.get(t).length ? `${EBENEN[t]} ${je.get(t).length}` : EBENEN[t]])]
    .map(([k, text]) => `<button type="button" data-teil="${k}" aria-pressed="${k === aktiv}">${text}</button>`).join("") + `</div>` : "";
  const teile = vorhanden.filter((t) => aktiv === "alle" || t === aktiv).map((t) => (t === "II" && abgeleitet ? abgeleitet
    : `<h3>${EBENEN[t]} (${je.get(t).length})</h3>` + je.get(t).map((e) => eintragHtml(e, eig, { faksimile, gruppen, nachId, st, gewaehlt: e.id === gewaehlt })).join(""))).join("");
  const info = eig.stufe === "haus" ? ` <details class="info"><summary aria-label="Was heißt hausgenau verortet?">i</summary><p>${VERORTET_HINWEIS}</p></details>` : "";
  return `<div class="haus-kopf"><h2 tabindex="-1">${esc(heutigeAdresse(eig))}</h2>` +
    (eig.strasse_heute ? `<div class="hist">1936: ${esc(eig.historisch)}</div>` : "") +
    (n > 1 ? `<div class="hist">Das Adressbuch schreibt die Straße dieses Hauses auf ${n} Arten; die Karte führt die Einträge als ein Haus. Jeder Eintrag nennt seine Schreibung.</div>` : "") +
    `<div class="praez praez-${esc(eig.stufe)}">${esc(praezisionText(eig.stufe))}${info}</div>` + stapelHausHtml(eig, stapel) +
    (eig.nummer_unsicher === "ja" ? `<div class="flag">${FLAGTEXT.nummer_unsicher}</div>` : "") + stolpersteineHausHtml(eig, st) + `</div>${reiterZeile}${teile}`;
}
