import { Karte, stadtteilRahmen } from "./karte.js";
import { Lader } from "./daten.js";
import { Sidebar } from "./sidebar.js";
import { vorschlaege, treffer, leerHilfe, strasse as strassenVorschlag, strassenHaeuser } from "./suche.js";
import { liesZustand, schreibeZustand, MAX_VERGLEICH, schluesselliste, startStufe } from "./zustand.js";
import { mehrfachZahl, trefferGeoJson } from "./vergleich.js";
import { popupHtml, esc, heutigeAdresse, gruppenMarke, gewaehltKarteHtml } from "./popup.js";
import { punktLegende, legendeKlappen, LEGENDE_GERUEST } from "./legende.js";
import { hell } from "./kontur.js";
import { steuerungHtml, abweichend } from "./steuerung.js";
import { dekodiereOderNull } from "./ansicht.js";
import { ladeEbenen, werteJeEinheit } from "./daten_ebenen.js";
import { ansichtTitel, werteFarben, legendeFuer } from "./ansicht_farben.js";
import { FARBEN, PLAN_FREIGEGEBEN, STILE, BLATT_MEDIA, ADRESSEN_VOLL_AB } from "./konfig.js";
import { ladeThema, themenListe, themaQuelleFuer } from "./themen.js";
import { csvAusTreffern, herunterladen, dateiname, exportFortschritt, TRENNER, ID_PRAEFIX } from "./exportcsv.js";
import { gefiltert, PRAEZ_TEXT } from "./trefferfilter.js";
import { sortiereNachHausnummer, zerlegeAdresse, strassenKandidaten, strassenPool, findeHausnummer } from "./strassenwahl.js";
import { stufenHoehen } from "./blatt.js";
import { ladeText, fehlerText, PLAN_LADETEXT, Kartenmeldungen, Ansage } from "./meldungen.js";
import { vorschlagAnsage } from "./combobox.js";
import { themaKlasse } from "./themaklasse.js";

const lader = new Lader();
// PLAN_FREIGEGEBEN sperrt die Stadtplan-1935-Ebene hart, auch gegen einen ?plan=1-Link (C1); seit der
// Genehmigung der Stadt Essen (2026-10-07) steht sie auf true, der Schalter bleibt als Notbremse.
function gateZustand(z) { return PLAN_FREIGEGEBEN ? z : { ...z, plan: 0 }; }

// Grundkartenwahl in localStorage merken (Spec §4); localStorage kann in Privatmodus/mit
// blockiertem Speicher werfen — nie die Seite deswegen scheitern lassen (I5).
const KARTE_SPEICHER = "essen1936.karte";
function liesKarteSpeicher() {
  try {
    const v = localStorage.getItem(KARTE_SPEICHER);
    return v === "positron" || v === "liberty" ? v : null;
  } catch { return null; }
}
function schreibeKarteSpeicher(v) {
  try { localStorage.setItem(KARTE_SPEICHER, v); } catch { /* ignorieren */ }
}

let zustand = gateZustand(liesZustand(location.search));
// Nur ohne karte= in der URL auf den gespeicherten Wert zurückgreifen — ein expliziter Link/Reload
// mit karte= soll immer Vorrang vor localStorage haben.
if (!new URLSearchParams(location.search).has("karte")) {
  const gespeichert = liesKarteSpeicher();
  if (gespeichert) zustand = { ...zustand, karte: gespeichert };
}
let ergebnis = null;              // aktuelle Treffermenge
let auswahl = null;               // { art, ... } der Suche
let themaAktiv = null;            // aktives Thema mit farbregel und ebenen
let ansichtAktiv = null;          // normalisierte Ansicht (Spec §8) oder null
let ansichtWerte = [];            // Werte je Einheit der aktiven Ansicht
let ebenenVersprechen = null;     // ladeEbenen() nur einmal je Seite
let ebenenDaten = null;           // aufgelöste Ebenendaten (für Kennzahlen der Legende)
let ansichtFehler = false;        // ?ansicht= war nicht lesbar
const eigCache = new Map();       // adressId → Punkteigenschaften (aus Kacheln oder Adressscherbe)
const mobil = () => matchMedia(BLATT_MEDIA).matches;   // Blatt statt Sidebar (B52, B53)
// Von Sidebar (Laptop) bzw. Blatt (Handy) verdeckter Kartenrand in px, damit Einpassen und Hinfliegen in der sichtbaren
// Fläche landen (B20/B40). Blatthöhen wie in stil.css (.sidebar[data-stufe]); die Stufe wird übergeben, weil sie oft erst
// gleich danach gesetzt wird und die Höhe per CSS-Übergang wächst.
function kartenRand(stufe = sidebar.el.dataset.stufe) {
  if (!mobil()) return { left: sidebar.el.getBoundingClientRect().width };
  return { bottom: stufenHoehen(innerHeight)[stufe] || 0 };
}

// Sichtbare Kartenfläche für das Popup (B55, B57): ohne Blatt (Handy) bzw. Sidebar, unter der Logozeile; Hindernisse sind die
// Knopfspalte rechts (Zoom, Standort, Kartenebenen, Legende, 1935), Attribution/Maßstab oben links am Handy und Attribution,
// Maßstab und Legende am unteren Rand neben der Sidebar.
function freieFlaeche() {
  const rect = (e) => { const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, w: b.width }; };
  const sb = rect(sidebar.el), kopf = rect(document.querySelector(".kartenkopf"));
  const frei = { left: 8, top: kopf.bottom + 6, right: innerWidth - 8, bottom: innerHeight - 8 };
  if (mobil()) frei.bottom = sb.top - 8; else frei.left = sb.right + 8;
  const sichtbar = (sel) => [...document.querySelectorAll(sel)].map(rect).filter((b) => b.w);
  return { frei, hindernisse: { rechts: sichtbar(".maplibregl-ctrl-top-right .maplibregl-ctrl, #steuerung > button"), oben: sichtbar(".maplibregl-ctrl-top-left .maplibregl-ctrl"),
    unten: sichtbar(".maplibregl-ctrl-bottom-right .maplibregl-ctrl, .maplibregl-ctrl-bottom-left .maplibregl-ctrl, #legende") } };
}

// Statusregion für Screenreader (B61). Fehlt das Element (altes karte.html aus dem Browser-Cache), wird es angelegt.
const ansage = new Ansage(document.getElementById("ansage") || (() => {
  const el = Object.assign(document.createElement("div"), { id: "ansage", className: "sr-only" });
  el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite"); el.setAttribute("aria-atomic", "true");
  return document.body.appendChild(el);
})());

// Legende mit Kopfzeile „Legende“ zum Einklappen am Laptop (Nachtrag B29); am Handy öffnet der Knopf „≡“ sie (zeichneSteuerung).
// Offen bzw. zu gilt bis zum Neuladen. Fehlt das Gerüst (altes karte.html aus dem Browser-Cache), wird es hier gebaut.
const legendeEl = document.getElementById("legende");
if (!legendeEl.querySelector("#legende-inhalt")) legendeEl.innerHTML = LEGENDE_GERUEST;
const legendeOffen = { laptop: true, handy: false };
legendeEl.querySelector("[data-legende-kopf]").addEventListener("click", (ev) => {
  legendeOffen.laptop = legendeKlappen(legendeEl, ev.currentTarget, "laptop", !legendeOffen.laptop);
});

// Kurzer Hinweis über der Karte (B22), verschwindet nach 6 s; vorgelesen über die Statusregion (B61).
function zeigeKartenhinweis(text) {
  let el = document.getElementById("kartenhinweis");
  if (!el) { el = Object.assign(document.createElement("div"), { id: "kartenhinweis", className: "kartenhinweis" }); document.body.appendChild(el); }
  el.textContent = text; el.hidden = false;
  ansage.sage(text);
  clearTimeout(el._zeit); el._zeit = setTimeout(() => { el.hidden = true; }, 6000);
}

// Rückmeldungen über der Karte (B17, B26, B32). Fehlt das Element (altes karte.html aus dem Browser-Cache), wird es angelegt.
const meldungen = new Kartenmeldungen(document.getElementById("kartenmeldungen") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "kartenmeldungen", className: "kartenmeldungen", hidden: true })));
let planFehler = false;   // Stadtplan 1935 lädt nicht (B26): Zeile am Regler
// Ausfall einer Kartenquelle (B26) bzw. der Grundkarte (B17): je Quelle ein Hinweis, der stehen bleibt, bis man ihn schließt.
function quellenFehler(quelle, { ersatz = false } = {}) {
  if (quelle === "stadtplan") { if (!planFehler) { planFehler = true; zeichneSteuerung(); } }
  if (quelle === "grundkarte" && meldungen.hat("grundkarte") && !ersatz) return;   // Ersatzstil-Hinweis nicht durch den schwächeren ersetzen
  meldungen.zeige(quelle, fehlerText(quelle, { ersatz, thema: themaAktiv && themaAktiv.titel }),
    quelle === "grundkarte" && ersatz ? { aktion: { text: "erneut versuchen", fn: () => karte.setzeStil(zustand.karte) } } : {});
}
// Ladehinweis der Themenpunkte (B32): erst nach 300 ms, damit ein schneller Wechsel nicht flackert.
let themaLadeZeit = null;
function themaLaden(an) {
  clearTimeout(themaLadeZeit);
  if (!an) { meldungen.entferne("thema-laden"); zeichneLegende(); return; }   // Themenkacheln da: Ausdünnungszeile prüfen (B24)
  themaLadeZeit = setTimeout(() => meldungen.zeige("thema-laden", `Punkte des Themas${themaAktiv ? ` „${themaAktiv.titel}“` : ""} werden geladen …`, { art: "laden" }), 300);
}

