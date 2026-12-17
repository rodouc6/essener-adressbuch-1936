import { EBENEN, PRAEZISION, DIGIBIB_WERK, FARBEN } from "./konfig.js";
import { KATEGORIEN, NIVEAUS, STELLUNGEN } from "./kategorien.js";
import { hell } from "./kontur.js";

// Statustexte der Berufsangabe (mehrere, durch ";" getrennt, einzeln übersetzt und mit ", " verbunden).
const STATUS_TEXT = { ruhestand: "Ruhestand", invalide: "Invalide", witwe: "Witwe", gewerbe: "Gewerbebetrieb" };
export function statusText(status) {
  return status.split(";").map((s) => STATUS_TEXT[s] || s).join(", ");
}

export function esc(t) {
  return String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Schriftfarbe auf einer Füllfarbe (B62): Weiß oder das dunkle Textgrau, je nachdem, was den höheren Kontrast nach
// WCAG 2 hat — auf Orange, Grün und Gold reicht Weiß nicht für 4,5:1.
const DUNKEL = "#1f2328";
function leuchtdichte(hex) {
  let h = String(hex).replace("#", "");
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  const kanal = (i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * kanal(0) + 0.7152 * kanal(2) + 0.0722 * kanal(4);
}
export function kontrast(a, b) { const [x, y] = [leuchtdichte(a), leuchtdichte(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }
export function schriftFarbe(hintergrund) {
  if (!/^#[0-9a-f]{6}$/i.test(String(hintergrund))) return "#fff";
  return kontrast("#ffffff", hintergrund) >= kontrast(DUNKEL, hintergrund) ? "#fff" : DUNKEL;
}

// Gruppennummer des Vergleichs (B42): Ziffer im Farbpunkt, damit die Gruppe auch ohne Farbunterscheidung erkennbar bleibt —
// gleich in Leiste, Trefferliste, Popup, Hausansicht, Themenbaum und Kartenlegende. i ist der Index (0–4).
export function gruppenMarke(i, farbe) {
  const hell = kontrast(farbe, "#ffffff") < 3 ? " hell" : "";   // helle Gruppenfarbe auf Weiß: dunkler Rand wie auf der Karte (B18)
  return `<span class="gnr${hell}" style="background:${esc(farbe)};color:${schriftFarbe(farbe)}" title="Gruppe ${i + 1}">${i + 1}</span>`;
}

// Zahl mit Wort in Einzahl oder Mehrzahl (B12): „1 Eintrag“, „5 Einträge“.
// Zahl mit Tausenderpunkt („3.112 Häuser“); was keine Zahl ist, bleibt, wie es kommt.
export function anzahl(n, einzahl, mehrzahl) { return `${Number.isFinite(Number(n)) && n !== "" && n !== null ? Number(n).toLocaleString("de-DE") : n} ${Number(n) === 1 ? einzahl : mehrzahl}`; }

export function praezisionText(stufe) { return PRAEZISION[stufe] || stufe; }

// Link auf das Seitenbild in der DigiBib; `bild` ist die Bildnummer aus daten/faksimile.json.
// Ohne Bildnummer (Seite im Digitalisat nicht vorhanden) gibt es keinen Link.
export function faksimileUrl(bild) { return bild ? `${DIGIBIB_WERK}${bild}/` : null; }

// eintragId: Hausansicht — daneben „Zitat kopieren“ (B46); sidebar.js baut den Text (zitat.js) und kopiert ihn.
export function quelleHtml(seite, bild, eintragId = null) {
  const url = faksimileUrl(bild);
  const link = url ? `<a href="${url}" target="_blank" rel="noopener">Faksimile in der DigiBib</a>`
                   : `<span class="kein-bild">im Digitalisat nicht vorhanden</span>`;
  const zitat = eintragId ? ` · <button type="button" class="zitat" data-zitat="${esc(eintragId)}" title="Quelle mit Teil und Seite, Eintrag, Faksimile- und Kartenlink in die Zwischenablage kopieren">Zitat kopieren</button>` : "";
  return `<div class="quelle">Seite ${esc(seite)} · ${link}${zitat}</div>`;
}

const BESITZ_HERKUNFT = { spanne: "Hausnummernspanne", nummer: "gleiche Hausnummer, andere Schreibung" };
export const FLAGTEXT = { nummer_unsicher: "Hausnummer unsicher (Straße neu gezählt)", zeitlich_abweichend: "Straßenname zeitlich abweichend belegt", mehrdeutig: "Zuordnung mehrdeutig" };

// Verschiedene Buchschreibungen der Einträge eines Hauses (B37): nur in zusammengeführten Häusern tragen die Einträge
// `schreibung`; sonst leer.
export function schreibungen(eintraege) { return [...new Set((eintraege || []).map((e) => e.schreibung).filter(Boolean))]; }
const schreibungenVermerk = (n) => (n > 1 ? ` (${n} Schreibungen, ein Haus)` : "");

export function heutigeAdresse(eig) {
  if (!eig.strasse_heute) return `${eig.historisch} (Stadtplan 1935)`;
  return `${eig.strasse_heute} ${eig.hausnr || ""}`.trim() + (eig.stadtteil ? `, ${eig.stadtteil}` : "");
}

function zaehlerText(eig) {
  return ["I", "II", "III"].filter((t) => eig[`n_${t}`] > 0).map((t) => `${eig[`n_${t}`]} ${EBENEN[t]}`).join(" · ");
}

function nameZeile(e, mitBeruf = true) {
  const name = e.firma && e.teil === "III" ? e.firma : [e.name, e.vorname].filter(Boolean).join(", ");
  // Kompakt (Popup): bei geprüfter Zuordnung nur „Rohtext → Norm“, ohne Niveau/Status (steht in der
  // Hausansicht, siehe eintragHtml) — sonst der rohe Beruf wie im Adressbuch.
  const beruf = e.beruf_norm ? `${e.beruf} → ${e.beruf_norm}` : e.beruf;
  const rest = mitBeruf ? [beruf, e.stand].filter(Boolean).join(", ") : "";
  return `<b>${esc(name)}</b>${rest ? ` · ${esc(rest)}` : ""}${e.etage ? ` <span class="etage">${esc(e.etage)}</span>` : ""}`;
}

// ---- Popup: Visitenkarte des Hauses (Spec 2026-09-28 §2/§3). Lesestoff steht in hausHtml. ----
const TEILE = ["I", "II", "III"];
const PRAEZ_KURZ = { strasse: "nur straßengenau", stadtplan: "Punkt vom Stadtplan 1935", unbekannt: "Präzision unbekannt" };
const TOOLTIP_ROH = "Schreibung im Adressbuch, Beruf noch nicht zugeordnet";

function personName(e) { return [e.name, e.vorname].filter(Boolean).join(", "); }

// Teil III: das Firmenfeld endet im Datenpaket auf „, <Rubrik>“ — die Rubrik steht als Zusatz, also hier abschneiden.
function firmaOhneRubrik(e) {
  const suffix = e.rubrik ? `, ${e.rubrik}` : "";
  return suffix && e.firma && e.firma.endsWith(suffix) ? e.firma.slice(0, -suffix.length) : e.firma || "";
}

function popupName(e) {
  if (e.teil === "II") return e.eigentuemer_kanon || e.firma || personName(e);
  return (e.teil === "III" ? firmaOhneRubrik(e) : "") || personName(e) || e.firma || "";
}

// Zusatz hinter dem Namen, bereits als HTML: Einwohner Beruf (nur Norm; sonst Buchschreibung kursiv)
// und Stand; Eigentümer Besitzklasse (per Regel mit Vermerk); Gewerbe Buchrubrik.
// mitStellung (Thema Berufe, B35): dazu die Stellung, die das Haus färbt, mit Kennzeichen, wenn sie ein Vorschlag ist.
function popupZusatz(e, mitStellung = false) {
  if (e.teil === "II") {
    if (e.pruefung === "regel") return `${esc(KATEGORIEN.privatperson)} (Regel)`;
    return e.kategorie ? esc(KATEGORIEN[e.kategorie] || e.kategorie) : "";
  }
  if (e.teil === "III") return e.rubrik ? vergleichKnopf(`rub:${e.rubrik}`, e.rubrik) : "";
  const beruf = e.beruf_norm ? normKnopf(e) : e.beruf ? `<i title="${TOOLTIP_ROH}">${esc(e.beruf)}</i>` : "";
  const stellung = mitStellung && e.beruf_norm && e.stellung ? `${esc(STELLUNGEN[e.stellung] || e.stellung)}` +
    (e.stellung_quelle === "vorschlag" ? ` <span class="kenn" title="Stellung von der Automatik vorgeschlagen, nicht handgeprüft">Vorschlag</span>` : "") : "";
  return [beruf, esc(e.stand || ""), stellung].filter(Boolean).join(", ");
}

// Vergleichsknopf (Spec Themenbaum §3): app.js hängt den Klick an (alle Häuser / zum Vergleich). Eigentümer nur geprüft
// (eigentuemer_kanon), Berufe nur mit Norm und OhdAB-Schlüssel.
function vergleichKnopf(schluessel, name) { return `<button class="eiglink" data-schluessel="${esc(schluessel)}">${esc(name)}</button>`; }
export const eigKnopf = (name) => vergleichKnopf(`eig:${name}`, name);
export const normKnopf = (e) => e.beruf_norm && e.ohdab ? vergleichKnopf(`norm:${e.ohdab}`, e.beruf_norm) : esc(e.beruf_norm || "");

// Name als Knopf (B59): Klick, Enter oder Leertaste öffnen die Hausansicht bei diesem Eintrag (der Klick geht an die Zeile, app.js).
// Ein geprüfter Eigentümer ist schon ein Vergleichsknopf — dann öffnet „Haus im Detail ›“ das Haus.
export const ZNAME_TITEL = "Eintrag in der Hausansicht zeigen";
export function popupZeile(e, gruppen = null, mitStellung = false, gewaehlt = false) {
  const z = popupZusatz(e, mitStellung);
  const text = popupName(e);
  const name = e.teil === "II" && e.eigentuemer_kanon ? eigKnopf(e.eigentuemer_kanon)
    : text ? `<button type="button" class="zname" title="${ZNAME_TITEL}">${esc(text)}</button>` : "";
  const g = gruppeFuerEintrag(e, gruppen);   // Eintrag einer Vergleichsgruppe: Gruppennummer vorn (B42)
  const attr = gewaehlt ? ` class="z gewaehlt" style="--f:${FARBEN[e.teil]}"` : ` class="z"`;
  return `<div${attr} data-eintrag="${esc(e.id)}">${g ? gruppenMarke(g.index, g.farbe) + " " : ""}<b>${name}</b>${z ? ` <span class="n">· ${z}</span>` : ""}</div>`;
}

function teilHtml(teil, liste, max, hervor, gruppen = null, mitStellung = false, gewaehlt = null) {
  if (!liste.length) return "";
  // Der gewählte Eintrag (Kärtchen, Suchvorschlag, Link) steht vorn, damit er auch im kompakten Popup sichtbar ist.
  if (gewaehlt) liste = [...liste].sort((a, b) => (a.id === gewaehlt ? 0 : 1) - (b.id === gewaehlt ? 0 : 1));
  // Einträge einer Vergleichsgruppe zuerst, damit ihre Nummer auch im kompakten Popup (zwei Zeilen je Teil) zu sehen ist
  if (gruppen) liste = [...liste].sort((a, b) => (gruppeFuerEintrag(a, gruppen) ? 0 : 1) - (gruppeFuerEintrag(b, gruppen) ? 0 : 1));
  const zeilen = liste.slice(0, max).map((e) => popupZeile(e, gruppen, mitStellung, e.id === gewaehlt));
  const rest = liste.length - max;
  if (rest > 0) zeilen.push(`<div class="weitere">und ${rest} weitere ${rest === 1 ? "Zeile" : "Zeilen"}</div>`);
  const kopf = liste.length > 1 ? `${EBENEN[teil]} · ${liste.length}` : EBENEN[teil];
  const attr = hervor ? ` class="teil hervor" style="--f:${FARBEN[teil]}"` : ` class="teil"`;
  return `<div${attr}><h4>${kopf}</h4>${zeilen.join("")}</div>`;
}

// Themenklasse des Hauses (B39) als Zeile mit Farbpunkt in der Themenfarbe; k = { farbe, text } aus themaklasse.js.
export function klasseHtml(k) {
  if (!k) return "";
  return `<div class="themaklasse"><span class="punkt${hell(k.farbe) ? " hell" : ""}" style="background:${esc(k.farbe)}"></span> ${esc(k.text)}</div>`;
}

// Adressen ohne verortbare Hausnummer auf demselben Kartenpunkt (B16): Zahl aus stapel.json und ein Knopf zur Liste.
const STAPEL_ART = { strasse: "straßengenaue Adressen", stadtplan: "Adressen vom Stadtplan 1935" };
export function stapelHtml(eig, n) {
  if (!n || n < 2 || !STAPEL_ART[eig.stufe]) return "";
  return `<div class="stapel">Hier liegen ${n} ${STAPEL_ART[eig.stufe]} auf einem Punkt; die Karte zeigt sie als ein Zeichen. ` +
    `<button type="button" class="eiglink" data-stapel="1">Alle ${n} als Liste ›</button></div>`;
}

// Hausansicht einer solchen Adresse: wie viele weitere Adressen auf demselben Punkt liegen, mit Link auf ihre Liste.
// n: Zahl aller Adressen des Punktes (stapel.json), also n − 1 weitere.
const STAPEL_VERORTET = { strasse: "nur straßengenau", stadtplan: "nur nach dem Stadtplan 1935" };
export function stapelHausHtml(eig, n) {
  if (!n || n < 2 || !STAPEL_VERORTET[eig.stufe]) return "";
  const weitere = n - 1;
  return `<div class="stapel">Diese Adresse ist ${STAPEL_VERORTET[eig.stufe]} verortet; am selben Kartenpunkt ${weitere === 1 ? "liegt 1 weitere Adresse" : `liegen ${weitere} weitere Adressen`}. ` +
    `<button type="button" class="eiglink" data-stapel="1">Alle als Liste ›</button></div>`;
}

// ebenen: aktive Ebenen der Karte; bei genau 1 oder 2 werden deren Teile hervorgehoben (§3).
// gruppen: Gruppen des laufenden Vergleichs — deren Einträge tragen die Gruppennummer (B42).
// mitStellung: Thema Berufe aktiv — Teil-I-Zeilen nennen die Stellung, Vorschläge der Automatik gekennzeichnet (B35).
// extra.klasse: Themenklasse des Hauses (B39); extra.stapel: Zahl der Adressen auf demselben Punkt (B16);
// extra.gewaehlt: ID des gewählten Eintrags — steht in seinem Teil vorn und ist in der Farbe des Teils markiert.
export function popupHtml(eig, eintraege, kompakt, ebenen = TEILE, gruppen = null, mitStellung = false, extra = {}) {
  const max = kompakt ? 2 : 4;
  const hervor = new Set(ebenen.length >= 1 && ebenen.length <= 2 ? ebenen : []);
  const praez = PRAEZ_KURZ[eig.stufe] ? `<span class="praez-${esc(eig.stufe)}">${PRAEZ_KURZ[eig.stufe]}</span>` : "";
  const kenn = [praez, esc(zaehlerText(eig))].filter(Boolean).join(" · ");
  const teile = TEILE.map((t) => teilHtml(t, eintraege.filter((e) => e.teil === t), max, hervor.has(t), gruppen, mitStellung, extra.gewaehlt)).join("");
  return `<div class="popup-kopf"><b>${esc(heutigeAdresse(eig))}</b>` +
    (eig.strasse_heute ? `<div class="hist">${esc(eig.historisch)} im Adressbuch${schreibungenVermerk(schreibungen(eintraege).length)}</div>` : "") +
    `<div class="kennzeile">${kenn}</div>${klasseHtml(extra.klasse)}${stapelHtml(eig, extra.stapel)}</div>${teile}` +
    `<button type="button" class="pmehr" data-mehr="1">Haus im Detail ›</button>`;
}

// Kärtchen am Kartenpunkt für einen gewählten Eintrag (Entscheidung 2026-12-10, Variante A): wie die Kärtchen der Startseite
// Kennzeile mit dem Teil, Name, Beruf bzw. Rubrik oder Besitzklasse. Ein Klick öffnet das volle Informationsfenster.
export function gewaehltKarteHtml(e) {
  const zusatz = e.teil === "III" ? e.rubrik : e.teil === "II" ? (KATEGORIEN[e.kategorie] || "") : (e.beruf_norm || e.beruf);
  return `<button type="button" class="gewaehlt-karte" data-voll="1" style="--f:${FARBEN[e.teil] || FARBEN.neutral}" title="Alle Einträge dieses Hauses zeigen">` +
    `<span class="buchteil" style="--f:${FARBEN[e.teil] || FARBEN.neutral}">${esc(EBENEN[e.teil] || "")}</span>` +
    `<b>${esc(popupName(e))}</b>${zusatz ? `<small>${esc(zusatz)}</small>` : ""}<span class="gk-mehr">Alle Einträge des Hauses ›</span></button>`;
}

// Gruppe des laufenden Vergleichs, zu der ein Eintrag gehört (Hausansicht, 2026-09-29): Eigentümerzeile über den
// kanonischen Namen (eig:), Teil-I-Eintrag über den OhdAB-Schlüssel (norm:); sonst null.
export function gruppeFuerEintrag(e, gruppen) {
  if (!gruppen || !gruppen.length) return null;
  const s = e.teil === "II" && e.eigentuemer_kanon ? `eig:${e.eigentuemer_kanon}` : e.teil === "I" && e.ohdab ? `norm:${e.ohdab}` : null;
  if (!s) return null;
  const i = gruppen.findIndex((g) => g.schluessel === s);
  return i < 0 ? null : { index: i, name: gruppen[i].name, farbe: gruppen[i].farbe };
}

// Personen Stufe 1 (pipeline/lib/personen.py): Herkunft der Verknüpfung, als Tooltip am Verweis.
export const PERSON_REGEL = {
  A: "Verknüpft nach Regel: gleicher Name im selben Haus, Eigentümermarke im Einwohnerverzeichnis, einziger passender Eintrag",
  B: "Verknüpft nach Regel: gleicher Name im selben Haus, gleiches Berufswort, einziger passender Eintrag",
  "A+B": "Verknüpft über den Einwohnereintrag (Regeln A und B)",
};

// Verweise auf dieselbe Person in anderen Teilen des Hauses: „Eigentümer · II-187 ›“, beim Gewerbe mit Rubrik.
// nachId: Eintrags-ID → Eintrag desselben Hauses; Verweise auf fehlende Einträge entfallen.
export function personHtml(e, nachId) {
  return (e.person || []).map((v) => [v, nachId.get(v.id)]).filter(([, z]) => z)
    .sort(([, a], [, b]) => TEILE.indexOf(a.teil) - TEILE.indexOf(b.teil)).map(([v, z]) => {
    const art = z.teil === "III" && z.rubrik ? `${EBENEN.III}: ${z.rubrik}` : EBENEN[z.teil];
    return `<button type="button" class="eiglink" data-person="${esc(z.id)}" title="${esc(PERSON_REGEL[v.regel] || "")}">${esc(art)} · ${esc(z.seite)} ›</button>`;
  }).join(" ");
}

// Personen Stufe 3 (kuratierung/personen_normdaten.csv): Lebensdaten mit ihrer Quelle und Verweise. Aus „Essener Köpfe“
// steht nur die Seitenzahl da, kein Text des Buches; die Lebensdaten sind Fakten aus dem Lemmakopf bzw. aus Wikidata.
export const KOEPFE_TITEL = "Essener Köpfe (Dickhoff 1985)";
const LEBENSDATEN_QUELLE = { koepfe: "nach Essener Köpfe", wikidata: "nach Wikidata" };
export function lebensdatenHtml(n) {
  if (!n) return "";
  const teil = (zeichen, datum, ort) => (datum || ort ? `${zeichen} ${[datum, ort].filter(Boolean).join(" ")}` : "");
  const daten = [teil("*", n.geboren, n.geburtsort), teil("†", n.gestorben, n.sterbeort)].filter(Boolean).join(", ");
  const text = [daten, n.beruf].filter(Boolean).join("; ");
  return text ? `${esc(text)}${LEBENSDATEN_QUELLE[n.lebensdaten_quelle] ? ` <span class="k">(${LEBENSDATEN_QUELLE[n.lebensdaten_quelle]})</span>` : ""}` : "";
}
export function verweiseHtml(n) {
  if (!n) return "";
  const link = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`;
  return [n.koepfe_seite ? esc(`${KOEPFE_TITEL}, S. ${n.koepfe_seite}`) : "",
    n.wikipedia && /^https:\/\/de\.wikipedia\.org\//.test(n.wikipedia) ? link(n.wikipedia, "Wikipedia") : "",
    n.wikidata && /^Q\d+$/.test(n.wikidata) ? link(`https://www.wikidata.org/wiki/${n.wikidata}`, "Wikidata") : "",
    n.gnd && /^[\dX-]+$/.test(n.gnd) ? link(`https://d-nb.info/gnd/${n.gnd}`, "GND") : ""].filter(Boolean).join(" · ");
}

// Stolpersteine (pipeline/lib/stolpersteine.py, daten/stolpersteine.json): am Haus die Steine, die heute vor dieser
// Adresse liegen (Zuordnung nach Adresse); am Eintrag nur Personen, die von Hand bestätigt sind. Inschrift im Wortlaut.
export const STOLPERSTEIN_HINWEIS = "Ein Stolperstein liegt am letzten frei gewählten Wohn-, Lern- oder Arbeitsort. Dass er hier liegt, heißt nicht, dass die Person 1936 in diesem Haus eingetragen ist.";
const datumText = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ""); return m ? `${Number(m[3])}.${Number(m[2])}.${m[1]}` : d || ""; };
const steineVon = (st, liste, id) => ((st && st[liste] && st[liste][id]) || []).map((i) => st.steine && st.steine[i]).filter(Boolean);
function steinListenLink(s) {
  return /^https:\/\/de\.wikipedia\.org\//.test(s.url || "") ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">Liste der Stolpersteine (Wikipedia)</a>` : "";
}
function steinZeile(s) {
  const kopf = [s.name, s.geburtsname ? `geb. ${s.geburtsname}` : "", s.geboren ? `* ${s.geboren}` : ""].filter(Boolean).join(", ");
  const fuss = [s.verlegt ? `verlegt ${datumText(s.verlegt)}` : "", `vor ${s.adresse}`].filter(Boolean).map(esc).concat(steinListenLink(s) || []).join(" · ");
  return `<li><b>${esc(kopf)}</b><div class="inschrift">${esc(s.inschrift)}</div><small>${fuss}</small></li>`;
}
export function stolpersteineHausHtml(eig, st) {
  const steine = steineVon(st, "haeuser", eig && eig.id);
  if (!steine.length) return "";
  return `<div class="stolpersteine"><h3>${steine.length === 1 ? "Stolperstein" : `${steine.length} Stolpersteine`} vor diesem Haus (heute)</h3>` +
    `<ul>${steine.map(steinZeile).join("")}</ul><p class="hinweis-klein">${STOLPERSTEIN_HINWEIS}</p></div>`;
}
export function stolpersteinEintragHtml(e, st) {
  return steineVon(st, "eintraege", e.id).map((s) => `für ${esc(s.name)}${s.geboren ? ` (* ${esc(s.geboren)})` : ""}, vor ${esc(s.adresse)}: ` +
    `<span class="inschrift">${esc(s.inschrift)}</span> <span class="k">(Zuordnung von Hand geprüft)</span>${steinListenLink(s) ? " · " + steinListenLink(s) : ""}`).join("<br>");
}

// Hausansicht: die Namenszeile ohne Beruf/Stand, die stehen als Felder darunter (keine Dopplung).
// gruppen: Gruppen des laufenden Vergleichs — Treffer bekommen Balken in Gruppenfarbe und Etikett.
function eintragHtml(e, faksimile, gruppen = null, nachId = new Map(), st = null, gewaehlt = false) {
  const felder = [["Beruf", e.beruf_norm ? `${esc(e.beruf)} → ${normKnopf(e)} · ${esc(NIVEAUS[e.niveau] || e.niveau)}${e.status ? " · " + esc(statusText(e.status)) : ""}` : esc(e.beruf), true],
    // Stellung (Spec Themenbaum §4): Vorschläge der Automatik zählen im Thema mit, sind aber hier gekennzeichnet.
    ["Stellung", e.stellung ? `${esc(STELLUNGEN[e.stellung] || e.stellung)}${e.stellung_quelle === "vorschlag" ? " (Vorschlag der Automatik, nicht handgeprüft)" : ""}` : "", true],
    ["Adresse laut Adressbuch", e.schreibung], ["Etage laut Adressbuch", e.etage], ["Stand", e.stand],
    ["Bezugsperson", [e.bezug_vorname, e.bezug_beruf].filter(Boolean).join(", ")], ["Firma", e.firma],
    ["Eigentümer", e.eigentuemer],
    // Handgeprüft: kanonischer Name und Klasse. Per Regel (Person ohne Firmenname → Privatperson): nur die
    // Klasse, mit der Regel als Herkunft — ohne Namen, denn die Identität ist nicht belegt.
    ["Zugeordnet", e.eigentuemer_kanon ? `${eigKnopf(e.eigentuemer_kanon)} · ${esc(KATEGORIEN[e.kategorie] || e.kategorie)}`
      : e.pruefung === "regel" ? esc(`${KATEGORIEN[e.kategorie] || e.kategorie} (Regel: Person ohne Firmenname → Privatperson, keine Handprüfung)`) : "", true],
    ["Verwalter", e.verwalter], ["Wohnort", e.wohnort], ["Dieselbe Person", personHtml(e, nachId), true],
    ["Lebensdaten", lebensdatenHtml(e.normdaten), true], ["Genannt in", verweiseHtml(e.normdaten), true],
    ["Stolperstein", stolpersteinEintragHtml(e, st), true]]
    .filter(([, w]) => w).map(([k, w, roh]) => `<div><span class="k">${k}</span> ${roh ? w : esc(w)}</div>`).join("");
  const flags = (e.flags || []).map((f) => `<div class="flag">${esc(FLAGTEXT[f] || f)}</div>`).join("");
  const g = gruppeFuerEintrag(e, gruppen);
  // Gewählter Eintrag (Kärtchen, Suchvorschlag, Link; 2026-12-10): Rand und Tönung in der Farbe seines Teils und eine
  // Kennzeile mit dem Teil im Wort — Farbe allein reicht nicht. Im Vergleich behält er Gruppenfarbe und Etikett.
  const klassen = ["eintrag", g ? "hervor" : "", gewaehlt ? "gewaehlt" : ""].filter(Boolean).join(" ");
  const farbe = g ? g.farbe : gewaehlt ? FARBEN[e.teil] : "";
  const kenn = gewaehlt ? `<div class="gewaehlt-kenn"><span class="buchteil" style="--f:${FARBEN[e.teil]}">${esc(EBENEN[e.teil] || "")}</span>gewählt</div>` : "";
  const kopf = `<div class="${klassen}" id="e-${esc(e.id)}"${farbe ? ` style="--f:${esc(farbe)}"` : ""}>${kenn}<div class="ename">${nameZeile(e, false)}` +
    (g ? `<span class="etikett" style="background:${esc(g.farbe)};color:${schriftFarbe(g.farbe)}">${g.index + 1} · ${esc(g.name)}</span>` : "") + `</div>`;
  return kopf + `${felder}${flags}` +
    quelleHtml(e.seite, faksimile ? faksimile[e.seite] : null, e.id) + `</div>`;
}

// faksimile: Seite → Bildnummer (daten/faksimile.json); ohne Tabelle keine Links.
// reiter: "alle" oder ein Teil (I/II/III) — zeigt nur dessen Einträge; ein Teil ohne Einträge fällt auf
// "alle" zurück; "auto" = Teil des ersten Vergleichstreffers, sonst "alle". Die Reiterzeile erscheint nur,
// wenn das Haus Einträge in mehr als einem Teil hat.
// klasse: Themenklasse des Hauses (B39), { farbe, text } oder null.
// stapel: Zahl der Adressen auf demselben Kartenpunkt (B16, nur straßengenau/Stadtplan), sonst 0.
// st: daten/stolpersteine.json oder null. gewaehlt: ID des gewählten Eintrags oder null.
export function hausHtml(eig, eintraege, faksimile = null, reiter = "alle", gruppen = null, klasse = null, stapel = 0, st = null, gewaehlt = null) {
  const je = new Map(TEILE.map((t) => [t, eintraege.filter((e) => e.teil === t)]));
  const nachId = new Map(eintraege.map((e) => [e.id, e]));
  const vorhanden = TEILE.filter((t) => je.get(t).length);
  if (reiter === "auto") { const erster = eintraege.find((e) => gruppeFuerEintrag(e, gruppen)); reiter = erster ? erster.teil : "alle"; }
  const aktiv = vorhanden.includes(reiter) ? reiter : "alle";
  const reiterHtml = vorhanden.length > 1
    ? `<div class="reiter">` + [["alle", `Alle ${eintraege.length}`], ...vorhanden.map((t) => [t, `${EBENEN[t]} ${je.get(t).length}`])]
        .map(([k, text]) => `<button data-teil="${k}" aria-pressed="${k === aktiv}">${text}</button>`).join("") + `</div>`
    : "";
  const teile = vorhanden.filter((t) => aktiv === "alle" || t === aktiv).map((t) =>
    `<h3>${EBENEN[t]} (${je.get(t).length})</h3>${je.get(t).map((e) => eintragHtml(e, faksimile, gruppen, nachId, st, e.id === gewaehlt)).join("")}`).join("");
  return `<div class="haus-kopf"><h2 tabindex="-1">${esc(heutigeAdresse(eig))}</h2>` +   // tabindex: Ziel des Fokus beim Öffnen (B60)
    (eig.strasse_heute ? `<div class="hist">historische Adresse: ${esc(eig.historisch)}</div>` : "") +
    // Zusammengeführtes Haus (B37): die Schreibungen stehen oben, jeder Eintrag nennt seine eigene.
    (schreibungen(eintraege).length > 1 ? `<div class="hist">Das Adressbuch schreibt die Straße dieses Hauses auf ${schreibungen(eintraege).length} Arten; ` +
      `die Karte führt die Einträge als ein Haus. Jeder Eintrag nennt seine Schreibung.</div>` : "") +
    `<div class="praez praez-${esc(eig.stufe)}">${esc(praezisionText(eig.stufe))}</div>` + stapelHausHtml(eig, stapel) + klasseHtml(klasse) +
    (eig.nummer_unsicher === "ja" ? `<div class="flag">${FLAGTEXT.nummer_unsicher}</div>` : "") +
    // Besitzklasse aus einer Hausnummernspanne des Adressbuchs (Teil II) („2—84 E. …“) oder von der Teil-II-Zeile
    // eines anderen Adressobjekts derselben Nummer: die Adresse hat keine eigene Teil-II-Zeile, die
    // Herkunft muss deshalb hier stehen, sonst wäre die Klasse nicht nachprüfbar.
    (BESITZ_HERKUNFT[eig.besitz_quelle] ? `<div class="hist">Eigentümer laut Adressbuch (${BESITZ_HERKUNFT[eig.besitz_quelle]}): ${esc(eig.besitz_spanne)} · ${esc(KATEGORIEN[eig.besitz] || eig.besitz)}</div>` : "") +
    stolpersteineHausHtml(eig, st) + `</div>${reiterHtml}${teile}`;
}

// Personenvorschlag mit Buchteil vorn (B01): „Eigentümer · Hausbes. · Adresse“ — bei H–J sieht man so, woher der Treffer stammt.
export function teilUntertitel(v) { return v.art === "person" && EBENEN[v.teil] ? [EBENEN[v.teil], v.untertitel].filter(Boolean).join(" · ") : v.untertitel; }

export function trefferzeileHtml(t) {
  // t = { adressId, titel, untertitel, stufe, n, eintragId?, teil?, farbe?, mehrfach?, href? } — farbe/mehrfach beim Eigentümer-Vergleich.
  // Mit href ein Link auf genau diese Hausansicht (B59): per Tab erreichbar, teilbar, mit Strg+Klick in neuem Tab; ohne einen Knopf.
  const kennText = t.stufe === "stadtplan" ? "Stadtplan 1935" : t.stufe === "unbekannt" ? "Präzision unbekannt" : "nur Straße";
  const kenn = t.stufe === "haus" ? "" : `<span class="kenn">${kennText}</span>`;
  const punkt = t.farbe && t.nr ? gruppenMarke(t.nr - 1, t.farbe) + " " : t.farbe ? `<span class="punkt" style="background:${esc(t.farbe)}"></span>` : "";
  // Buchteil je Personenzeile (B01): bei H–J stammen die Treffer aus Teil II/III — das soll man der Liste ansehen.
  const teil = EBENEN[t.teil] ? `<span class="buchteil" style="--f:${FARBEN[t.teil]}">${EBENEN[t.teil]}</span>` : "";
  const tag = t.href ? "a" : "button";
  const auf = t.href ? `<a href="${esc(t.href)}"` : `<button type="button"`;
  return `${auf} class="treffer${t.mehrfach ? " mehrfach" : ""}" data-adresse="${esc(t.adressId)}"${t.eintragId ? ` data-eintrag="${esc(t.eintragId)}"` : ""}>` +
    // Leerzeichen zwischen Kennzeichen und Adresse: sonst liest ein Screenreader „EinwohnerAlfredstraße“ als ein Wort (B59).
    `${punkt}<b>${esc(t.titel)}</b>${[teil, kenn].filter(Boolean).join(" ")} <small>${esc(t.untertitel)}</small></${tag}>`;
}
