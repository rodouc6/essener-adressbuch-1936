// Kartenseite mit Mehrfachauswahl (karte.html). Die frühere Fassung liegt als karte-alt.html (app.js) zum Vergleichen im Ordner.
//   - Suche wie bisher (suche.js): Ein Suchergebnis wird zur Suchmarke; bis zu fünf stehen nebeneinander und sind der Vergleich.
//   - Ein Filtermodell über sieben Merkmale (neu_merkmale.js); die Werte klappen in einer zweiten Spalte aus, die Auswahl steht
//     als Marken über der Karte, das Merkmal der Einfärbung als Legende mit Schaltern in der Leiste.
//   - Die Suche findet Einträge, die Filter bestimmen, in welchen Häusern. Gerechnet wird im Browser auf der Haustabelle.
//   - Hausansicht (Fundstelle, Faksimile, Zitat), Stadtplan 1935, Zechen, Grundkarte und Handy-Blatt wie auf der bisherigen Seite.
import { Lader } from "./daten.js";
import { vorschlaege, leerHilfe, genauerOrt } from "./suche.js";
import { Combobox, vorschlagAnsage } from "./combobox.js";
import { markenSchluessel, loeseMarke } from "./neu_marken.js";
import { strassenIndex, strassenlauf, strassenlaufHtml } from "./neu_strasse.js";
import { esc, faksimileUrl } from "./popup.js";
import { hausHtml } from "./neu_haus.js";
import { zitatText, QUELLE, TRANSKRIPTION } from "./zitat.js";
import { steuerungHtml, abweichend } from "./steuerung.js";
import { FARBEN, PLAN_FREIGEGEBEN, BLATT_MEDIA, ESSEN_MITTE } from "./konfig.js";
import { fehlerText, PLAN_LADETEXT, Kartenmeldungen, Ansage } from "./meldungen.js";
import { stufenHoehen, naechsteStufe, stufeFuerTaste, stufeNachZug, griffBeschriftung } from "./blatt.js";
import { falte } from "./schluessel.js";
import { adresseVon, adressZeile, hausVorschlaege, hatNummer, ladeHaustabelle } from "./neu_haustabelle.js";
import { MERKMALE, EINFAERBEN, MAX_GRUPPEN, merkmal, wertText } from "./neu_merkmale.js";
import { rechne, summen, punkte, uebrige, nachAdresse, bereinige } from "./neu_auswahl.js";
import { lies, schreibe, leer, autoFarbe, setzeFarbe, ohneAusschnitt, MAX_MARKEN } from "./neu_zustand.js";
import { dekodiereOderNull } from "./ansicht.js";
import { linkStellung } from "./perspektiven_modell.js";
import { kern, schreibart, feldStand, feldUnberuehrt } from "./neu_verlauf.js";
import { zechePopupHtml } from "./karte.js";
import { KarteNeu, punktFeature, STADTTEILE_GEO } from "./neu_karte.js";
import { KUCHEN_AB, KUCHEN_HINWEIS, kuchenMoeglich, kuchenFeatures, kuchenTeile } from "./kuchen.js";
import { einzelZahlen, einzelVon } from "./eigentuemer_wahl.js";
import { exportMenge, exportName } from "./neu_export.js";
import { ausKarte } from "./aw_zustand.js";
import { csvAusTreffern, nurHaeuser, HAEUSER_HINWEIS, herunterladen, dateiname, exportFortschritt, TRENNER } from "./exportcsv.js";
import { markenHtml, merkmaleHtml, einfaerbenHtml, ausklappHtml, einstiegHtml, ergebnisHtml, legendeHtml, punktListeHtml, punktArt, vorschlaegeHtml, zahlText } from "./neu_leiste.js";
import { auswahlZeilen, vorschlagName } from "./merkliste.js";
import { merklisteEinrichten } from "./merkliste_feld.js";
import { hinweisBlock, quellenZeile, undListe } from "./blatthinweise.js";
import { MAX_FELDER, FEHLWERT, rahmenVon, verteilungIn, balkenFuer, kurzText, zeichneFelder } from "./stadtteilbild.js";
import { kartenblatt, fasseEin, grundkartenQuellen, legendeAus, ladeBild, dateiName, lesbareAdresse } from "./bild.js";

const $ = (s) => document.querySelector(s);
const lader = new Lader();
const mobil = () => matchMedia(BLATT_MEDIA).matches;

// Grundkartenwahl merken wie auf der bisherigen Seite; localStorage kann im Privatmodus werfen.
const KARTE_SPEICHER = "essen1936.karte";
const liesKarteSpeicher = () => { try { const v = localStorage.getItem(KARTE_SPEICHER); return v === "positron" || v === "liberty" ? v : null; } catch { return null; } };
const schreibeKarteSpeicher = (v) => { try { localStorage.setItem(KARTE_SPEICHER, v); } catch { /* ohne Speicher weiter */ } };

let z = lies(location.search);                 // Zustand in der Adresse (neu_zustand.js)
if (!PLAN_FREIGEGEBEN) z.plan = 0;
if (!new URLSearchParams(location.search).has("karte")) { const g = liesKarteSpeicher(); if (g) z.karte = g; }
const ui = { klasse: "", offen: null, facettensuche: "", filterOffen: false, listeLaenge: 50, feldOffen: false };
let T = null, R = null, S = null, namen = {};  // Haustabelle, Rechenergebnis, Stand für die Leiste, Namen der Berufsgruppen
let hjBild = null;                             // erste fehlende Seite der Lücke H–J im Faksimile
let datenstand = "";                           // Datenstand des Pakets (Quellenzeile im Bild)
let marken = [];                               // aufgelöste Suchmarken in der Reihenfolge von z.s
const markenSpeicher = new Map();              // "art:wert" → aufgelöste Marke (Zurück-Taste, erneutes Zeichnen)
let haus = null;                               // geöffnetes Haus { id, h, eig, eintraege, faksimile, steine, gewaehlt, reiter }
let strassen = null;                            // Straßen der Haustabelle für „Straße entlang“, beim ersten Haus gebaut (neu_strasse.js)
let punktListe = null;                         // Häuser auf einem Kartenpunkt { haeuser, nurAuswahl }
let vorschlagListe = [], planFehler = false, planLaedt = false, letztePlanDeckkraft = 0.6, rahmenStand = null;

const sidebar = $("#sidebar"), inhalt = $("#inhalt"), suchfeld = $("#suche");
const ansage = new Ansage($("#ansage"));
const meldungen = new Kartenmeldungen($("#kartenmeldungen"));

// ---- Blatt am Handy (wie sidebar.js, B49): Stufen griff, halb, voll; Tippen schaltet weiter, Ziehen folgt dem Finger ----
function setzeStufe(s) {
  sidebar.dataset.stufe = s;
  const g = $("#griff");
  g.setAttribute("aria-label", griffBeschriftung(s)); g.setAttribute("aria-expanded", String(s !== "griff"));
}
(function griffBedienen(g) {
  setzeStufe(sidebar.dataset.stufe || "halb");
  let zug = null, nachZug = false;
  g.addEventListener("click", () => { if (nachZug) { nachZug = false; return; } setzeStufe(naechsteStufe(sidebar.dataset.stufe)); });
  g.addEventListener("keydown", (ev) => { const s = stufeFuerTaste(sidebar.dataset.stufe, ev.key); if (s) { ev.preventDefault(); setzeStufe(s); } });
  g.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    zug = { id: ev.pointerId, y: ev.clientY, start: sidebar.dataset.stufe, hoehe: sidebar.getBoundingClientRect().height, bewegt: false };
    nachZug = false;
    try { g.setPointerCapture(ev.pointerId); } catch { /* ältere Browser: ohne Einfangen */ }
  });
  g.addEventListener("pointermove", (ev) => {
    if (!zug || ev.pointerId !== zug.id) return;
    const dy = ev.clientY - zug.y;
    if (!zug.bewegt && Math.abs(dy) < 6) return;
    zug.bewegt = true;
    sidebar.style.transition = "none";
    sidebar.style.height = `${Math.round(Math.min(Math.max(zug.hoehe - dy, 60), stufenHoehen(innerHeight).voll))}px`;
  });
  const ende = (ev) => {
    if (!zug || ev.pointerId !== zug.id) return;
    const alt = zug; zug = null;
    if (!alt.bewegt) return;
    sidebar.style.transition = ""; sidebar.style.height = "";
    setzeStufe(ev.type === "pointercancel" ? alt.start : stufeNachZug(alt.start, ev.clientY - alt.y, stufenHoehen(innerHeight)));
    nachZug = ev.type === "pointerup";
    if (nachZug) setTimeout(() => { nachZug = false; }, 400);
  };
  g.addEventListener("pointerup", ende);
  g.addEventListener("pointercancel", ende);
})($("#griff"));

// Wie auf der bisherigen Karte (app.js, B50): Beim Tippen ins Suchfeld fährt das Blatt ganz hoch, sonst lägen die Vorschläge
// unter der Bildschirmtastatur. Nach der Wahl gibt es die Karte wieder frei.
function blattHoch() { if (mobil() && sidebar.dataset.stufe !== "voll") setzeStufe("voll"); }
function blattFrei() { if (!mobil()) return; suchfeld.blur(); if (sidebar.dataset.stufe === "voll") setzeStufe("halb"); }
suchfeld.addEventListener("focus", blattHoch);