// Ladeanzeige des Stadtplans 1935 (Ü14): Der Dienst der Stadt Essen antwortet langsam, ohne Rückmeldung sähe das nach einem
// Fehler aus. Erst nach 400 ms, damit Kacheln aus dem Zwischenspeicher nicht flackern. Ring am Schalter „1935“ und Zeile am
// Regler bei jedem Laden; die Zeile über der Karte nur beim ersten Laden nach dem Einschalten (erst), nicht bei jedem Verschieben.
let planLaedt = false, planLadeZeit = null;
function planLaden(an, erst) {
  clearTimeout(planLadeZeit);
  if (!an) { meldungen.entferne("stadtplan-laden"); if (planLaedt) { planLaedt = false; zeichneSteuerung(); } return; }
  planLadeZeit = setTimeout(() => {
    planLaedt = true; zeichneSteuerung();
    if (erst) meldungen.zeige("stadtplan-laden", PLAN_LADETEXT, { art: "laden" });
  }, 400);
}

// Zeigt einen kurzen Hinweis statt einer hängenden UI, wenn ein Ladepfad scheitert (Task 9-Review).
function fehlerHinweis(fehler, kontext) {
  console.error(kontext, fehler);
  const text = "Daten konnten nicht geladen werden. Bitte erneut versuchen.";
  document.getElementById("inhalt").innerHTML = `<div class="hinweis warn">${text}</div>`;
  ansage.sage(text);   // B61
}

const sidebar = new Sidebar(document.getElementById("sidebar"), lader, {
  onZustand: (patch) => setzeZustand(patch, false),
  onHausWaehlen: (id) => oeffneHaus(id, null),
  onEintragWaehlen: (eid, id) => oeffneHaus(id, eid),
  onVorschlag: (v) => waehleVorschlag(v),
  onSuche: (q) => { sidebar.suche.value = q; document.getElementById("suche-leeren").hidden = !q; sucheAusText(q); },
  onAlleVorschlaege: (art) => alleVorschlaege(art),
  onZurueck: () => zurueck(),
  onExport: (art) => exportiere(art),
  onVergleich: (s, umschalten) => vergleichWaehlen(s, umschalten),
  onKlassen: (klassen) => setzeZustand({ klassen }, false),
  onStufeVomNutzer: () => { stufeVomNutzer = true; },   // Griff getippt, gezogen oder per Taste (B49, B58)
  onAnsage: (text, opt) => ansage.sage(text, opt),     // Statusregion (B61)
  onVorschlaegeZu: () => verwirfVorschlaege(),          // Tab aus dem Suchfeld (Combobox, B59)
  onStapel: (id) => zeigeStapel(id),                    // „Alle als Liste ›“ in der Hausansicht (B16)
});
// Debughilfe für Sichtprüfungen (Playwright): ?debug=1 legt die Karte auf window.
const karte = new Karte("karte", zustand, {
  onKlick: (id, lngLat) => klickPunkt(id, lngLat),
  onBewegt: (z, c) => { setzeZustand({ z, c }, false, true); if (legendeSchluessel !== auswahlSchluessel()) zeichneLegende(); },
  onHover: () => {},
  onStandortAusserhalb: () => zeigeKartenhinweis("Dein Standort liegt außerhalb Essens. Die Karte bleibt beim bisherigen Ausschnitt."),
  freieFlaeche: () => freieFlaeche(),
  onQuellenFehler: (q, info) => quellenFehler(q, info),
  onGrundkarte: (ok) => { if (ok) meldungen.entferne("grundkarte"); else quellenFehler("grundkarte", { ersatz: true }); },
  onThemaLaden: (an) => themaLaden(an),
  onPlanLaden: (an, erst) => planLaden(an, erst),
});
if (new URLSearchParams(location.search).has("debug")) window.__karte = karte;

// Punkteigenschaften einer Adresse: zuerst der Speicher, dann die geladenen Kartenkacheln (schnell,
// aber nur im aktuellen Viewport vorhanden), sonst die Adressscherbe (immer vollständig, aber ein
// Ladevorgang). Die Eigenschaften sind pro Build unveränderlich — der Speicher wird nie geleert.
async function eigVon(id) {
  if (eigCache.has(id)) return eigCache.get(id);
  const f = karte.map.querySourceFeatures("adressen", { sourceLayer: "adressen", filter: ["==", ["get", "id"], id] });
  if (f.length) { eigCache.set(id, f[0].properties); return f[0].properties; }
  const e = await lader.adresse(id);
  eigCache.set(id, e);
  return e;
}

// Vergleich (Spec Themenbaum §3): Schlüssel anhängen, bei umschalten=true einen gewählten entfernen; höchstens MAX_VERGLEICH.
function vergleichWaehlen(s, umschalten) {
  const alt = zustand.vergleich;
  let neu;
  if (alt.includes(s)) { if (!umschalten) return; neu = alt.filter((x) => x !== s); }
  else if (alt.length >= MAX_VERGLEICH) { sidebar.zeigeHinweis(`Höchstens ${MAX_VERGLEICH} Gruppen gleichzeitig.`); return; }
  else neu = [...alt, s];
  sidebar.setzeVorschlaege(null);
  setzeZustand({ vergleich: neu, q: "", beruf: "", id: "" }, true);
}

// Themenklasse des Hauses für Popup und Hausansicht (B39) — nur, solange die Karte Themenfarben zeigt: während einer Suche
// ruhen sie (alle Häuser grau, B43), dann nennt die Zeile keine Farbe, die man nicht sieht.
function klasseFuer(eig, eintraege) {
  if (!themaAktiv || (ergebnis && ergebnis.adressIds && ergebnis.adressIds.length)) return null;
  return themaKlasse(themaAktiv, eig, eintraege, zustand.klassen);
}

// Titel des Vergleichsknopfs in Popup und Hausansicht.
function knopfTitel(s) {
  if (zustand.vergleich.includes(s)) return "bereits im Vergleich";
  return zustand.vergleich.length ? "zum Vergleich hinzufügen" : "alle Häuser dieser Gruppe";
}

// Verlaufseinträge tragen { _tiefe, _popup } (B65, B69): _tiefe zählt die eigenen Einträge seit dem Laden der Seite — „‹ zurück“
// geht nur dann im Verlauf zurück, sonst (Link von außen, Startseiten-Vorschlag) zur Liste bzw. Karte. _popup markiert den
// Eintrag eines offenen Popups: Browser-Zurück schließt dann das Popup; ein Schritt aus dem Popup heraus (Haus im Detail,
// Vergleich) ersetzt diesen Eintrag, statt einen weiteren anzulegen.
function verlauf() { return history.state || {}; }
function schreibeUrl(push) {
  const q = schreibeZustand(zustand);
  const url = location.pathname + (q ? "?" + q : "");
  const alt = verlauf(); const tiefe = alt._tiefe || 0;
  if (push && !alt._popup) history.pushState({ _tiefe: tiefe + 1 }, "", url);
  else if (push) { popupEintrag = false; history.replaceState({ _tiefe: tiefe }, "", url); }
  else history.replaceState({ _tiefe: tiefe, ...(alt._popup ? { _popup: true } : {}) }, "", url);
}
let popupEintrag = false;      // der oberste Verlaufseintrag gehört zum offenen Popup (B69)
let eigenesZurueck = false;    // history.back() nach dem Schließen des Popups: das folgende popstate nur zum Abgleich der URL