// Von Leiste und Ausklappfeld (Laptop) bzw. Blatt (Handy) verdeckter Kartenrand, damit Einpassen und Hinfliegen sichtbar landen.
function kartenRand() {
  // Blatt ganz offen: auf den Streifen über dem halben Blatt einpassen, sonst schrumpft die Karte auf das Stück hinter der Kopfzeile
  if (mobil()) return { bottom: stufenHoehen(innerHeight)[sidebar.dataset.stufe === "voll" ? "halb" : sidebar.dataset.stufe] || 0, top: 50 };
  const feld = $("#ausklapp");
  return { left: sidebar.getBoundingClientRect().width + (feld.hidden ? 0 : feld.getBoundingClientRect().width), top: 50 };
}
function freieFlaeche() {
  const rect = (e) => { const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, w: b.width }; };
  const sb = rect(sidebar), kopf = rect($(".kartenkopf"));
  const frei = { left: 8, top: kopf.bottom + 6, right: innerWidth - 8, bottom: innerHeight - 8 };
  if (mobil()) frei.bottom = sb.top - 8; else frei.left = kartenRand().left + 8;
  const sichtbar = (sel) => [...document.querySelectorAll(sel)].map(rect).filter((b) => b.w);
  return { frei, hindernisse: { rechts: sichtbar(".maplibregl-ctrl-top-right .maplibregl-ctrl, #steuerung > button"), oben: sichtbar(".maplibregl-ctrl-top-left .maplibregl-ctrl"),
    unten: sichtbar(".maplibregl-ctrl-bottom-right .maplibregl-ctrl, .maplibregl-ctrl-bottom-left .maplibregl-ctrl") } };
}

// ---- Meldungen ----
let meldeZeit = null;
function meldung(text) {
  const el = $("#meldung");
  el.textContent = text; el.hidden = false; ansage.sage(text);
  clearTimeout(meldeZeit); meldeZeit = setTimeout(() => { el.hidden = true; }, 5000);
}
const meldungWeg = () => { clearTimeout(meldeZeit); $("#meldung").hidden = true; };   // gehört zur vorigen Eingabe
function quellenFehler(quelle, { ersatz = false } = {}) {
  if (quelle === "stadtplan" && !planFehler) { planFehler = true; zeichneSteuerung(); }
  if (quelle === "grundkarte" && meldungen.hat("grundkarte") && !ersatz) return;
  meldungen.zeige(quelle, fehlerText(quelle, { ersatz }), quelle === "grundkarte" && ersatz ? { aktion: { text: "erneut versuchen", fn: () => karte.setzeStil(z.karte) } } : {});
}
// Ladeanzeige des Stadtplans 1935 (Ü14), wie in app.js: Ring am Schalter, Zeile über der Karte nur beim ersten Laden.
let planLadeZeit = null;
function planLaden(an, erst) {
  clearTimeout(planLadeZeit);
  if (!an) { meldungen.entferne("stadtplan-laden"); if (planLaedt) { planLaedt = false; zeichneSteuerung(); } return; }
  planLadeZeit = setTimeout(() => { planLaedt = true; zeichneSteuerung(); if (erst) meldungen.zeige("stadtplan-laden", PLAN_LADETEXT, { art: "laden" }); }, 400);
}

// ---- Karte ----
const karte = new KarteNeu("karte", z, {
  onKlick: (h) => klickPunkt(h),
  onLeerKlick: () => { if (ui.offen) { schliesseFeld(); zeichne(); } },
  onHover: (h, lngLat) => zeigeTipp(h, lngLat),
  onBewegt: (zoom, mitte) => { z.z = zoom; z.c = mitte; inAdresse(false); zeigeKuchenInfo(); },
  onStandortAusserhalb: () => meldung("Dein Standort liegt außerhalb Essens. Die Karte bleibt beim bisherigen Ausschnitt."),
  freieFlaeche: () => freieFlaeche(),
  onQuellenFehler: (q, info) => quellenFehler(q, info),
  onGrundkarte: (ok) => { if (ok) meldungen.entferne("grundkarte"); else quellenFehler("grundkarte", { ersatz: true }); },
  onPlanLaden: (an, erst) => planLaden(an, erst),
});
if (new URLSearchParams(location.search).has("debug")) window.__karte = karte;

// Schild auf der Karte, solange Kuchen zu sehen sind: was ein Stück bedeutet, und auf Antippen, wer im Adressbuch fehlt.
let kuchenDa = false;
const kuchenInfo = $("#kuchen-info");
kuchenInfo.innerHTML = `<span>1 Kuchenstück = 1 eingetragene Person</span><button type="button" aria-expanded="false" aria-controls="kuchen-text" aria-label="Wer ist eingetragen?">i</button><div id="kuchen-text" hidden>${KUCHEN_HINWEIS}</div>`;
const kuchenKnopf = kuchenInfo.querySelector("button"), kuchenText = kuchenInfo.querySelector("#kuchen-text");
const klappeKuchenInfo = (auf) => { kuchenText.hidden = !auf; kuchenKnopf.setAttribute("aria-expanded", String(auf)); };
kuchenKnopf.addEventListener("click", () => klappeKuchenInfo(kuchenText.hidden));
kuchenInfo.addEventListener("keydown", (e) => { if (e.key === "Escape") { klappeKuchenInfo(false); kuchenKnopf.focus(); } });
const kuchenSichtbar = () => kuchenDa && karte.map.getZoom() >= KUCHEN_AB;
function zeigeKuchenInfo() { const an = kuchenSichtbar(); kuchenInfo.hidden = !an; if (!an) klappeKuchenInfo(false); }

// Kleines Schild am Zeiger: Adresse und Zahl; trägt nichts, was nicht auch in Liste und Hausansicht steht.
const tipp = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12, className: "tipp", maxWidth: "260px" });
function zeigeTipp(h, lngLat) {
  if (h === null || !T || matchMedia("(hover: none)").matches) { tipp.remove(); return; }
  const gewaehlte = S ? T.amOrt[T.ort[h]].filter((x) => S.inAuswahl.has(x)) : [h], aussen = !gewaehlte.length;
  const amOrt = aussen ? T.amOrt[T.ort[h]] : gewaehlte;
  const st = T.code.stadtteil;
  const art = punktArt(T, amOrt);
  const text = amOrt.length > 1 ? `<b>${zahlText(amOrt.length)} Adressen an diesem Punkt</b><br>${!art.genau ? "nur straßengenau oder nach dem Stadtplan 1935 verortet" : !art.ungenau ? "hausgenau verortet, gleiche Stelle" : "zum Teil nur straßengenau verortet"}`
    : `<b>${esc(adresseVon(T, h).text)}</b><br>${esc(st.werte[st.nr[h]] || "ohne Stadtteil")}${adresseVon(T, h).heute ? `<br>heute ${esc(adresseVon(T, h).heute)}` : ""}`;
  const km = merkmal(z.farbe), kw = km ? z.wahl[km.k] : [];
  const zeilen = aussen ? `<br><i>${irgendwasGewaehlt() ? "nicht in der Auswahl" : ""}</i>` : kuchenMoeglich(km, kw) ? kuchenTeile(T, km, kw, amOrt).teile.map((t) => `<br><span style="display:inline-block;width:9px;height:9px;border-radius:50%;border:1px solid #374151;background:${t.farbe}"></span> ${zahlText(t.n)} ${esc(t.wert ? wertText(km, t.wert, namen) : "übrige Einwohner")}`).join("") : "";
  tipp.setLngLat([T.lng[h], T.lat[h]]).setHTML(text + zeilen).addTo(karte.map);
}

// ---- Adresse der Seite ----
function inAdresse(push) {
  const text = schreibe(z), ziel = `${location.pathname}${text ? "?" + text : ""}`;
  if (!push) return history.replaceState(history.state, "", ziel);
  const imFeld = !!ui.offen, stand = history.state;
  if (schreibart(stand, kern(lies(location.search)), kern(z), imFeld) === "neu") history.pushState(null, "", ziel);
  else history.replaceState(imFeld ? stand : null, "", ziel);
}
// Ausklappfeld öffnen und schließen samt seinem Eintrag im Verlauf (neu_verlauf.js)
let stillesZurueck = false;   // eigenes history.back() beim Schließen: das folgende popstate ändert nichts
function oeffneFeld(k) { if (!ui.offen) history.pushState(feldStand(kern(z)), "", location.href); ui.offen = k; }
function schliesseFeld() {
  ui.offen = null;
  if (feldUnberuehrt(history.state, kern(z))) { stillesZurueck = true; history.back(); } else if (history.state && history.state.feld) history.replaceState(null, "", location.href);
}