const NUR_KARTENBILD = new Set(["karte", "plan", "zechen"]);
async function setzeZustand(patch, push, nurKarte = false) {
  const alt = zustand;
  zustand = { ...zustand, ...patch, vergleich: schluesselliste(patch.vergleich === undefined ? zustand.vergleich : patch.vergleich) };   // kein Aufrufer kann einen String einschleusen
  // Eine neue Suche (q, Beruf, Vergleich) ersetzt die Liste eines Kartenpunkts (B16); die Hausansicht (nur id) behält sie.
  if (patch.stapel === undefined && (patch.q !== undefined || patch.beruf !== undefined || patch.vergleich !== undefined)) zustand = { ...zustand, stapel: "" };
  // Themenwechsel nimmt klassen= nicht mit (Review 2026-09-29): die Klassen des alten Themas passen nicht zum neuen.
  if (patch.thema !== undefined && patch.thema !== alt.thema && patch.klassen === undefined) zustand = { ...zustand, klassen: "", vorschlaege: "" };
  schreibeUrl(push);
  if (nurKarte) return;
  // setzeStil() kann bei schnell aufeinanderfolgenden Wechseln nie auflösen (Karte meldet den
  // veralteten Warter ab, ohne ihn aufzulösen) — daher nicht awaiten, sonst hängt setzeZustand.
  // Die Karte wendet Filter/Plan/Zechen/Treffer/Auswahl in ebenenAufsetzen() selbst wieder an.
  if (alt.karte !== zustand.karte) { karte.setzeStil(zustand.karte); schreibeKarteSpeicher(zustand.karte); }
  if (alt.stadtteil !== zustand.stadtteil) passeStadtteilEin();   // B23: Karte folgt der Stadtteilwahl
  if (alt.thema !== zustand.thema) {
    await wendeThemaAn();
    ansage.sage(themaAktiv ? `Thema „${themaAktiv.titel}“ eingeschaltet.` : "Thema verlassen.", { art: "thema" });   // B61
  }
  else if ((alt.klassen !== zustand.klassen || alt.vorschlaege !== zustand.vorschlaege) && zustand.thema) {
    // Nur die Schalter: Farbregel neu, Kästchen im Baum nachziehen — kein Neuaufbau von Liste und Themenquelle.
    themaAktiv = await ladeThema(lader, zustand.thema, zustand.klassen, zustand.vorschlaege);
    karte.setzeFarbe(themaAktiv ? themaAktiv.farbregel : null);
    sidebar.setzeKlassen(zustand.klassen, zustand.vorschlaege);
  }
  if (alt.ansicht !== zustand.ansicht) await wendeAnsichtAn();
  // Bei einem Stilwechsel legt ebenenAufsetzen() die Ebenen erst neu an (asynchron, nicht
  // awaitet); ein sofortiger setzeFilter/setzePlan/setzeZechen hier würde noch auf die alten,
  // gerade abgebauten Layer zielen ("Cannot filter non-existing layer"). Nur anwenden, wenn sich
  // der Kartenstil in diesem Aufruf nicht geändert hat.
  if (alt.karte === zustand.karte) {
    // Ebenenwechsel bei aktivem Thema: Themenquelle nur, solange die Ebenen zu den Kacheln passen (Review 2026-09-29).
    if (alt.ebene !== zustand.ebene && themaAktiv) karte.setzeThemaQuelle(themaQuelleFuer(themaAktiv, zustand.ebene));
    karte.setzeFilter(zustand);
    karte.setzePlan(zustand.plan); karte.setzeZechen(zustand.zechen);
  }
  // Nur das Kartenbild geändert (Grundkarte, Stadtplan 1935, Zechen): die Seitenleiste bleibt, wie sie ist — sonst
  // ersetzte zeigeInhalt() eine offene Hausansicht durch Liste oder Startansicht (Sichtprüfung Christos 2026-12-10).
  if (Object.keys(patch).every((k) => NUR_KARTENBILD.has(k))) { zeichneSteuerung(); zeichneLegende(); return; }
  if (alt.beruf !== zustand.beruf || alt.vergleich.join("|") !== zustand.vergleich.join("|")) {
    auswahl = zustand.beruf ? { art: "beruf", beruf: zustand.beruf } : zustand.vergleich.length ? { art: "vergleich", schluessel: zustand.vergleich } : null;
    // Aus dem Themenbaum gewählt setzt nur den Zustand, nicht das Suchfeld — sucheAusfuehren() trägt bei genau
    // einer Gruppe deren Namen ein; sonst bleibt das Feld leer, „Suche leeren“ folgt dem Feld.
    if (!zustand.beruf && !zustand.q) sidebar.suche.value = "";
    document.getElementById("suche-leeren").hidden = !sidebar.suche.value;
    await sucheAusfuehren();
  }
  else if (!(zustand.id && hausNeuZeichnen())) await zeigeInhalt();   // offene Hausansicht bleibt (Buchteile, Thema, Stadtteil)
  zeichneSteuerung(); zeichneLegende();
}

// Offene Hausansicht neu zeichnen, ohne die Karte zu bewegen (2026-12-10): Buchteile, Thema oder Stadtteil gewechselt — die
// Themenklasse des Hauses und der Startreiter können sich ändern, das Haus und der gewählte Eintrag bleiben. false, wenn
// die Seitenleiste gerade kein Haus der URL zeigt (dann zeichnet zeigeInhalt wie bisher).
function hausNeuZeichnen() {
  const h = sidebar._haus;
  const [aid, eid] = (zustand.id.startsWith(ID_PRAEFIX) ? zustand.id.slice(ID_PRAEFIX.length) : zustand.id).split(".");
  if (!h || !h.eig || h.eig.id !== aid || !sidebar.inhalt.querySelector(".haus-kopf")) return false;
  sidebar.zeigeHaus(h.eig, h.eintraege, eid || null, h.faksimile, zustand.ebene, ergebnis && ergebnis.gruppen,
    klasseFuer(h.eig, h.eintraege), false, h.stapel, h.steine);
  return true;
}

// Karte auf den gewählten Stadtteil einpassen, bei „alle Stadtteile“ auf die ganze Stadt (B23). Die Grenzen liegen in
// stadtteile.geojson (Eigenschaft id = Name wie in der Auswahlliste); ein Ladefehler lässt die Karte stehen.
async function passeStadtteilEin() {
  try {
    const rahmen = stadtteilRahmen(await lader.stadtteilePolygone(), zustand.stadtteil);
    karte.passeRahmen(rahmen, kartenRand());
  } catch (fehler) {
    console.error("Stadtteilgrenzen nicht geladen", fehler);
  }
}

async function wendeThemaAn() {
  const t = zustand.thema ? await ladeThema(lader, zustand.thema, zustand.klassen, zustand.vorschlaege) : null;
  themaAktiv = t;
  // klassen gehört nur zu einem Thema mit Schaltern; sonst klebte der Parameter an der URL.
  if (!(t && t.schalter) && zustand.klassen) zustand = { ...zustand, klassen: "" };
  // vorschlaege ebenso nur zu einem Thema mit Vorschlagsschalter (B35); ohne ihn filtert vorschlagFilter ohnehin nichts.
  if (!(t && t.vorschlag) && zustand.vorschlaege) zustand = { ...zustand, vorschlaege: "" };
  sidebar.zeigeThema(t, t && t.baum ? await lader.themaListe(t.id) : null, zustand.vergleich, FARBEN.gruppen, zustand.klassen, zustand.vorschlaege);
  karte.setzeFarbe(t ? t.farbregel : null);
  if (t && t.ebenen) zustand = { ...zustand, ebene: t.ebenen };
  karte.setzeThemaQuelle(themaQuelleFuer(t, zustand.ebene));   // feine Punkte aus der Kacheldatei des Themas (Spec Themenkacheln §3)
  if (t && t.zusatz && t.zusatz.zechen && !zustand.zechen) zustand = { ...zustand, zechen: 1 };
  if (t && t.ebenen) zustand = { ...zustand, ebene: t.ebenen };
  schreibeUrl(false);   // vom Thema erzwungene Ebenen/Zechen auch in der URL abbilden
  if (t && mobil() && sidebar.el.dataset.stufe === "griff") sidebar.setzeStufe("halb");
}

// Eine Ansicht aus der URL auf Karte, Sidebar und Legende legen (Spec §8). Die Ebenendaten
// (Kennzahlen je Straße/Stadtteil/Hexfeld) werden nur geladen, wenn wirklich eine Ansicht aktiv ist.
async function wendeAnsichtAn() {
  ansichtFehler = false;
  if (!zustand.ansicht) {
    ansichtAktiv = null; ansichtWerte = [];
    karte.setzeAnsicht(null, null); sidebar.zeigeAnsicht(null);
    return;
  }
  // Ein unlesbarer Parameter wird nicht stillschweigend zur Standardansicht: das wäre eine Karte,
  // die etwas anderes zeigt als der Link verspricht.
  const a = dekodiereOderNull(zustand.ansicht);
  if (!a) {
    ansichtFehler = true; ansichtAktiv = null; ansichtWerte = [];
    karte.setzeAnsicht(null, null); sidebar.zeigeAnsicht(null, "", true);
    return;
  }
  try {
    if (!ebenenVersprechen) ebenenVersprechen = ladeEbenen(lader);
    const ebenen = await ebenenVersprechen;
    ebenenDaten = ebenen;
    ansichtAktiv = a;
    ansichtWerte = werteJeEinheit(a, ebenen);
    karte.setzeAnsicht(a, werteFarben(ansichtWerte, a));
    sidebar.zeigeAnsicht(a, zustand.ansicht);
  } catch (fehler) {
    // Eine kaputte Ansicht darf die Kartenseite nicht lahmlegen — Karte bleibt ohne Einfärbung.
    console.error("Ansicht konnte nicht angewendet werden", fehler);
    ansichtAktiv = null; ansichtWerte = [];
    karte.setzeAnsicht(null, null); sidebar.zeigeAnsicht(null);
  }
}

// Neuzeichnen ohne neue Suche (Filter, Buchteile, Thema): der Statussatz nur, wenn sich die Zahlen geändert haben (B61).
async function zeigeInhalt() {
  if (auswahl && auswahl.art === "wahl") ansage.sage(sidebar.zeigeStrassenwahl(zustand, auswahl), { art: "treffer", nurNeu: true });
  else if (ergebnis) ansage.sage(sidebar.zeigeTreffer(zustand, ergebnis, ergebnis.eig || await eigMap(ergebnis.adressIds), zustand.q), { art: "treffer", nurNeu: true });
  else sidebar.zeigeSuche(zustand);
}

// Kurzindex (Spec 2026-09-29 §2): Adresse, Stadtteil, Koordinaten für Liste, Leiste und Einpassen — kein
// Nachladen fetter Adressscherben, keine Kachelabfrage je Haus.
async function eigMap(ids) { return lader.adressenKurz(ids); }
// Orte der Treffer für Liste, Karte und Einpassen (B64): bei der Personensuche aus den Ortsscherben ihrer Namensanfänge (eine
// häufige Namenssuche lud sonst den ganzen Kurzindex), sonst aus dem Kurzindex; extra = weitere IDs (Hinweiszeilen, B03).
async function trefferOrte(e, extra = []) {
  if (e.personen && e.praefixe && e.praefixe.length) return lader.orte(e.praefixe, e.adressIds);
  return eigMap(extra.length ? [...new Set([...e.adressIds, ...extra])] : e.adressIds);
}

// einpassen=false: Karte bleibt im Ausschnitt (geteilter Link mit z/c, B67).
async function sucheAusfuehren(einpassen = true) {
  try {
    karte.schliessePopup();   // das Popup gehört zur vorigen Suche (B19); gilt auch für „Suche leeren“
    sidebar.markiereVergleich(zustand.vergleich, FARBEN.gruppen);
    if (!auswahl || auswahl.art === "wahl") { ergebnis = null; karte.setzeTreffer(null); await zeigeInhalt(); zeichneLegende(); return; }   // wahl: B10
    sidebar.zeigeLaden(ladeText(auswahl));   // B32: sofort Rückmeldung statt des alten Inhalts (Starttext), bis die Liste steht
    ergebnis = await treffer(auswahl, lader);
    // 0 Personentreffer (B07, B08): ähnliche Schreibweisen, Einzelwörter und Einträge anderer Art suchen.
    if (ergebnis.personen && !ergebnis.personen.length) ergebnis.leer = await leerHilfe(auswahl.q, lader).catch(() => null);
    // Faksimile-Tabelle für den Link im H–J-Hinweis (B73); fehlt sie, steht der Hinweis ohne Link.
    if (ergebnis.hinweisHJ && sidebar.faksimile === undefined) sidebar.faksimile = await lader.faksimile().catch(() => null);
    if (ergebnis.gruppen && ergebnis.gruppen.length === 1 && !zustand.q) { sidebar.suche.value = ergebnis.gruppen[0].name; document.getElementById("suche-leeren").hidden = false; }
    // Kurzindex auch für die Zeilen im Hinweis der Hausnummernsuche (B03), die in einer anderen Schreibung der Straße liegen können
    const eig = await trefferOrte(ergebnis, (ergebnis.vorab && ergebnis.vorab.ids) || []);
    ergebnis.eig = eig;   // zeigeInhalt (Filterwechsel) zeichnet die Liste ohne erneutes Laden
    if (auswahl.art === "strasse" || auswahl.art === "haeuser") ergebnis.adressIds = sortiereNachHausnummer(ergebnis.adressIds, eig, auswahl.artName || "heute");   // B11
    karte.setzeTreffer(ergebnis.adressIds, ergebnis.gruppen, trefferGeoJson(ergebnis.adressIds, ergebnis.zaehler, ergebnis.gruppen, eig));
    const koordinaten = new Map([...eig.values()].map((e) => [e.id, [e.lon, e.lat]]));
    sidebar.setzeStufe("halb");
    if (einpassen && ergebnis.adressIds.length) karte.passeEin(ergebnis.adressIds, koordinaten, kartenRand("halb"));
    ansage.sage(sidebar.zeigeTreffer(zustand, ergebnis, eig, zustand.q), { art: "treffer" });   // B61: nach jeder Suche
    zeichneLegende();
  } catch (fehler) {
    fehlerHinweis(fehler, "Suche fehlgeschlagen");
  }
}

async function waehleVorschlag(v) {
  verwirfVorschlaege();
  karte.schliessePopup();   // B19: auch Person/Firma öffnen ein neues Haus, das alte Popup ist veraltet
  sidebar.suche.value = v.text;
  if (v.art === "person" || v.art === "firma") { setzeZustand({ q: v.text, id: v.adressId, vergleich: [], beruf: "" }, true, true); return oeffneHaus(v.adressId, v.eintragId); }
  if (v.art === "beruf") return setzeZustand({ q: "", vergleich: [], beruf: v.beruf }, true);
  if (v.art === "eigentuemer") return vergleichWaehlen(`eig:${v.name}`, false);
  if (v.art === "ohdab") return vergleichWaehlen(`norm:${v.ohdab}`, false);
  if (v.art === "rubrik") return vergleichWaehlen(`rub:${v.name}`, false);
  // v.art === "strasse": v trägt bereits name/artName/ort/schluessel, treffer() lädt die IDs selbst. Mit Hausnummer (B03) sucht
  // der Vorschlag das Haus in dieser Straße. q mit Stadtteil („Name (Ort)“, B10): Neuladen und Zurück treffen dieselbe Straße,
  // statt zwischen gleichnamigen Straßen neu zu wählen; loeseText() liest den Klammerzusatz.
  if (v.nr) return sucheAusText(v.text);
  auswahl = { ...v, vorab: null };
  setzeZustand({ q: v.text, id: "", vergleich: [], beruf: "" }, true, true);
  await sucheAusfuehren();
}

// "alle n anzeigen" unter einer Vorschlagsgruppe (Spec §6): bei Personen die volle Personensuche
// starten, bei Straßen/Firmen/Berufen stattdessen die Gruppe selbst ungekürzt nachladen.
async function alleVorschlaege(art) {
  const q = sidebar.suche.value;
  if (art === "personen") { sidebar.setzeVorschlaege(null); return sucheAusText(q); }
  try {
    sidebar.setzeVorschlaege(await vorschlaege(q, lader, { [art]: true }));
  } catch (fehler) {
    fehlerHinweis(fehler, "Vorschläge fehlgeschlagen");
  }
}

// q ohne Vorschlagsauswahl (Enter im Suchfeld, q= aus der URL, Reload/Zurück/Vor) → { auswahl, haus? }:
//  - Straßenname (auch „Name (Ort)“, „str“ = „straße“): eine passende Straße → ihre Liste; mehrere Stadtteile oder Schreibungen →
//    Auswahl (art "wahl") statt stiller Entscheidung (B10);
//  - Straße mit Hausnummer (B03): genau ein Haus → Straßenliste und Hausansicht (haus); mehrere → diese Häuser zur Wahl;
//    keins → Straßenliste bzw. Auswahl mit Hinweis und den nächsten Nummern;
//  - sonst Personensuche.
const auswahlAus = (s) => ({ art: "strasse", name: s.name, artName: s.art, ort: s.ort, zeilen: s.zeilen });
const strassenText = (s) => `${s.name} (${s.ort})`;
async function loeseText(q) {
  const strassen = await lader.strassen();
  const a = zerlegeAdresse(q);
  const kand = strassenKandidaten(a.voll, a.ort, strassen);
  if (kand.length === 1) return { auswahl: auswahlAus(kand[0]) };
  if (kand.length > 1) return { auswahl: { art: "wahl", q, kand: kand.map((s) => strassenVorschlag(s)), text: `„${q}“ gibt es in mehreren Stadtteilen oder Schreibweisen. Bitte wählen:` } };
  if (a.nr) {
    const pool = strassenPool(a.name, a.ort, strassen);
    if (pool.length) return loeseHausnummer(q, a, pool, strassenKandidaten(a.name, a.ort, strassen));
  }
  return { auswahl: { art: "person", q } };
}