// ---- Suchmarken: Treffer der Suche auf die Häuser der Haustabelle legen ----
async function loese(m) {
  const k = markenSchluessel(m);
  if (markenSpeicher.has(k)) return markenSpeicher.get(k);
  const fertig = await loeseMarke(m, T, lader);
  // Namenssuche ohne jeden Treffer: Auswege mitgeben (ähnliche Schreibweisen, einzelne Wörter, Einträge anderer Art), die
  // Leiste bietet sie an (neu_leiste.js, leerHtml). Scheitert das Laden, bleibt die schlichte Meldung.
  if (fertig && m.art === "person" && fertig.personen && !fertig.personen.length && !fertig.fremd) fertig.leer = await leerHilfe(m.wert, lader).catch(() => null);
  // Adresse mit Hausnummer: die Häuser, die es gibt, statt der Straße in jedem Stadtteil
  const haeuser = fertig && fertig.leer ? hausVorschlaege(T, m.wert) : [];
  if (haeuser.length) fertig.leer = { varianten: [], woerter: [], andere: [...haeuser, ...fertig.leer.andere.filter((v) => !v.nr)].slice(0, 6) };
  if (fertig) markenSpeicher.set(k, fertig);
  return fertig;
}
// z.s → marken; eine Marke, die sich nicht auflösen lässt (Straße aus einem alten Paket), fällt mit Hinweis weg.
async function markenAufloesen() {
  const fertig = [];
  for (const m of z.s) {
    try { const x = await loese(m); if (x) fertig.push(x); } catch (f) { console.error(f); meldung("Die Suche ließ sich nicht ausführen. Bitte erneut versuchen."); }
  }
  marken = fertig; z.s = fertig.map((m) => ({ art: m.art, wert: m.wert }));
  ohneSucheFaerben();
}
// Ohne Suchmarken gibt es keine Färbung nach der Suche, auch nicht von Hand.
function ohneSucheFaerben() { if (!marken.length && z.farbe === "suche") z.hand = false; }
// Neue Suche: ersetzt die bisherigen Marken oder stellt sich daneben (hinzu).
async function suche(m, hinzu = false) {
  if (hinzu && z.s.length >= MAX_MARKEN && !z.s.some((x) => markenSchluessel(x) === markenSchluessel(m))) return meldung(`Höchstens ${MAX_MARKEN} Suchen nebeneinander.`);
  schliesseVorschlaege();
  inhalt.setAttribute("aria-busy", "true");
  let x;
  try { x = await loese(m); } catch (f) { console.error(f); x = null; }
  inhalt.removeAttribute("aria-busy");
  if (!x) return meldung("Die Suche ließ sich nicht ausführen. Bitte erneut versuchen.");
  const rest = hinzu ? z.s.filter((y) => markenSchluessel(y) !== markenSchluessel(m)) : [];
  z.s = rest.concat({ art: x.art, wert: x.wert });
  z.id = ""; z.punkt = ""; haus = null; punktListe = null;
  blattFrei();
  suchfeld.value = hinzu ? "" : x.text; $("#suche-leeren").hidden = !suchfeld.value;
  await markenAufloesen();
  neu({ push: true });
  return x;
}
// Enter sucht eine Person. Passt keine und gibt es genau einen Vorschlag anderer Art (Straße mit Hausnummer, Rubrik …), ist der
// gemeint und wird gleich genommen; bei mehreren bleibt die Wahl in der Meldung (Christos 2026-12-14, S02.F1).
async function ortStattPerson(q, x) {
  const ort = genauerOrt(q, (await vorschlaege(q, lader).catch(() => ({}))).orte);
  return ort && !(x && (x.personen || []).some((p) => falte(p.text.split(",")[0]) === falte(q))) ? ort : null;
}
async function sucheMitEnter(q) {
  meldungWeg();
  const marke = { art: "person", wert: q };
  const x = await loese(marke).catch(() => null), h = x && x.leer;
  // Genau der Name eines Stadtteils oder einer Zeche, und keine Person heißt so: „Katernberg“ meint nicht „Katernberger“
  const ort = await ortStattPerson(q, x);
  if (ort) return waehleVorschlag(ort);
  if (h && h.andere.length === 1 && !h.varianten.length) {
    await waehleVorschlag(h.andere[0]);
    return meldung(`Keine Person heißt „${q}“. Gezeigt wird: ${h.andere[0].gruppe} ${h.andere[0].text}.`);
  }
  return suche(marke);
}
// Vorschlag der Suche → Marke
function markeAus(v) {
  if (v.art === "strasse") return { art: "strasse", wert: `${v.name} (${v.ort})${v.artName === "1936" ? " [1936]" : ""}`, text: `${v.name} (${v.ort})` };
  if (v.art === "ohdab") return { art: "norm", wert: v.ohdab, text: v.text };
  if (v.art === "beruf") return { art: "beruf", wert: v.beruf };
  if (v.art === "eigentuemer") return { art: "eig", wert: v.name };
  if (v.art === "rubrik") return { art: "rub", wert: v.name };
  return { art: "person", wert: v.q || v.text };
}
// Stadtteil aus dem Suchfeld: setzt den Filter (mit „+“ zu den gewählten dazu); übrige Filter und Suchen bleiben.
function waehleStadtteil(name, hinzu) {
  schliesseVorschlaege(); blattFrei();
  z.wahl.stadtteil = hinzu ? [...new Set([...z.wahl.stadtteil, name])] : [name];
  z.id = ""; z.punkt = ""; haus = null; punktListe = null; karte.setzeAuswahlPunkt(null);
  suchfeld.value = marken.length === 1 ? marken[0].text : ""; $("#suche-leeren").hidden = !suchfeld.value;
  bereinige(T, MERKMALE, z.wahl);
  neu({ push: true });
}
// Zeche aus dem Suchfeld oder von der Startseite (?zeche=): Ebene einblenden, hinfahren, Fenster mit den Betriebsjahren öffnen.
async function zeigeZeche(name) {
  schliesseVorschlaege(); blattFrei();
  const geo = await lader.zechen().catch(() => null), f = geo && geo.features.find((x) => x.properties.name === name && x.properties.aktiv_1936 === true);
  if (!f) return meldung(`Die Zeche „${name}“ ist nicht auf der Karte.`);
  if (!z.zechen) { z.zechen = 1; karte.setzeZechen(1); zeichneSteuerung(); }
  suchfeld.value = marken.length === 1 ? marken[0].text : ""; $("#suche-leeren").hidden = !suchfeld.value;
  karte.map.once("moveend", () => karte.zeigePopup(f.geometry.coordinates, zechePopupHtml(f.properties)));
  karte.fliegeZu(f.geometry.coordinates, 15, kartenRand());
  inAdresse(false);
  ansage.sage(`Zeche ${name} auf der Karte.`);
}
async function waehleVorschlag(v, hinzu = false) {
  meldungWeg();
  if (v.art === "stadtteil") return waehleStadtteil(v.name, hinzu);
  if (v.art === "zeche") return zeigeZeche(v.name);
  if (v.art === "haus") { schliesseVorschlaege(); if (mobil()) suchfeld.blur(); return v.n > 1 ? zeigePunkt(v.h, false) : oeffneHaus(T.id[v.h]); }
  if (v.art === "person" || v.art === "firma") { schliesseVorschlaege(); return oeffneHaus(v.adressId, v.eintragId); }
  const x = await suche(markeAus(v), hinzu);
  // Straße mit Hausnummer (B03): das Haus mit dieser Nummer gleich öffnen
  if (x && v.art === "strasse" && v.nr) {
    // unter allen Häusern der Straße suchen, nicht nur in der Auswahl: ein gesetzter Filter soll das Haus nicht verstecken
    let h = -1;
    for (let k = 0; k < T.n && h < 0; k++) if (x.n[k] && hatNummer(T, k, v.nr, v.artName)) h = k;
    if (h >= 0) oeffneHaus(T.id[h]); else meldung(`Hausnummer ${v.nr} ist in dieser Straße nicht verortet; die Liste zeigt die Häuser der Straße.`);
  }
}

// ---- Vorschläge ----
let tippZeit = null, vorschlagLauf = 0;   // vorschlagLauf: nach dem Schließen öffnet eine noch laufende Abfrage die Liste nicht wieder
function schliesseVorschlaege() { vorschlagLauf++; clearTimeout(tippZeit); $("#vorschlaege").hidden = true; vorschlagListe = []; combobox.aktualisiere(); }
// Vorschläge als Combobox wie auf der Startseite (combobox.js): Der Fokus bleibt im Feld, Pfeiltasten markieren, Enter wählt,
// Umschalt+Enter stellt den Vorschlag neben die bisherige Suche (das „+“), Tab schließt die Liste.
const combobox = new Combobox(suchfeld, $("#vorschlaege"), {
  schliesse: () => schliesseVorschlaege(), auswahl: ".valle, .vwahl",
  dazu: (el) => { const plus = el.parentElement.querySelector(".vplus"); if (plus) plus.click(); return !!plus; },
  bleibtOffen: (el) => el.id === "suche-leeren" || el.id === "griff",
});
async function zeigeVorschlaege(q) {
  const el = $("#vorschlaege");
  if (falte(q).length < 2) return schliesseVorschlaege();
  const lauf = ++vorschlagLauf;
  let g;
  try { g = await vorschlaege(q, lader); } catch (f) { console.error(f); return schliesseVorschlaege(); }
  if (suchfeld.value !== q || lauf !== vorschlagLauf) return;   // inzwischen weitergetippt, gesucht oder geschlossen
  // Adresse von 1936 zuerst, wie in der Trefferliste
  for (const v of [...g.personen, ...g.firmen]) { const h = T ? T.nrVon.get(v.adressId) : undefined; if (h !== undefined) v.untertitel = [v.beruf, adressZeile(T, h)].filter(Boolean).join(" · "); }
  const haeuser = T ? hausVorschlaege(T, q) : [];
  if (haeuser.length) g = { ...g, haeuser, strassen: g.strassen.filter((x) => !x.nr), gesamt_strassen: 0 };
  const v = vorschlaegeHtml(g, q);
  vorschlagListe = v.liste;
  el.innerHTML = v.html; el.hidden = false; combobox.aktualisiere();
  const n = combobox.optionen().length;
  ansage.sage(n ? `${vorschlagAnsage(n)}${el.querySelector(".vplus") ? " Umschalt und Eingabetaste stellt einen Vorschlag dazu." : ""}` : "Keine Vorschläge. Eingabetaste sucht nach Personen.", { art: "vorschlaege" });
}