async function loeseHausnummer(q, a, pool, kand) {
  const je = await Promise.all(pool.map((s) => strassenHaeuser(s, lader)));
  const eig = await lader.adressenKurz([...new Set(je.flatMap((m) => [...m.keys()]))]);
  const { treffer: gefunden, naechste } = findeHausnummer(pool, je.map((m) => [...m.keys()]), eig, a.nr);
  const zahl = (id) => { const m = je.find((x) => x.has(id)); return m && m.jeHaus ? m.get(id) : null; };
  if (gefunden.length === 1) {
    // Straße hinter der Hausansicht: die Zeile mit dem Haus, heutiger Name bevorzugt
    const i = pool.map((_, j) => j).filter((j) => je[j].has(gefunden[0])).sort((x, y) => (pool[x].art === "heute" ? 0 : 1) - (pool[y].art === "heute" ? 0 : 1))[0];
    return { auswahl: auswahlAus(pool[i]), haus: gefunden[0] };
  }
  if (gefunden.length > 1) {
    // Meist dasselbe Haus: das Adressbuch schreibt die Straße verschieden („Alfredstr. 48“, „Alfredstraße 48“), jede Schreibung ist im
    // Datenpaket eine eigene Adresse mit eigenen Einträgen. Das sagen, statt die Adressen zusammenzulegen.
    const heute = [...new Set(gefunden.map((id) => heutigeAdresse(eig.get(id))))];
    const schreibungen = gefunden.map((id) => eig.get(id).historisch).join(", ");
    const text = heute.length === 1
      ? `Das Adressbuch führt „${heute[0]}“ unter ${gefunden.length} Schreibweisen (${schreibungen}); jede ist hier eine eigene Adresse mit eigenen Einträgen. Bitte wählen.`
      : `Zu „${q}“ passen ${gefunden.length} Adressen des Adressbuchs (${schreibungen}). Bitte wählen.`;
    return { auswahl: { art: "haeuser", q, haeuser: gefunden.map((id) => [id, zahl(id)]), vorab: { text } } };
  }
  const text = `Hausnummer ${a.nr} steht unter „${a.name}“ nicht im Adressbuch.${naechste.length ? " Nächste Nummern:" : ""}`;
  if (kand.length === 1) return { auswahl: { ...auswahlAus(kand[0]), vorab: { text, ids: naechste } } };
  return { auswahl: { art: "wahl", q, name: a.name, nr: a.nr, kand: kand.map((s) => strassenVorschlag(s, a.nr)),
    text: `Hausnummer ${a.nr} steht unter „${a.name}“ in keinem Stadtteil im Adressbuch. Bitte den Stadtteil wählen; die Straßenliste nennt dann die nächsten Nummern:` } };
}

async function sucheAusText(q) {
  let r;
  try { r = await loeseText(q); }
  catch (fehler) { return fehlerHinweis(fehler, "Straßenindex nicht geladen"); }   // offline: Meldung statt stillem Abbruch (B13)
  auswahl = r.auswahl;
  const text = r.haus ? strassenText(auswahl) : q;
  if (r.haus) sidebar.suche.value = text;
  setzeZustand({ q: text, id: "", beruf: "", vergleich: [] }, true, true);
  await sucheAusfuehren();
  if (r.haus) await oeffneHaus(r.haus, null);
}

// push=false beim Start aus der URL (B65): die Adresse steht schon im Link; ein zweiter, gleicher Eintrag wäre eine Zurück-Falle.
async function oeffneHaus(id, eintragId, push = true) {
  try {
    id = await lader.hausId(id);   // alte Adress-ID eines zusammengeführten Hauses → Haus (B37)
    const eigP = eigVon(id);
    // Adresse ohne verortbare Hausnummer (B16): wie viele Adressen auf demselben Punkt liegen; ein Ladefehler lässt den Satz weg.
    const stapelP = eigP.then((x) => (x && x.stufe && x.stufe !== "haus" ? lader.stapel(id) : null)).catch(() => null);
    const [eig, eintraege, stapel] = await Promise.all([eigP, lader.scherbe(id), stapelP]);
    if (!eintraege) return;
    const e = eig || { id, stufe: "unbekannt", historisch: "", strasse_heute: "", hausnr: "", stadtteil: "", n_I: 0, n_II: 0, n_III: 0 };
    // id in der URL: Adress-ID, bei hervorgehobenem Eintrag "adressId.eintragId"
    setzeZustand({ id: eintragId ? `${id}.${eintragId}` : id }, push, true);
    // Gewählter Eintrag (2026-12-10, Variante A): Ring in der Farbe seines Teils, am Punkt ein Kärtchen wie auf der Startseite.
    const gewaehlt = eintragId ? eintraege.find((x) => x.id === eintragId) : null;
    karte.setzeAuswahl(id, gewaehlt ? FARBEN[gewaehlt.teil] : null);
    // Kachel-Position bevorzugt (Kachel bereits geladen); außerhalb des Viewports (Kachel nicht
    // geladen) liefert die Adressscherbe lat/lon als Fallback (Task 13-Review).
    const pos = karte.position(id) || (eig && eig.lon != null && eig.lat != null ? [eig.lon, eig.lat] : null);
    if (pos) karte.fliegeZu(pos, 16, kartenRand("halb"));   // Hausansicht öffnet in „halb“ (B40)
    if (mobil()) karte.schliessePopup();   // am Handy läge das Popup sonst halb hinter dem Blatt über dem Haus
    else if (gewaehlt && pos) zeigeGewaehltKarte(id, gewaehlt, pos);
    // push = vom Nutzer geöffnet (nicht geteilter Link, nicht Zurück/Vor): Fokus auf die Überschrift des Hauses (B60).
    sidebar.zeigeHaus(e, eintraege, eintragId, await lader.faksimile(), zustand.ebene, ergebnis && ergebnis.gruppen, eig ? klasseFuer(eig, eintraege) : null, push, stapel ? stapel.length : 0,
      await lader.stolpersteine().catch(() => null));   // ohne Datei (älteres Datenpaket) keine Steine
    sidebar.inhalt.querySelectorAll("[data-schluessel]").forEach((n) => { n.title = knopfTitel(n.dataset.schluessel); });
  } catch (fehler) {
    fehlerHinweis(fehler, "Hausansicht fehlgeschlagen");
  }
}

// Alle Adressen eines Kartenpunkts ohne verortbare Hausnummer als Liste (B16), gebaut wie eine Straßenliste. In der URL als
// stapel=<Adress-ID>: Teilen, Neuladen und Zurück/Vor zeigen dieselbe Liste. null, wenn die Adresse auf keinem Stapel liegt.
async function stapelAuswahl(id) {
  const hid = await lader.hausId(id).catch(() => id);
  const [eig, punkt] = await Promise.all([eigVon(hid).catch(() => null), lader.stapel(hid).catch(() => null)]);
  if (!eig || !punkt) return null;
  const ort = eig.strasse_heute ? `${eig.strasse_heute}${eig.stadtteil ? `, ${eig.stadtteil}` : ""}` : eig.historisch;
  const grund = eig.stufe === "stadtplan" ? "verortet nach dem Stadtplan 1935, die Straße gibt es heute nicht mehr" : "die Straße ist bekannt, die Hausnummer ließ sich nicht verorten";
  const text = `Auf diesem Kartenpunkt (${ort}) liegen ${punkt.length} ${eig.stufe === "stadtplan" ? "Adressen vom Stadtplan 1935" : "straßengenaue Adressen"}: ${grund}. Die Liste zeigt alle.`;
  return { art: "haeuser", q: "", haeuser: punkt, vorab: { text }, stapel: hid };
}
// Die Karte bleibt im Ausschnitt (alle liegen auf einem Punkt).
async function zeigeStapel(id) {
  const a = await stapelAuswahl(id);
  if (!a) return;
  karte.schliessePopup();
  sidebar.suche.value = "";
  auswahl = a;
  setzeZustand({ q: "", id: "", beruf: "", vergleich: [], stapel: a.stapel }, true, true);
  await sucheAusfuehren(false);
  document.getElementById("suche-leeren").hidden = false;   // ✕ hebt die Liste wieder auf
}

// „‹ zurück“ in der Hausansicht (B65): mit eigenem Verlauf ein Schritt zurück, sonst die Liste der Suche aus q bzw. die Karte.
function zurueck() {
  if ((verlauf()._tiefe || 0) > 0) return history.back();
  karte.setzeAuswahl(null); karte.schliessePopup();
  setzeZustand({ id: "" }, false, true);
  zeigeInhalt();
}

// Kärtchen am Kartenpunkt für den gewählten Eintrag. Ist schon das volle Informationsfenster dieses Hauses offen (Klick auf
// einen Namen darin), bleibt es stehen und markiert den Eintrag; sonst ersetzt das Kärtchen ein älteres Popup. Kein
// eigener Verlaufseintrag (anders als B69): Zurück führt zum vorigen Zustand der Seite, nicht zum Schließen des Kärtchens.
function zeigeGewaehltKarte(id, e, pos) {
  const el = karte.popup.isOpen() ? karte.popup.getElement() : null;
  if (el && popupHaus === id && !el.querySelector(".gewaehlt-karte")) {
    el.querySelectorAll(".z.gewaehlt").forEach((z) => { z.classList.remove("gewaehlt"); z.style.removeProperty("--f"); });
    const z = el.querySelector(`.z[data-eintrag="${CSS.escape(e.id)}"]`);
    if (z) { z.classList.add("gewaehlt"); z.style.setProperty("--f", FARBEN[e.teil]); }
    return;
  }
  popupWechsel = true;
  try {
    karte.zeigePopup(pos, gewaehltKarteHtml(e));
    popupHaus = id;
    karte.popup.getElement().querySelector("[data-voll]")?.addEventListener("click", () => klickPunkt(id, pos, e.id));
  } finally { popupWechsel = false; }
}

// Während klickPunkt das nächste Popup lädt, schließt MapLibre das alte schon (Klick auf die Karte): der Popup-Eintrag bleibt dann.
let popupWechsel = false;
function raeumePopupEintrag() {
  if (popupEintrag && verlauf()._popup) { popupEintrag = false; eigenesZurueck = true; history.back(); }
}
// gewaehlt: ID eines Eintrags, der im Popup vorn steht und markiert ist (aus dem Kärtchen am Punkt).
let popupHaus = null;
async function klickPunkt(id, lngLat, gewaehlt = null) {
  // Klick auf das Haus des gewählten Eintrags: der Eintrag bleibt auch im Popup markiert.
  if (!gewaehlt && zustand.id && zustand.id.startsWith(`${id}.`)) gewaehlt = zustand.id.slice(id.length + 1);
  popupWechsel = true;
  try {
    // Adressen ohne verortbare Hausnummer: dazu die Liste ihres Kartenpunkts (B16); ein Ladefehler lässt nur den Hinweis weg.
    const eigP = eigVon(id);
    const stapelP = eigP.then((e) => (e && e.stufe && e.stufe !== "haus" ? lader.stapel(id) : null)).catch(() => null);
    const [eig, eintraege, stapel] = await Promise.all([eigP, lader.scherbe(id), stapelP]);
    if (!eig || !eintraege) return;
    karte.setzeAuswahl(id, id === karte.auswahl ? karte.auswahlFarbe : null);   // Ring des gewählten Eintrags bleibt farbig
    // Kompakt (zwei Zeilen je Teil) am Handy und bei wenig Höhe, z. B. Handy quer mit Sidebar (B52).
    karte.zeigePopup(lngLat, popupHtml(eig, eintraege, mobil() || innerHeight < 600, zustand.ebene, ergebnis && ergebnis.gruppen,
      !!(themaAktiv && themaAktiv.farbe && themaAktiv.farbe.feld === "stellung"), { klasse: klasseFuer(eig, eintraege), stapel: stapel && stapel.length, gewaehlt }));
    popupHaus = id;
    // B69: eigener Verlaufseintrag (gleiche URL), damit Browser-Zurück das Popup schließt statt die Seite zu verlassen;
    // ein weiteres Popup ersetzt das alte, ohne neuen Eintrag.
    if (!verlauf()._popup) { history.pushState({ _tiefe: (verlauf()._tiefe || 0) + 1, _popup: true }, "", location.href); popupEintrag = true; }
    const el = karte.popup.getElement();
    el.querySelectorAll("[data-eintrag]").forEach((n) => n.addEventListener("click", () => oeffneHaus(id, n.dataset.eintrag)));
    el.querySelectorAll("[data-mehr]").forEach((n) => n.addEventListener("click", () => oeffneHaus(id, null)));
    el.querySelectorAll("[data-stapel]").forEach((n) => n.addEventListener("click", () => zeigeStapel(id)));
    // stopPropagation: der Knopf liegt in der Eintragszeile, deren Klick die Hausansicht öffnet (Sichtprüfung 2026-09-29).
    el.querySelectorAll("[data-schluessel]").forEach((n) => { n.title = knopfTitel(n.dataset.schluessel); n.addEventListener("click", (ev) => { ev.stopPropagation(); vergleichWaehlen(n.dataset.schluessel, false); }); });
  } catch (fehler) {
    fehlerHinweis(fehler, "Popup fehlgeschlagen");
  } finally {
    popupWechsel = false;
    if (!karte.popup.isOpen()) raeumePopupEintrag();
  }
}

let feldOffen = false;   // Ebenenfeld auf/zu — nicht in der URL
// Deckkraft, auf die der Schalter „1935“ den Stadtplan stellt (B28): die zuletzt gewählte, anfangs 70 % — bei 100 % verschwinden
// die heutigen Straßennamen, bei 70–75 % bleiben sie lesbar (Prüfung VER16). Nicht in der URL.
let letztePlanDeckkraft = zustand.plan > 0 ? zustand.plan : 0.7;

// Einmal bauen, danach nur Werte setzen: ein Neubau des DOM bei jedem `input` des Reglers würde die
// Zieh-Geste abbrechen (Spec §5). Der Regler wird nicht überschrieben, solange er fokussiert ist.
function zeichneSteuerung() {
  const s = document.getElementById("steuerung");
  if (!s.querySelector(".ebenenfeld")) {
    s.innerHTML = steuerungHtml(zustand, { offen: feldOffen, plan: PLAN_FREIGEGEBEN, planFehler, planLaedt });
    s.querySelector("[data-feld]").onclick = () => { feldOffen = !feldOffen; zeichneSteuerung(); };
    s.querySelectorAll("[data-karte]").forEach((b) => { b.onclick = () => { if (zustand.karte !== b.dataset.karte) setzeZustand({ karte: b.dataset.karte }, false); }; });
    s.querySelector("[data-zechen]").onclick = () => setzeZustand({ zechen: zustand.zechen ? 0 : 1 }, false);
    // Beim Ziehen nur die Kartenebene und die Prozentzahl (Dutzende input-Ereignisse je Geste); die
    // volle Zustandskaskade (URL, Trefferliste, Legende) erst bei change, also beim Loslassen.
    const p = s.querySelector("[data-plan]");
    if (p) {
      // Übernehmen auch 300 ms nach dem letzten input (B28): WebKit meldet beim Antippen der Reglerbahn kein change, der Plan
      // stünde sonst auf der Karte, aber nicht im Zustand — und der Schalter „1935“ schaltete falsch herum.
      let warte = null;
      const uebernehmen = () => { clearTimeout(warte); const w = Math.round(p.value * 100) / 100; if (w > 0) letztePlanDeckkraft = w; if (w !== zustand.plan) setzeZustand({ plan: w }, false); };
      p.oninput = () => { karte.setzePlan(+p.value); s.querySelector(".prozent").textContent = `${Math.round(p.value * 100)} %`; clearTimeout(warte); warte = setTimeout(uebernehmen, 300); };
      p.onchange = uebernehmen;
    }
    const ps = s.querySelector("[data-plan-schalter]");
    if (ps) ps.onclick = () => { if (zustand.plan > 0) { letztePlanDeckkraft = zustand.plan; setzeZustand({ plan: 0 }, false); } else setzeZustand({ plan: letztePlanDeckkraft }, false); };
    const l = s.querySelector("[data-legende]"); if (l) l.onclick = () => { legendeOffen.handy = legendeKlappen(legendeEl, l, "handy", !legendeOffen.handy); };
  }
  const knopf = s.querySelector("[data-feld]");
  knopf.classList.toggle("aktiv", abweichend(zustand));
  knopf.setAttribute("aria-expanded", String(feldOffen));
  s.querySelector(".ebenenfeld").hidden = !feldOffen;
  s.querySelectorAll("[data-karte]").forEach((b) => b.setAttribute("aria-pressed", String(zustand.karte === b.dataset.karte)));
  s.querySelector("[data-zechen]").setAttribute("aria-pressed", String(!!zustand.zechen));
  s.querySelector("[data-plan-schalter]")?.setAttribute("aria-pressed", String(zustand.plan > 0));
  const p = s.querySelector("[data-plan]");
  if (p) { if (document.activeElement !== p) p.value = zustand.plan; s.querySelector(".prozent").textContent = `${Math.round(zustand.plan * 100)} %`; }
  const pf = s.querySelector(".planfehler"); if (pf) pf.hidden = !planFehler;
  const pl = s.querySelector(".planlaedt"); if (pl) pl.hidden = !planLaedt;
  s.querySelector("[data-plan-schalter]")?.setAttribute("aria-busy", String(planLaedt));
}

function schliesseFeld() { if (feldOffen) { feldOffen = false; zeichneSteuerung(); } }

// Straßen-Einheiten ohne OSM-Linie: sie tragen Zahlen bei, lassen sich aber nicht zeichnen.
// `strassen_mit_linie` aus kennzahlen.json gegen die Zahl der Straßen-Einheiten gerechnet.
function strassenOhneLinie() {
  const kz = ebenenDaten && ebenenDaten.kennzahlen;
  if (!kz || !Number.isFinite(kz.strassen_mit_linie)) return null;
  return Math.max(0, (ebenenDaten.strassen || []).length - kz.strassen_mit_linie);
}

// Ausdünnung der Adresspunkte (B24): unter ADRESSEN_VOLL_AB zeigen die Adresskacheln nur eine Auswahl; vollständige Themenkacheln
// ersetzen sie. MapLibre lädt die Kachelstufe abgerundet (Zoom 14,6 → Kacheln der Stufe 14).
function auswahlLegende() {
  const z = karte.map.getZoom();
  if (z >= ADRESSEN_VOLL_AB || karte.themaVollstaendig()) return null;
  return { ab: ADRESSEN_VOLL_AB, jetzt: Math.floor(z) };
}
function auswahlSchluessel() { const a = auswahlLegende(); return a ? String(a.jetzt) : ""; }
let legendeSchluessel = null;