// ---- Rechnen und Zeichnen ----
const irgendwasGewaehlt = () => MERKMALE.some((m) => z.wahl[m.k].length) || marken.length > 0;
const filterAktiv = () => MERKMALE.some((m) => z.wahl[m.k].length);

function neu({ push = false, einpassen = true } = {}) {
  if (!z.hand) z.farbe = autoFarbe(z);   // Färbung folgt der Auswahl, solange sie niemand von Hand gewählt hat
  R = rechne(T, MERKMALE, z.wahl, marken);
  const P = punkte(T, MERKMALE, z.wahl, marken, R, z.farbe), stufe = T.code.stufe, hausgenau = stufe.werte.indexOf("haus");
  const features = new Array(R.treffer.length);
  for (let i = 0; i < features.length; i++) { const h = R.treffer[i]; features[i] = punktFeature(h, T.lng[h], T.lat[h], P.n[i], P.farbe[i], P.mehrfach[i], stufe.nr[h] !== hausgenau); }
  const km = merkmal(z.farbe), kw = km ? z.wahl[km.k] : [], menge = new Set(R.treffer), kuchen = kuchenMoeglich(km, kw) ? kuchenFeatures(T, km, kw, R.treffer, menge) : [];
  if (kuchen.length) { const mit = new Set(kuchen.map((f) => T.ort[f.properties.h])); for (const f of features) if (mit.has(T.ort[f.properties.h])) f.properties.q = 1; }
  karte.setzePunkte(features);
  const auswahl = R.treffer;
  karte.setzeRest(auswahl.length < T.n ? () => uebrige(T, auswahl).map((h) => [h, T.lng[h], T.lat[h]]) : null);
  karte.setzeKuchen(kuchen); kuchenDa = kuchen.length > 0; zeigeKuchenInfo();
  karte.setzeUmriss(z.wahl.stadtteil);
  S = { T, R, summe: summen(T, MERKMALE, z.wahl, marken, R), liste: nachAdresse(T, R.treffer), inAuswahl: new Set(R.treffer), wahl: z.wahl, marken, farbe: z.farbe, gleichstand: P.gleichstand, hjBild, namen,
    offen: ui.offen, facettensuche: ui.facettensuche, listeLaenge: 50 };
  // Häuser je einzelnem Eigentümer bei sonst gleicher Auswahl (Ausklappfeld und Legende)
  const einzel = einzelVon(T);
  S.einzelZahlen = einzel && einzel.werte.length ? einzelZahlen(T, z.wahl.besitz.length ? rechne(T, MERKMALE, { ...z.wahl, besitz: [] }, marken).treffer : R.treffer) : null;
  S.einzelZahl = S.einzelZahlen ? new Map(z.wahl.besitz.filter((w) => einzel.nr.has(w)).map((w) => [w, S.einzelZahlen[einzel.nr.get(w)]])) : null;
  ui.listeLaenge = 50;
  inAdresse(push);
  zeichne();
  if (einpassen) passeEin();
  if (irgendwasGewaehlt()) ansage.sage($("#summe") ? $("#summe").textContent : "", { nurNeu: true, art: "treffer" });
}
// Ändert sich die Stadtteilwahl oder die Suche, rückt die Karte auf die Auswahl; ohne beides bleibt der Ausschnitt.
function passeEin() {
  const stand = [...z.wahl.stadtteil].sort().join("|") + "§" + z.s.map(markenSchluessel).join("|");
  if (stand === rahmenStand) return;
  const erster = rahmenStand === null;
  rahmenStand = stand;
  if (erster && (z.c || z.id)) return;                    // geteilter Link mit Ausschnitt oder Haus: nicht wegspringen
  if (stand === "§") { if (!erster) karte.map.flyTo({ center: ESSEN_MITTE, zoom: 11, duration: 600 }); return; }
  if (R.treffer.length) karte.passePunkte([...R.treffer].map((h) => [T.lng[h], T.lat[h]]), kartenRand());
}

// Fokus über das Neuzeichnen retten: dasselbe Bedienelement (gleiches data-Attribut, gleicher Wert) bekommt ihn zurück.
const FOKUS_ATTRIBUTE = ["data-wert", "data-merkmal", "data-farbe", "data-weg", "data-suche-weg", "data-teil", "data-haus", "data-filter-auf", "data-leeren", "data-ausklapp-zu", "data-merken", "data-bild", "data-merkliste"];
function mitFokus(zeichnen) {
  const a = document.activeElement, id = a && a.id;
  const attr = a && a !== document.body ? FOKUS_ATTRIBUTE.find((x) => a.hasAttribute && a.hasAttribute(x)) : null;
  const sel = attr ? `[${attr}="${CSS.escape(a.getAttribute(attr))}"]` : null, ort = a && a.closest ? a.closest("#ausklapp, #auswahl, #sidebar") : null;
  zeichnen();
  if (id && document.getElementById(id)) { if (document.activeElement !== document.getElementById(id)) document.getElementById(id).focus({ preventScroll: true }); return; }
  if (sel && ort) (ort.querySelector(sel) || document.querySelector(sel))?.focus({ preventScroll: true });
}

function zeichne() {
  mitFokus(() => {
    S.offen = ui.offen; S.facettensuche = ui.facettensuche; S.listeLaenge = ui.listeLaenge; S.farbe = z.farbe; S.wahl = z.wahl; S.marken = marken;
    S.auswertung = ausKarte(z, marken);   // Adresse der Auswertung mit derselben Auswahl
    S.gemerkt = merkliste.anzahl();
    const detail = !!haus || !!punktListe;
    // Laptop: der Filterblock steht, sobald ein Filter gesetzt oder nach einem Merkmal gefärbt ist. Handy: nur auf Wunsch,
    // sonst füllte er das halbe Blatt; was gilt, zeigen die Marken über der Karte.
    const filterSichtbar = !detail && (ui.filterOffen || !!ui.offen || (!mobil() && (filterAktiv() || (z.farbe !== "" && z.farbe !== "suche"))));
    const gesetzt = MERKMALE.reduce((n, m) => n + z.wahl[m.k].length, 0);
    const auswahl = $("#auswahl");
    auswahl.innerHTML = markenHtml(S); auswahl.hidden = !irgendwasGewaehlt();
    document.body.classList.toggle("feld-offen", !!ui.offen);
    document.body.classList.toggle("mit-marken", irgendwasGewaehlt());
    $("#filterblock").hidden = !filterSichtbar;
    $("#filter-auf").hidden = filterSichtbar || detail || !(irgendwasGewaehlt() || z.farbe);   // im Startzustand steht der Knopf in den Einstiegen
    $("#filter-auf").textContent = `Filtern und einfärben${gesetzt ? ` (${gesetzt})` : ""} ›`;
    $("#filter-zu").hidden = !(filterSichtbar && (mobil() || !filterAktiv()));
    if (filterSichtbar) { $("#merkmale").innerHTML = merkmaleHtml(S); $("#einfaerben").innerHTML = einfaerbenHtml(S); }
    const start = !detail && !irgendwasGewaehlt() && !filterSichtbar && !z.farbe;
    if (haus) zeichneHaus();
    else if (punktListe) inhalt.innerHTML = punktListeHtml({ ...S, nurAuswahl: punktListe.nurAuswahl }, punktListe.haeuser);
    else if (start) inhalt.innerHTML = einstiegHtml(S);
    else inhalt.innerHTML = ergebnisHtml(S);
    zeichneAusklapp();
  });
}
function zeichneAusklapp() {
  const el = $("#ausklapp");
  if (!ui.offen) { el.hidden = true; el.innerHTML = ""; return; }
  S.offen = ui.offen; S.facettensuche = ui.facettensuche; S.klasse = ui.klasse;
  const scroll = el.querySelector(".werte") ? el.querySelector(".werte").scrollTop : 0;
  el.hidden = false; el.innerHTML = ausklappHtml(S);
  if (el.querySelector(".werte")) el.querySelector(".werte").scrollTop = scroll;
}

// ---- Auswahl ändern ----
function umschalten(k, wert) {
  const w = z.wahl[k], i = w.indexOf(wert);
  if (!irgendwasGewaehlt() && !ui.offen && !ui.filterOffen) blattFrei();   // Stadtteil aus den Einstiegen: Karte zeigen
  if (i >= 0) w.splice(i, 1); else w.push(wert);
  haus = null; punktListe = null; z.id = ""; z.punkt = ""; karte.setzeAuswahlPunkt(null);
  neu({ push: true });
}
function allesAufheben() {
  for (const m of MERKMALE) z.wahl[m.k] = [];
  z.s = []; marken = []; z.hand = false; z.id = ""; z.punkt = ""; haus = null; punktListe = null;
  ui.filterOffen = false; ui.offen = null; suchfeld.value = ""; $("#suche-leeren").hidden = true;
  karte.setzeAuswahlPunkt(null);
  neu({ push: true });
}

// ---- Kartenpunkt und Haus ----
function klickPunkt(h) {
  tipp.remove();
  const amOrt = T.amOrt[T.ort[h]].filter((x) => S.inAuswahl.has(x));
  if (amOrt.length > 1) return zeigePunkt(h, true);
  if (!amOrt.length && T.amOrt[T.ort[h]].length > 1) return zeigePunkt(h, false);   // graues Haus: alle Adressen an der Stelle
  oeffneHaus(T.id[h]);
}
// Liste der Häuser auf einem Kartenpunkt (B16). nurAuswahl: nur die Häuser der aktuellen Auswahl.
function zeigePunkt(h, nurAuswahl, push = true) {
  const alle = T.amOrt[T.ort[h]], inAuswahl = alle.filter((x) => S.inAuswahl.has(x));
  const liste = nurAuswahl && inAuswahl.length ? inAuswahl : alle;
  punktListe = { haeuser: [...liste].sort((a, b) => T.rang[a] - T.rang[b]), nurAuswahl: liste !== alle && liste.length < alle.length };
  haus = null; ui.offen = null; z.id = ""; z.punkt = T.id[h];
  karte.setzeAuswahlPunkt([T.lng[h], T.lat[h]]);
  inAdresse(push); zeichne();
  if (mobil()) setzeStufe("halb");
  inhalt.scrollTop = 0; inhalt.querySelector("h2")?.focus({ preventScroll: true });
}
async function oeffneHaus(id, eintragId = null, { push = true, fliegen = true, fokus = true } = {}) {
  try {
    id = await lader.hausId(id);   // alte Adress-ID eines zusammengeführten Hauses → Haus (B37)
    const [eig, eintraege, faksimile, steine] = await Promise.all([lader.adresse(id), lader.scherbe(id), lader.faksimile().catch(() => null), lader.stolpersteine().catch(() => null)]);
    if (!eig || !eintraege) return meldung("Dieses Haus ließ sich nicht laden.");
    const hv = eintragId ? eintraege.find((e) => String(e.id) === String(eintragId)) : null;
    const teile = z.wahl.teil;
    haus = { id, h: T.nrVon.get(id), eig, eintraege, faksimile, steine, gewaehlt: hv ? hv.id : null, reiter: hv ? hv.teil : teile.length === 1 ? teile[0] : "auto" };
    punktListe = null; ui.offen = null; z.punkt = ""; z.id = id + (hv ? `.${hv.id}` : "");
    schliesseVorschlaege();
    karte.setzeAuswahlPunkt([eig.lon, eig.lat], hv ? FARBEN[hv.teil] : null);
    if (fliegen) karte.fliegeZu([eig.lon, eig.lat], 16, kartenRand());
    inAdresse(push); zeichne();
    if (mobil()) setzeStufe("halb");
    const ziel = inhalt.querySelector(".eintrag.gewaehlt") || inhalt.querySelector(".eintrag.hervor") || inhalt.querySelector(".eintrag.passt");
    if (ziel) ziel.scrollIntoView({ block: "center" }); else inhalt.scrollTop = 0;
    if (fokus) inhalt.querySelector(".haus-kopf h2")?.focus({ preventScroll: true });
  } catch (f) { console.error(f); meldung("Daten konnten nicht geladen werden. Bitte erneut versuchen."); }
}
// Gruppen des Vergleichs für die Hausansicht (popup.js, gruppeFuerEintrag): Eigentümer- und Berufsmarken färben ihre Einträge.
const gruppenFuerHaus = () => (marken.length ? marken.map((m, i) => ({ schluessel: `${m.art}:${m.wert}`, name: m.text, farbe: i < MAX_GRUPPEN ? FARBEN.gruppen[i] : "#9ca3af" })) : null);
function zeichneHaus() {
  const { eig, eintraege, faksimile, steine, gewaehlt, reiter, h } = haus;
  const amOrt = h === undefined ? 0 : T.amOrt[T.ort[h]].length;
  inhalt.innerHTML = `<button type="button" class="zurueck" data-zurueck="1">‹ zurück${irgendwasGewaehlt() ? " zur Auswahl" : ""}</button>` +
    hausHtml(eig, eintraege, { faksimile, reiter, gruppen: gruppenFuerHaus(), stapel: amOrt, st: steine, gewaehlt, belege: T.belege });
  // Straße entlang: voriges und nächstes Haus derselben Straße, unter dem Kopf des Hauses
  if (h !== undefined) { strassen = strassen || strassenIndex(T); inhalt.querySelector(".haus-kopf")?.insertAdjacentHTML("afterend", strassenlaufHtml(strassenlauf(strassen, T, h), T)); }
  // Einträge, die zu den gewählten Werten oder zur Suche passen, bekommen eine Marke am Rand (Bergbau: kein Feld je Eintrag).
  const st = new Set(z.wahl.stellung), gr = new Set(z.wahl.hgruppe), br = new Set(z.wahl.branche);
  const rubriken = new Set(marken.filter((m) => m.art === "rub").map((m) => m.wert)), berufe = new Set(marken.filter((m) => m.art === "beruf").map((m) => m.wert));
  const personen = new Set(marken.flatMap((m) => (m.personen || []).filter((p) => p.h === h).map((p) => String(p.eintragId))));
  for (const e of eintraege) {
    const passt = (e.teil === "I" && (st.has(e.stellung || "unbestimmt") || gr.has(e.gruppe || "ungeprueft") || berufe.has(e.beruf))) ||
      (e.teil === "III" && (br.has(e.gewerbe_gruppe) || rubriken.has(e.rubrik))) || personen.has(String(e.id));
    if (passt) inhalt.querySelector(`#e-${CSS.escape(String(e.id))}`)?.classList.add("passt");
  }
}
async function zitatKopieren(knopf) {
  const { eig, eintraege, faksimile } = haus || {};
  const e = (eintraege || []).find((x) => String(x.id) === knopf.dataset.zitat);
  if (!e) return;
  // Der Link im Zitat nennt die veröffentlichte Kartenseite; sie öffnet dasselbe Haus.
  const link = new URL(`karte.html?id=${encodeURIComponent(`${eig.id}.${e.id}`)}`, location.href).href;
  const text = zitatText({ e, adresse: e.schreibung || eig.historisch || "", faksimile: faksimile ? faksimileUrl(faksimile[e.seite]) : null, karte: link });
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch { ok = false; }
  knopf.parentElement.querySelector(".zitat-text")?.remove();
  if (ok) { knopf.textContent = "Zitat kopiert"; knopf.setAttribute("role", "status"); clearTimeout(knopf._zeit); knopf._zeit = setTimeout(() => { knopf.textContent = "Zitat kopieren"; knopf.removeAttribute("role"); }, 2500); return; }
  const feld = Object.assign(document.createElement("textarea"), { className: "zitat-text", readOnly: true, value: text, rows: 4 });
  feld.setAttribute("aria-label", "Zitat zum Kopieren");
  knopf.parentElement.appendChild(feld); feld.focus(); feld.select();
}
function zurueck() {
  haus = null; punktListe = null; z.id = ""; z.punkt = "";
  karte.setzeAuswahlPunkt(null);
  inAdresse(true); zeichne();
  inhalt.scrollTop = 0;
}