function zeichneLegende() {
  let html = "";
  legendeSchluessel = auswahlSchluessel();

  // Legende der aktiven Ansicht (Spec §8): Stufen bzw. Gruppen, min_n, Grundlage, Herkunft.
  if (ansichtFehler) html += `<div class="zeile"><b>Ansicht nicht lesbar – Karte ungefärbt.</b></div>`;
  if (ansichtAktiv) {
    html += `<div class="zeile"><b>${esc(ansichtTitel(ansichtAktiv))}</b></div>`;
    for (const e of legendeFuer(ansichtAktiv, ansichtWerte, { ohne_linie: strassenOhneLinie() })) {
      html += e.farbe
        ? `<div class="zeile"><span class="flaeche" style="background:${esc(e.farbe)}"></span> ${esc(e.text)}</div>`
        : `<div class="zeile klein">${esc(e.text)}</div>`;
    }
    html += `<div class="zeile klein">Adresspunkte treten zurück, solange eine Fläche eingefärbt ist.</div>`;
  }

  // Punkte (B29): Farben, die die Karte gerade zeichnet — Themenklassen, Treffer bzw. Gruppen mit Nummer —, Präzision als graue Form.
  for (const z of punktLegende({ thema: themaAktiv, klassen: zustand.klassen, vorschlaege: zustand.vorschlaege, ergebnis, ebene: zustand.ebene, mehrfach: ergebnis && ergebnis.gruppen ? mehrfachZahl(ergebnis.gruppen) : 0, auswahl: auswahlLegende() })) {
    if (z.art === "titel") html += `<div class="zeile"><b>${esc(z.text)}</b></div>`;
    else if (z.art === "hinweis") html += `<div class="zeile klein auswahl">${esc(z.text)}</div>`;
    else if (z.art === "text") html += `<div class="zeile klein">${esc(z.text)}</div>`;
    else if (z.art === "ring") html += `<div class="zeile"><span class="punkt ring"></span> ${esc(z.text)}</div>`;
    else if (z.art === "gruppe") html += `<div class="zeile">${gruppenMarke(z.nr - 1, z.farbe)} ${esc(z.text)}</div>`;
    else if (z.art === "skala") html += `<div class="zeile"><span class="punkt" style="background:linear-gradient(90deg, ${z.stufen.map((c, i) => `${esc(c)} ${(i / (z.stufen.length - 1)) * 100}%`).join(", ")})"></span> ${esc(z.text)}</div>`;
    else if (z.art === "form") html += `<div class="zeile form"><span class="vorsatz">${esc(z.text)}</span> <span class="paar"><span class="punkt" style="background:${esc(z.farbe)}"></span> ${esc(z.voll)}</span> <span class="paar"><span class="punkt ungenau" style="color:${esc(z.farbe)}"></span> ${esc(z.ungenau)}</span></div>`;
    else html += `<div class="zeile"><span class="punkt${hell(z.farbe) ? " hell" : ""}" style="background:${esc(z.farbe)}"></span> ${esc(z.text)}</div>`;
  }
  document.getElementById("legende-inhalt").innerHTML = html;
}

// art: komma | semikolon (B47). Exportiert wird, was die Liste zeigt: gefiltert nach Stadtteil und Präzision (B30).
// Große Exporte zeigen nach 300 ms ihren Fortschritt unter der Kopfzeile (Nachtrag B45); die Statusregion sagt nur Beginn und
// Ende an, nicht jeden Schritt. Ein zweiter Klick während des Ladens startet keinen zweiten Export.
let exportLaeuft = false;
async function exportiere(art = "komma") {
  if (!ergebnis || exportLaeuft) return;
  exportLaeuft = true;
  let angesagt = false, anzeige = null;
  try {
    anzeige = exportFortschritt((text) => {
      sidebar.zeigeExportFortschritt(text);
      if (text && !angesagt) { angesagt = true; ansage.sage("CSV wird zusammengestellt …", { art: "export" }); }
    });
    const eig = await eigMap(ergebnis.adressIds);
    const menge = gefiltert(ergebnis, eig, zustand);
    const faksimile = await lader.faksimile().catch(() => null);   // ohne Tabelle bleibt faksimile_url leer
    const csv = await csvAusTreffern(menge, lader, eig, { trenner: TRENNER[art] || ",", faksimile, karte: new URL("karte.html", location.href).href, fortschritt: anzeige.schritt });
    const name = zustand.q || zustand.beruf || (ergebnis.gruppen && ergebnis.gruppen[0] && ergebnis.gruppen[0].name) || "treffer";
    const filter = [zustand.stadtteil, ...(menge.filter && zustand.praez.length < 3 ? zustand.praez.map((p) => PRAEZ_TEXT[p]) : [])].filter(Boolean);
    herunterladen(csv, dateiname(name, { vergleich: zustand.vergleich.length > 1, filter, art }));
    if (anzeige.ende()) ansage.sage("CSV ist fertig und wird heruntergeladen.", { art: "export" });
  } catch (fehler) {
    if (anzeige) anzeige.ende();
    console.error("CSV-Export fehlgeschlagen", fehler);
    sidebar.zeigeHinweis("CSV konnte nicht zusammengestellt werden: Daten nicht geladen. Bitte erneut versuchen.", 8000);
    ansage.sage("CSV konnte nicht zusammengestellt werden.", { art: "export" });
  } finally {
    exportLaeuft = false;
  }
}