// ---- Auswahl als CSV (exportcsv.js): bis 5.000 Einträge die Einträge selbst, darüber die Liste der Häuser ----
let exportLaeuft = false;
function zeigeExportFortschritt(text) {
  inhalt.querySelectorAll("[data-export]").forEach((b) => { if (text) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled"); });
  let el = inhalt.querySelector(".export-fortschritt");
  if (!text) { if (el) el.remove(); return; }
  if (!el) { el = Object.assign(document.createElement("div"), { className: "export-fortschritt laden" }); inhalt.querySelector(".exportzeile")?.after(el); }
  el.textContent = text;
}
async function exportiere(art) {
  if (exportLaeuft || !R || !R.treffer.length) return;
  exportLaeuft = true;
  let angesagt = false, anzeige = null;
  try {
    anzeige = exportFortschritt((text) => { zeigeExportFortschritt(text); if (text && !angesagt) { angesagt = true; ansage.sage("CSV wird zusammengestellt …", { art: "export" }); } });
    const menge = exportMenge(T, R, z.wahl, marken);
    const [eig, faksimile] = await Promise.all([lader.adressenKurz(menge.adressIds), lader.faksimile().catch(() => null)]);
    const csv = await csvAusTreffern(menge, lader, eig, { trenner: TRENNER[art] || ",", faksimile, karte: new URL("karte.html", location.href).href, fortschritt: anzeige.schritt });
    const n = exportName(z.wahl, marken);
    herunterladen(csv, dateiname(n.name, { vergleich: n.vergleich, filter: nurHaeuser(csv) ? [...n.filter, "haeuser"] : n.filter, art }));
    if (nurHaeuser(csv)) meldung(HAEUSER_HINWEIS);
    if (anzeige.ende()) ansage.sage("CSV ist fertig und wird heruntergeladen.", { art: "export" });
  } catch (f) {
    if (anzeige) anzeige.ende();
    console.error("CSV-Export fehlgeschlagen", f);
    meldung("CSV konnte nicht zusammengestellt werden: Daten nicht geladen. Bitte erneut versuchen.");
  } finally { exportLaeuft = false; }
}

// ---- Merkliste (merkliste_feld.js) und Bild der Karte (bild.js) ----
// Die Auswahl in Worten: Zeilen für Bild und Merkliste.
const auswahlInWorten = () => auswahlZeilen(MERKMALE, z.wahl, (m, w) => wertText(m, w, namen), marken);
// Wo der Kartenausschnitt liegt, damit zwei Einträge mit derselben Auswahl unterscheidbar sind: Stadtteil des Hauses, das der
// Kartenmitte am nächsten liegt. Von fern (ganze Stadt im Blick) nichts.
function ausschnittText() {
  if (!T || !z.c || z.z === null || z.z < 12.5) return "";
  const [x, y] = z.c, f = Math.cos(y * Math.PI / 180);
  let best = -1, d = Infinity;
  for (let h = 0; h < T.n; h++) { const a = (T.lng[h] - x) * f, b = T.lat[h] - y, q = a * a + b * b; if (q < d && T.code.stadtteil.nr[h]) { d = q; best = h; } }
  return best < 0 ? "" : `; Ausschnitt: ${T.code.stadtteil.werte[T.code.stadtteil.nr[best]]}${z.z >= 16.5 ? " (Straßennähe)" : ""}`;
}
const merkliste = merklisteEinrichten({
  seite: "karte",
  // Gemerkt wird die Adresse, wie sie oben steht: Auswahl, Einfärbung, Kartenausschnitt, Kartenebenen.
  aktuell: () => { const zeilen = auswahlInWorten(); return { q: location.search, name: vorschlagName(zeilen), beschreibung: (zeilen.join("; ") || "ganze Stadt, alle verorteten Häuser") + ausschnittText() }; },
  beiAenderung: () => { if (S) zeichne(); },
});
// Sichtbarer Teil der Karte: ohne den Streifen unter Leiste und Ausklappfeld (Laptop) bzw. unter dem Blatt (Handy).
function bildAusschnitt() {
  const k = $("#karte").getBoundingClientRect();
  const links = mobil() ? k.left : Math.min(kartenRand().left, k.right - 200);
  let unten = mobil() ? sidebar.getBoundingClientRect().top : k.bottom;
  if (unten - k.top < 180) unten = k.bottom;                // Blatt ganz offen: die Karte dahinter nehmen
  return { x: links - k.left, y: 0, b: k.right - links, h: unten - k.top };
}
// Bild bei zwei bis vier gewählten Stadtteilen: je Stadtteil ein Feld statt des Ausschnitts. Aus der Nähe (Kuchen sichtbar)
// will man den Ausschnitt, den man vor sich hat; dann bleibt es beim einen Bild.
async function felderFuersBild() {
  const teile = z.wahl.stadtteil, m = merkmal(z.farbe);
  if (teile.length < 2 || teile.length > MAX_FELDER || kuchenSichtbar()) return null;
  const geo = await fetch(STADTTEILE_GEO).then((r) => { if (!r.ok) throw new Error(`Stadtteilgrenzen: ${r.status}`); return r.json(); });
  const mitBalken = m && m.k in FEHLWERT, gewaehlt = mitBalken ? z.wahl[m.k] : [];
  const stadt = mitBalken && (m.k !== "hgruppe" || gewaehlt.length) ? verteilungIn(T, MERKMALE, z.wahl, marken, m, null) : null;
  const st = T.code.stadtteil, punkte = karte._punkte.features;
  // Weitere Filter neben Stadtteil und Farbmerkmal engen auch die Grundlage der Balken ein; das steht dann dabei.
  const weitere = marken.length > 0 || MERKMALE.some((x) => x.k !== "stadtteil" && x !== m && z.wahl[x.k].length);
  const ohneWahl = !weitere && !(m && z.wahl[m.k].length), quoten = [];
  const felder = teile.map((name) => {
    const nr = st.werte.indexOf(name), grenze = geo.features.find((f) => f.properties.id === name);
    if (!grenze) throw new Error(`Keine Grenze für den Stadtteil ${name}`);
    const eng = rechne(T, MERKMALE, { ...z.wahl, stadtteil: [name] }, marken).treffer, stellen = new Set(Array.from(eng, (h) => T.ort[h])).size;
    const hier = stadt ? verteilungIn(T, MERKMALE, z.wahl, marken, m, name) : null;
    if (hier && hier.summe + hier.fehl) quoten.push([name, hier.fehl / (hier.summe + hier.fehl)]);
    return { vorbild: karte.map, titel: name, rahmen: rahmenVon(grenze.geometry),
      zeilen: [!eng.length ? "Kein Haus der Auswahl in diesem Stadtteil" : `${zahlText(eng.length)} ${eng.length === 1 ? "Haus" : "Häuser"}${ohneWahl ? "" : " der Auswahl"} an ${zahlText(stellen)} ${stellen === 1 ? "Stelle" : "Stellen"} der Karte`],
      // Nur die Häuser und der Umriss dieses Stadtteils: Nachbarn aus der Auswahl gehören in ihr eigenes Feld, die Balken auch.
      bereite: (map) => {
        map.getSource("punkte").setData({ type: "FeatureCollection", features: punkte.filter((f) => st.nr[f.properties.h] === nr) });
        map.setFilter("stadtteil-umriss", ["in", ["get", "id"], ["literal", [name]]]);
      },
      balken: hier && hier.summe ? { titel: "Anteile", reihen: balkenFuer(m, gewaehlt, hier, stadt, namen),
        hinweis: `Grundlage: ${zahlText(hier.summe)} Personen mit bestimmbarer Angabe in ${weitere ? `den ${zahlText(hier.haeuser)} Häusern, auf die die übrige Auswahl zutrifft` : `allen ${zahlText(hier.haeuser)} Häusern des Stadtteils`}. Strich = ${weitere ? "dieselbe Auswahl in der ganzen Stadt" : "ganze Stadt"}.` } : null };
  });
  const thema = gewaehlt.length ? undListe(gewaehlt.map((w) => kurzText(m, w, namen))) : m ? m.titel : "Häuser des Adressbuchs";
  const fehl = stadt && stadt.summe + stadt.fehl ? [{ titel: m.titel, quoten: [...quoten, [weitere ? "dieselbe Auswahl in der ganzen Stadt" : "ganze Stadt", stadt.fehl / (stadt.summe + stadt.fehl)]],
    zusatz: m.k === "stellung" && !gewaehlt.length ? "Selbständige: Handwerk, Handel, Gastgewerbe. Kaufleute: selbständig oder angestellt, aus der Angabe nicht zu entscheiden. Freie Berufe mit Akademikern, Unternehmer mit Leitenden." : "" }] : [];
  return { felder, titel: `${thema} in ${undListe(teile)}, Essen 1936`, fehl };
}
// Legende für das Blatt je Stadtteil: ohne die Häuserzahlen der Leiste (sie zählen Häuser, in denen ein Wert vorkommt, nicht gefärbte
// Punkte) und ohne das Zeichen „hausgenau“, das wie „unbestimmt“ aussieht; dafür mit der Grenzlinie.
// Was die Balken schon mit Farbe und Namen zeigen, steht nicht noch einmal da (farben: deren Farben).
function blattLegende(l, farben) {
  const gleich = (a) => { const c = document.createElement("i"); c.style.color = a; return c.style.color; }, inBalken = new Set(farben.map(gleich));
  return { ...l, titel: farben.length ? "Punkte auf der Karte" : l.titel, hinweise: [l.hinweise.filter((t) => !/^Zahl =/.test(t)).map((t) => (farben.length ? t.replace(/^Farbe: /, "Farben wie in den Balken: ") : t)).join(" ")],
    eintraege: [...l.eintraege.filter((e) => e.form !== "voll" /* auch „übriges Haus“: im Blatt je Stadtteil fehlt die Ebene */ && !inBalken.has(gleich(e.farbe))).map(({ zahl, ...e }) => e), { form: "linie", text: "heutige Grenze des Stadtteils" }] };
}
let bildLaeuft = false;
async function bildExport() {
  if (bildLaeuft || !S) return;
  bildLaeuft = true;
  const knopf = inhalt.querySelector("[data-bild]");
  if (knopf) knopf.setAttribute("aria-disabled", "true");
  ansage.sage("Bild der Karte wird erstellt …", { art: "export" });
  try {
    const zeilen = auswahlInWorten(), heute = new Date(), zwei = (n) => String(n).padStart(2, "0");
    const legende = document.createElement("div");
    legende.innerHTML = legendeHtml({ ...S, nah: kuchenSichtbar(), restBild: karte.restSichtbar() });                     // dieselbe Legende wie in der Leiste
    const summe = $("#summe") ? $("#summe").textContent.replace(/\s+/g, " ").trim() : "";
    const mehr = await felderFuersBild(), ohne = ["stadtplan-1935"], datum = `${zwei(heute.getDate())}.${zwei(heute.getMonth() + 1)}.${heute.getFullYear()}`;
    const daten = `Daten: ${QUELLE}; Transkription: Verein für Computergenealogie, CC BY-SA 4.0${datenstand ? `; Datenstand ${datenstand}` : ""}.`;
    let blatt;
    if (mehr) {
      const flaeche = await zeichneFelder(mehr.felder, { ohneEbenen: [...ohne, "punkte-rest"] }), grund = grundkartenQuellen(karte.map, ohne);
      blatt = fasseEin(flaeche, { titel: mehr.titel, zeilen: zeilen.filter((t) => !t.startsWith("Stadtteil:")), legende: blattLegende(legendeAus(legende), (mehr.felder.find((f) => f.balken) || { balken: { reihen: [] } }).balken.reihen.map((r) => r.farbe)), schrift: flaeche.schrift,
        hinweise: hinweisBlock({ fehl: mehr.fehl, punkte: true, stand: datenstand, datum, adresse: lesbareAdresse(`${location.origin}${location.pathname}?${schreibe(ohneAusschnitt(z))}`) }),
        quelle: [quellenZeile(QUELLE, TRANSKRIPTION, grund)] });
    } else {
      blatt = await kartenblatt({
        map: karte.map, ausschnitt: bildAusschnitt(),
        titel: `Essen 1936: ${vorschlagName(zeilen)}`,
        zeilen: [...zeilen, summe].filter(Boolean),
        legende: legendeAus(legende),
        quelle: [`${daten} ${kuchenSichtbar() ? "Ein Kuchenstück ist eine im Einwohnerverzeichnis eingetragene Person (in der Regel der Haushaltsvorstand), nicht jeder Bewohner." : "Ein Punkt ist ein Haus des Adressbuchs auf der heutigen Karte."}`,
          `Erstellt am ${datum}: ${lesbareAdresse(location.href)}`],
        ohneEbenen: ohne, ohneQuellen: ohne,
      });
    }
    await ladeBild(blatt, dateiName("karte", vorschlagName(zeilen), `${heute.getFullYear()}-${zwei(heute.getMonth() + 1)}-${zwei(heute.getDate())}`));
    ansage.sage("Das Bild ist fertig und wird heruntergeladen.", { art: "export" });
    if (z.plan > 0) meldung("Der Stadtplan 1935 ist im Bild nicht enthalten: Ob er in heruntergeladenen Bildern gezeigt werden darf, ist noch nicht geklärt.");
  } catch (f) {
    console.error("Bildexport fehlgeschlagen", f);
    meldung("Das Bild konnte nicht erstellt werden. Bitte erneut versuchen.");
  } finally {
    bildLaeuft = false;
    inhalt.querySelector("[data-bild]")?.removeAttribute("aria-disabled");
  }
}

// ---- Kartenebenen rechts (steuerung.js): Grundkarte, Zechen, Stadtplan 1935 ----
function zeichneSteuerung() {
  const s = $("#steuerung");
  if (!s.querySelector(".ebenenfeld")) {
    s.innerHTML = steuerungHtml(z, { offen: ui.feldOffen, plan: PLAN_FREIGEGEBEN, planFehler, planLaedt });
    s.querySelector("[data-feld]").onclick = () => { ui.feldOffen = !ui.feldOffen; zeichneSteuerung(); };
    s.querySelectorAll("[data-karte]").forEach((b) => { b.onclick = () => { if (z.karte !== b.dataset.karte) { z.karte = b.dataset.karte; schreibeKarteSpeicher(z.karte); karte.zustand = z; karte.setzeStil(z.karte); inAdresse(false); zeichneSteuerung(); } }; });
    s.querySelector("[data-zechen]").onclick = () => { z.zechen = z.zechen ? 0 : 1; karte.setzeZechen(z.zechen); inAdresse(false); zeichneSteuerung(); };
    const p = s.querySelector("[data-plan]");
    if (p) {
      let warte = null;
      const uebernehmen = () => { clearTimeout(warte); const w = Math.round(p.value * 100) / 100; if (w > 0) letztePlanDeckkraft = w; if (w !== z.plan) setzePlan(w); };
      p.oninput = () => { karte.setzePlan(+p.value); s.querySelector(".prozent").textContent = `${Math.round(p.value * 100)} %`; clearTimeout(warte); warte = setTimeout(uebernehmen, 300); };
      p.onchange = uebernehmen;
    }
    const ps = s.querySelector("[data-plan-schalter]");
    if (ps) ps.onclick = () => { if (z.plan > 0) { letztePlanDeckkraft = z.plan; setzePlan(0); } else setzePlan(letztePlanDeckkraft); };
  }
  const knopf = s.querySelector("[data-feld]");
  knopf.classList.toggle("aktiv", abweichend(z)); knopf.setAttribute("aria-expanded", String(ui.feldOffen));
  s.querySelector(".ebenenfeld").hidden = !ui.feldOffen;
  s.querySelectorAll("[data-karte]").forEach((b) => b.setAttribute("aria-pressed", String(z.karte === b.dataset.karte)));
  s.querySelector("[data-zechen]").setAttribute("aria-pressed", String(!!z.zechen));
  s.querySelector("[data-plan-schalter]")?.setAttribute("aria-pressed", String(z.plan > 0));
  const p = s.querySelector("[data-plan]");
  if (p) { if (document.activeElement !== p) p.value = z.plan; s.querySelector(".prozent").textContent = `${Math.round(z.plan * 100)} %`; }
  const pf = s.querySelector(".planfehler"); if (pf) pf.hidden = !planFehler;
  const pl = s.querySelector(".planlaedt"); if (pl) pl.hidden = !planLaedt;
  s.querySelector("[data-plan-schalter]")?.setAttribute("aria-busy", String(planLaedt));
}
function setzePlan(w) { z.plan = w; karte.zustand = z; karte.setzePlan(w); inAdresse(false); zeichneSteuerung(); }

// ---- Bedienung ----
const teile = (text) => { const i = text.indexOf(":"); return [text.slice(0, i), text.slice(i + 1)]; };
document.addEventListener("click", (ev) => {
  const b = (sel) => ev.target.closest(sel);
  let x;
  if ((x = b("[data-vorschlag-plus]"))) return waehleVorschlag(vorschlagListe[+x.dataset.vorschlagPlus], true);
  if ((x = b("[data-vorschlag]"))) return waehleVorschlag(vorschlagListe[+x.dataset.vorschlag]);
  if (b("[data-alle-personen]")) { const q = suchfeld.value.trim(); return suche({ art: "person", wert: q }); }
  if ((x = b("[data-beispiel]"))) { suchfeld.value = x.dataset.beispiel; $("#suche-leeren").hidden = false; suchfeld.focus(); return zeigeVorschlaege(suchfeld.value); }
  if (b("#suche-leeren")) { suchfeld.value = ""; $("#suche-leeren").hidden = true; schliesseVorschlaege(); return suchfeld.focus(); }
  if (!b(".suchfeld")) schliesseVorschlaege();
  if (!b("#steuerung") && ui.feldOffen) { ui.feldOffen = false; zeichneSteuerung(); }
  if (b("[data-filter-auf]")) { ui.filterOffen = true; zeichne(); return $("[data-merkmal]")?.focus({ preventScroll: true }); }
  if (b("#filter-zu")) { ui.filterOffen = false; ui.offen = null; if (z.farbe !== "suche" && !mobil()) z.hand = false; return neu({ push: true, einpassen: false }); }
  if ((x = b("[data-merkmal]"))) { ui.filterOffen = true; if (ui.offen === x.dataset.merkmal) schliesseFeld(); else oeffneFeld(x.dataset.merkmal); ui.facettensuche = ""; zeichne(); if (ui.offen) $("#ausklapp-titel")?.focus({ preventScroll: true }); return; }
  if ((x = b("[data-klasse]"))) { const k = x.dataset.klasse; ui.klasse = ui.klasse === k ? "" : k; zeichneAusklapp(); return $(`[data-klasse="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); }
  if (b("[data-ausklapp-zu]")) { const k = ui.offen; schliesseFeld(); zeichne(); return $(`[data-merkmal="${k}"]`)?.focus({ preventScroll: true }); }
  if ((x = b("[data-wert]"))) return umschalten(...teile(x.dataset.wert));
  if ((x = b("[data-weg]"))) return umschalten(...teile(x.dataset.weg));
  if ((x = b("[data-suche-weg]"))) {
    z.s.splice(+x.dataset.sucheWeg, 1); marken.splice(+x.dataset.sucheWeg, 1);
    if (!marken.length) { ohneSucheFaerben(); suchfeld.value = ""; $("#suche-leeren").hidden = true; }
    haus = null; punktListe = null; z.id = ""; z.punkt = ""; karte.setzeAuswahlPunkt(null);
    return neu({ push: true });
  }
  if ((x = b("[data-leeren]"))) { z.wahl[x.dataset.leeren] = []; return neu({ push: true }); }
  if (b("[data-alles-weg]")) return allesAufheben();
  if ((x = b("[data-farbe]"))) { setzeFarbe(z, x.dataset.farbe); return neu({ push: true, einpassen: false }); }
  if (b("[data-mehr]")) { ui.listeLaenge += 50; return zeichne(); }
  if ((x = b("[data-export]"))) return exportiere(x.dataset.export);
  if (b("#inhalt [data-merken]")) return merkliste.merke();
  if (b("#inhalt [data-bild]")) return bildExport();
  if (b("#inhalt [data-merkliste]")) return merkliste.oeffne();
  if ((x = b("[data-hilfe-q]"))) return suche({ art: "person", wert: x.dataset.hilfeQ });
  if ((x = b("[data-hilfe-wahl]"))) { const v = marken[0] && marken[0].leer ? marken[0].leer.andere[+x.dataset.hilfeWahl] : null; return v ? waehleVorschlag(v) : undefined; }
  // Straße entlang: der Fokus bleibt auf dem Knopf derselben Richtung, damit sich die Straße mit Enter abgehen lässt
  if ((x = b("[data-lauf]"))) { const r = x.dataset.lauf; return oeffneHaus(T.id[+x.dataset.haus], null, { fokus: false }).then(() => (inhalt.querySelector(`[data-lauf="${r}"]`) || inhalt.querySelector(".haus-kopf h2"))?.focus({ preventScroll: true })); }
  if ((x = b("[data-haus]"))) return oeffneHaus(T.id[+x.dataset.haus], x.dataset.eintrag || null);
  if (b("[data-zurueck]")) return zurueck();
  // Hausansicht (popup.js): Reiter, Zitat, dieselbe Person in einem anderen Teil, Eigentümer oder Beruf als Suche, Kartenpunkt
  if ((x = b("#inhalt [data-teil]")) && haus) { haus.reiter = x.dataset.teil; zeichne(); inhalt.scrollTop = 0; return; }
  if ((x = b("[data-zitat]"))) return zitatKopieren(x);
  if ((x = b("[data-person]")) && haus) return oeffneHaus(haus.id, x.dataset.person);
  if ((x = b("[data-stapel]")) && haus && haus.h !== undefined) return zeigePunkt(haus.h, false);
  if ((x = b("#inhalt [data-schluessel]"))) { const m = teile(x.dataset.schluessel); return suche({ art: m[0], wert: m[1] }); }
});
document.addEventListener("input", (ev) => {
  if (ev.target === suchfeld) { blattHoch(); const q = suchfeld.value; $("#suche-leeren").hidden = !q; clearTimeout(tippZeit); tippZeit = setTimeout(() => zeigeVorschlaege(q), 160); }
  if (ev.target.id === "facettensuche") { ui.facettensuche = ev.target.value; mitFokus(() => zeichneAusklapp()); const f = $("#facettensuche"); if (f) f.setSelectionRange(f.value.length, f.value.length); }
});
document.addEventListener("keydown", (ev) => {
  if (ev.defaultPrevented) return;   // die Combobox hat Pfeiltaste oder Enter schon verwendet
  const offen = !$("#vorschlaege").hidden;
  if (ev.key === "Enter" && ev.target === suchfeld) {
    const q = suchfeld.value.trim();
    if (falte(q).length >= 2) { clearTimeout(tippZeit); sucheMitEnter(q); }
    return;
  }
  if (ev.key === "Escape") {
    if (offen) return schliesseVorschlaege();
    if (ui.feldOffen) { ui.feldOffen = false; return zeichneSteuerung(); }
    if (ui.offen) { const k = ui.offen; schliesseFeld(); zeichne(); $(`[data-merkmal="${k}"]`)?.focus({ preventScroll: true }); }
  }
});
// Zurück-Taste und geänderte Adresse: Zustand neu lesen
window.addEventListener("popstate", async () => {
  if (!T) return;
  meldungWeg();
  if (stillesZurueck) { stillesZurueck = false; return inAdresse(false); }
  if (ui.offen) {   // offenes Ausklappfeld: „Zurück“ schließt es, die Auswahl bleibt und bekommt ihren eigenen Eintrag
    const k = ui.offen; ui.offen = null;
    if (!irgendwasGewaehlt() && !z.farbe) ui.filterOffen = false;   // vom Startbild aus geöffnet: dorthin zurück
    inAdresse(true); zeichne();
    return $(`[data-merkmal="${k}"]`)?.focus({ preventScroll: true });
  }
  if (history.state && history.state.feld) history.replaceState(null, "", location.href);   // vorwärts zum Eintrag eines Felds, das zu ist
  const karteWar = z.karte; z = lies(location.search); if (z.karte !== karteWar) karte.setzeStil(z.karte); await ausZustand(false);
});

// Zustand aus der Adresse auf die Seite legen: Suchmarken auflösen, rechnen, Haus oder Punktliste öffnen.
async function ausZustand(erstesMal) {
  karte.zustand = z; karte.setzePlan(z.plan); karte.setzeZechen(z.zechen);
  if (z.alt && z.alt.q) {
    // Freitext eines alten Links: eine Straße genau dieses Namens, sonst die Personensuche
    const q = z.alt.q, ort = (/\(([^()]+)\)\s*$/.exec(q) || ["", ""])[1];
    z.alt = null;
    // „Schützenbahn 56 (Ostviertel)“ von der Startseite: das Haus selbst, wenn die Adresse genau eine Stelle meint
    const st = T.code.stadtteil, haeuser = hausVorschlaege(T, q.replace(/\s*\([^()]+\)\s*$/, "")).filter((v) => !ort || st.werte[st.nr[v.h]] === ort);
    if (haeuser.length === 1 && !z.id) { if (haeuser[0].n > 1) z.punkt = T.id[haeuser[0].h]; else z.id = T.id[haeuser[0].h]; }
    else {
      const g = await vorschlaege(q, lader).catch(() => null), str = g && g.strassen.find((v) => falte(v.text) === falte(q));
      const marke = { art: "person", wert: q }, platz = str ? null : await ortStattPerson(q, await loese(marke).catch(() => null));
      if (platz && platz.art === "stadtteil") z.wahl.stadtteil = [platz.name];
      else if (platz) { z.zeche = platz.name; z.zechen = 1; karte.setzeZechen(1); }
      else z.s = [str ? { art: "strasse", wert: markeAus(str).wert } : marke];
    }
  }
  await markenAufloesen();
  const unbekannt = bereinige(T, MERKMALE, z.wahl);
  if (unbekannt.length) meldung(`Nicht gefunden und deshalb nicht gewählt: ${unbekannt.join("; ")}.`);
  suchfeld.value = marken.length === 1 ? marken[0].text : ""; $("#suche-leeren").hidden = !suchfeld.value;
  haus = null; punktListe = null; ui.offen = null;
  if (!irgendwasGewaehlt() && !z.farbe) ui.filterOffen = false;   // zurück bis zum Anfang: wieder die Einstiege
  const [hausId, eintragId] = z.id ? z.id.split(".") : ["", ""], punkt = z.punkt;
  neu({ einpassen: !(z.id || z.punkt || (erstesMal && z.c)) });
  zeichneSteuerung();
  if (hausId) await oeffneHaus(hausId, eintragId || null, { push: false, fliegen: erstesMal && !z.c, fokus: false });
  else if (punkt && T.nrVon.has(punkt)) zeigePunkt(T.nrVon.get(punkt), true, false);
  else karte.setzeAuswahlPunkt(null);
}

// Geteilter Link auf eine Flächenansicht der bisherigen Karte (?ansicht=): sagen, warum hier keine Fläche steht, und den Weg zeigen.
const sprung = location.hash;   // gleich merken: das erste Zeichnen schreibt die Adresse neu, ohne den Teil hinter #
const ansichtParam = new URLSearchParams(location.search).get("ansicht");
function alteAnsicht() {
  if (!ansichtParam) return;
  const a = dekodiereOderNull(ansichtParam), ziel = a ? linkStellung(a) : null, gleich = ziel && ziel.startsWith("auswertung.html");
  meldungen.zeige("ansicht", gleich ? "Dieser Link zeigte Flächen nach Stadtteil. Sie stehen jetzt in der Auswertung." : "Dieser Link zeigte eine Flächenansicht der früheren Karte, die es so nicht mehr gibt. Flächen nach Stadtteil zeigt die Auswertung.",
    { aktion: { text: "Auswertung öffnen", fn: () => { location.href = gleich ? ziel : "auswertung.html"; } } });
}

async function start() {
  try {
    const [tabelle, hg, kz] = await Promise.all([ladeHaustabelle(), lader.hauptgruppen().catch(() => null), lader.kennzahlen().catch(() => null)]);
    T = tabelle; namen = hg || {};
    lader.faksimile().then((f) => { hjBild = faksimileUrl(f && f["I-186"]); if (S) { S.hjBild = hjBild; if (marken.some((m) => m.hinweisHJ)) zeichne(); } }).catch(() => {});
    if (kz) datenstand = kz.stand || "";
    if (kz) $("#vermerk").textContent = `Work in progress · Datenstand ${kz.stand} · ${kz.stufen.haus} % hausgenau`;
    await karte.bereit();
    if (history.state && history.state.feld) history.replaceState(null, "", location.href);   // neu geladen bei offenem Feld
    await ausZustand(true);
    alteAnsicht();
    if (z.zeche) zeigeZeche(z.zeche);
    if (z.entfallen.length) meldungen.zeige("entfallen", `Dieser Link schränkte die frühere Karte ein (${z.entfallen.join("; ")}). Das gibt es hier nicht: Die Karte zeigt mehr Häuser, als der Link meinte. Die Auswertung bietet dafür die Filter „Verortung“ und „Prüfstand“.`);
    // Kachel „Stadtteil wählen“ der Startseite (karte.html#stadtteil)
    if (sprung === "#stadtteil" && !irgendwasGewaehlt()) { ui.filterOffen = true; oeffneFeld("stadtteil"); zeichne(); }
  } catch (f) {
    console.error(f);
    inhalt.innerHTML = `<div class="hinweis warn">Die Daten der Karte konnten nicht geladen werden. Bitte die Seite neu laden.</div>`;
    ansage.sage("Die Daten der Karte konnten nicht geladen werden.");
  }
}
start();
// Für Sichtprüfungen: ?debug=1 legt Zustand und Tabelle auf window.
if (new URLSearchParams(location.search).has("debug")) window.__neu = { get z() { return z; }, get T() { return T; }, get R() { return R; }, get marken() { return marken; }, leer };