// Suchfeld
let timer = null;
// Jeder Vorschlagsabruf trägt eine Laufnummer; Enter, Vorschlagswahl und Escape erhöhen sie, damit ein noch laufender
// Abruf die Liste nicht nachträglich über den Treffern wieder aufklappt (B15).
let vorschlagLauf = 0;
function verwirfVorschlaege() { clearTimeout(timer); vorschlagLauf++; sidebar.setzeVorschlaege(null); ansage.vergiss("vorschlaege"); }
// Hat die Nutzerin das Blatt schon selbst bewegt oder ins Suchfeld getippt, setzt start() die Stufe nicht mehr (B58).
let stufeVomNutzer = false;
// Nur mit q aus dem Link überschreiben (B14): wer tippt, bevor dieses Modul geladen ist (langsames Netz), behält seinen Text.
// Bei genau einer Vergleichsgruppe trägt sucheAusfuehren() deren Namen ein.
if (zustand.q) sidebar.suche.value = zustand.q;
document.getElementById("suche-leeren").hidden = !sidebar.suche.value;   // auch nach Laden über ?q= sichtbar (Nebenbefund Paket 1)
// Am Handy fährt das Blatt beim Antippen des Suchfelds und beim Tippen ganz hoch (B50, vorher „halb“ seit B04): in „griff“ und
// „halb“ lag die Vorschlagsliste ganz oder großteils unter dem Bildschirmrand, eine Bildschirmtastatur deckt dort noch mehr
// ab. In „voll“ steht das Suchfeld oben; eine Suche oder Vorschlagswahl stellt danach wieder „halb“ ein.
function suchblattHoch() {
  if (!mobil() || sidebar.el.dataset.stufe === "voll") return;
  stufeVomNutzer = true; sidebar.setzeStufe("voll");
}
sidebar.suche.addEventListener("focus", suchblattHoch);
sidebar.suche.addEventListener("input", () => {
  stufeVomNutzer = true;
  suchblattHoch();
  clearTimeout(timer);
  document.getElementById("suche-leeren").hidden = !sidebar.suche.value;
  timer = setTimeout(async () => {
    const lauf = ++vorschlagLauf;
    try {
      const g = await vorschlaege(sidebar.suche.value, lader);
      if (lauf !== vorschlagLauf) return;   // inzwischen gesucht oder neu getippt: veraltetes Ergebnis verwerfen
      const n = sidebar.setzeVorschlaege(g, zustand.vergleich.length > 0);
      if (n) ansage.sage(vorschlagAnsage(n), { art: "vorschlaege", nurNeu: true }); else ansage.vergiss("vorschlaege");   // B61
    } catch (fehler) {
      fehlerHinweis(fehler, "Vorschläge fehlgeschlagen");
    }
  }, 120);
});
// Enter ohne markierten Vorschlag sucht frei; mit markiertem wählt die Combobox (B59) und setzt defaultPrevented.
sidebar.suche.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && !ev.defaultPrevented) { verwirfVorschlaege(); sucheAusText(sidebar.suche.value.trim()); } });
// Früh Getipptes (B14): einmal die Vorschläge holen, als wäre der Text gerade eingegeben worden.
if (!zustand.q && sidebar.suche.value.trim()) sidebar.suche.dispatchEvent(new Event("input"));
// Escape (B38) schließt der Reihe nach: offene Vorschläge (Suchbegriff bleibt stehen), sonst das Popup (Fokus zurück auf
// die Karte, falls er im Popup lag), sonst das Ebenenfeld. preventDefault verhindert, dass das Suchfeld (type=search)
// dabei geleert wird; ist nichts offen, bleibt das gewohnte Leeren erhalten.
document.addEventListener("keydown", (ev) => {
  if (ev.key !== "Escape") return;
  if (!sidebar.vorschlaegeEl.hidden) { ev.preventDefault(); verwirfVorschlaege(); return; }
  // Steht der Fokus im Ebenenfeld, schließt Escape zuerst das Feld und gibt den Fokus an „Kartenebenen“ zurück (B60).
  const steuerung = document.getElementById("steuerung");
  if (feldOffen && steuerung.contains(document.activeElement)) { ev.preventDefault(); schliesseFeld(); steuerung.querySelector("[data-feld]").focus(); return; }
  if (karte.popup.isOpen()) {
    const imPopup = karte.popup.getElement().contains(document.activeElement);
    ev.preventDefault(); karte.schliessePopup();
    if (imPopup) karte.map.getCanvas().focus();
    return;
  }
  schliesseFeld();
});
document.getElementById("karte").addEventListener("click", schliesseFeld, true);   // #steuerung liegt neben #karte, nicht darin
// Per Tastatur (detail 0) bleibt der Fokus danach im Suchfeld, statt mit dem ausgeblendeten Knopf verloren zu gehen (B60); nach
// Maus oder Tipp nicht — am Handy öffnete das Suchfeld sonst die Bildschirmtastatur.
document.getElementById("suche-leeren").addEventListener("click", (ev) => { if (ev.detail === 0) sidebar.suche.focus(); sidebar.suche.value = ""; auswahl = null; setzeZustand({ q: "", id: "", beruf: "", vergleich: [] }, true, true); sucheAusfuehren(); });
// composedPath statt target.closest (B04): „alle n anzeigen“ ersetzt die Liste, bevor dieser Listener läuft — das
// abgelöste Klickziel hat dann keine .suchfeld-Vorfahren mehr, der beim Auslösen festgehaltene Pfad aber schon.
// Der Griff des Blatts zählt dazu (B50): ein Tipp darauf verschiebt das Blatt, ohne die Vorschläge zu schließen.
function imSuchfeld(ev) { return ev.composedPath().some((n) => n.classList && (n.classList.contains("suchfeld") || n.classList.contains("griff"))); }
document.addEventListener("click", (ev) => { if (!imSuchfeld(ev)) sidebar.setzeVorschlaege(null); });
// Popup anders geschlossen (Kreuz, Klick daneben, Escape): den Popup-Eintrag wieder abbauen, sonst bliebe ein toter Zurück-Schritt.
// setTimeout: MapLibre schließt beim Wechsel auf ein anderes Popup kurz und öffnet gleich wieder.
karte.popup.on("close", () => setTimeout(() => { if (!popupWechsel && !karte.popup.isOpen()) raeumePopupEintrag(); }, 0));
window.addEventListener("popstate", async () => {
  if (eigenesZurueck) { eigenesZurueck = false; schreibeUrl(false); return; }   // nur den Ausschnitt in die URL übernehmen
  if (popupEintrag) { popupEintrag = false; karte.schliessePopup(); schreibeUrl(false); return; }   // B69: Zurück schließt das Popup
  zustand = gateZustand(liesZustand(location.search));
  if (!new URLSearchParams(location.search).has("karte")) {
    const gespeichert = liesKarteSpeicher();
    if (gespeichert) zustand = { ...zustand, karte: gespeichert };
  }
  sidebar.suche.value = zustand.q || "";
  document.getElementById("suche-leeren").hidden = !sidebar.suche.value;   // Knopf folgt dem Feld (Review-Minor)
  try { await start(); } catch (fehler) { fehlerHinweis(fehler, "Start fehlgeschlagen"); }
});

// Nur beim ersten Laden gilt ein Ausschnitt (z, c) aus dem Link als gewollt; bei Zurück/Vor passt die Suche wie bisher ein.
let ersterStart = true;
async function start() {
  const ausschnittAusLink = ersterStart && (zustand.z != null || zustand.c != null);
  ersterStart = false;
  await karte.bereit();
  // allSettled (B25): fehlt eine dieser kleinen Dateien, fehlt nur ihr Teil (Filterliste, Datenstand) — nicht Pills,
  // Themen, Steuerung und Legende.
  const [st, be, kz] = (await Promise.allSettled([lader.stadtteile(), lader.berufe(), lader.kennzahlen()]))
    .map((r) => { if (r.status === "fulfilled") return r.value; console.error("Startdatei fehlt", r.reason); return null; });
  // Unbekannter Stadtteil aus der URL (B70): verwerfen statt eine leere Karte mit „alle Stadtteile“ im Filter zu zeigen.
  let unbekannterStadtteil = "";
  if (st && zustand.stadtteil && !st.some((s) => s.name === zustand.stadtteil)) {
    unbekannterStadtteil = zustand.stadtteil;
    zustand = { ...zustand, stadtteil: "" };
    schreibeUrl(false);
  }
  sidebar.setzeFilteroptionen(st, be);
  try { sidebar.zeigeThemenliste(await themenListe(lader), zustand.thema); }
  catch (fehler) { console.error("Themenliste nicht geladen", fehler); }
  if (kz) document.getElementById("vermerk").textContent = `Work in progress · Datenstand ${kz.stand} · ${kz.stufen.haus} % hausgenau`;
  try { await wendeThemaAn(); } catch (fehler) { console.error("Thema nicht geladen", fehler); }
  await wendeAnsichtAn();
  karte.setzeFilter(zustand); karte.setzePlan(zustand.plan); karte.setzeZechen(zustand.zechen);
  zeichneSteuerung(); zeichneLegende();
  let hausAusText = null;   // q mit Hausnummer, die genau ein Haus trifft (B03, z. B. Enter auf der Startseite)
  let stapelFehlt = false;   // stapel= nennt keine Adresse auf einem Kartenpunkt mit mehreren Adressen (B16)
  if (zustand.beruf) auswahl = { art: "beruf", beruf: zustand.beruf };
  else if (zustand.vergleich.length) auswahl = { art: "vergleich", schluessel: zustand.vergleich };
  else if (zustand.stapel) {
    auswahl = await stapelAuswahl(zustand.stapel);
    if (auswahl) { sidebar.suche.value = ""; document.getElementById("suche-leeren").hidden = false; }
    else { stapelFehlt = true; zustand = { ...zustand, stapel: "" }; schreibeUrl(false); }
  }
  else if (zustand.q) {
    const r = await loeseText(zustand.q);
    auswahl = r.auswahl;
    if (r.haus && !zustand.id) { hausAusText = r.haus; zustand = { ...zustand, q: strassenText(auswahl) }; sidebar.suche.value = zustand.q; schreibeUrl(false); }
  }
  else auswahl = null;
  await sucheAusfuehren(!ausschnittAusLink);   // B67: geteilter Ausschnitt wird nicht durch Einpassen überschrieben
  if (zustand.id) {
    // "adressId" oder "adressId.eintragId"; „a:“ vor der Adress-ID (aus der CSV, B47) wird übergangen.
    const [aid, eid] = (zustand.id.startsWith(ID_PRAEFIX) ? zustand.id.slice(ID_PRAEFIX.length) : zustand.id).split(".");
    sidebar.zeigeLaden("Haus wird geladen …");   // B63: geteilter Haus-Link — nicht den allgemeinen Startzustand zeigen
    oeffneHaus(aid, eid || null, false);   // B65: replaceState, kein zweiter Eintrag mit derselben URL
  } else if (hausAusText) oeffneHaus(hausAusText, null, false);
  // Am Handy öffnet das Blatt bei Suche oder aktivem Thema auf „halb“, damit der Themenbaum erreichbar ist (Spec Themenbaum §2).
  // Die Startstufe steht schon seit dem ersten Zeichnen (Inline-Skript in karte.html); hier nur bei Zurück/Vor neu setzen
  // und nie gegen eine Stufe, die die Nutzerin inzwischen gewählt hat (B58).
  if (!stufeVomNutzer) sidebar.setzeStufe(startStufe(zustand, mobil()));
  if (unbekannterStadtteil) sidebar.zeigeHinweis(`Stadtteil „${unbekannterStadtteil}“ ist unbekannt – die Karte zeigt alle Stadtteile.`, 8000);
  if (stapelFehlt) sidebar.zeigeHinweis("Die Liste dieses Kartenpunkts gibt es nicht mehr – die Adresse liegt auf keinem Punkt mit mehreren Adressen.", 8000);
}
// Kein Zurücksetzen des eigCache bei "sourcedata" mehr: Punkteigenschaften sind pro Build
// unveränderlich, egal ob sie aus der Kachel oder der Adressscherbe stammen (Task 13-Review).
try { await start(); } catch (fehler) { fehlerHinweis(fehler, "Start fehlgeschlagen"); }   // B25: sichtbare Meldung statt halb leerer Seite
window.karte = karte;
window.app = { zustand: () => zustand };
