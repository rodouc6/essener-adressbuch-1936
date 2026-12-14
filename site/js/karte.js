import { STILE, FARBEN, STADTPLAN_EXPORT, ESSEN_MITTE, ESSEN_RAHMEN, DATEN, PLAN_FREIGEGEBEN, VERSION, BLATT_MEDIA } from "./konfig.js";

// Cache-Busting wie im Lader: Versionsmarke an den GeoJSON-Quellen, lokal ("dev") keine.
const MARKE = VERSION && VERSION !== "dev" ? `?v=${VERSION}` : "";
import { esc, schriftFarbe } from "./popup.js";
import { gruppenZuordnung } from "./vergleich.js";
import { popupAnker, popupVersatz } from "./popuplage.js";
import { abbilden, konturFarbe, hell } from "./kontur.js";
import { fehlerQuelle } from "./meldungen.js";

const WIKIPEDIA_QUELLE = /^https:\/\/de\.wikipedia\.org\//;

const RADIUS = ["interpolate", ["linear"], ["ln", ["max", ["var", "n"], 1]], 0, 4, Math.log(100), 10];
// Themenebenen: aus der Vogelperspektive feine Punkte, ab Zoom 14 die Größe nach Zahl der Einträge (Spec Themenkacheln §3).
const RADIUS_THEMA = ["interpolate", ["linear"], ["zoom"], 10, 1, 12, 2, 14, RADIUS];
// Symbolgröße = Radius / 16, aber der "zoom"-Ausdruck muss außen bleiben (MapLibre erlaubt kein "/" darüber).
const ICON_THEMA = ["interpolate", ["linear"], ["zoom"], 10, 1 / 16, 12, 2 / 16, 14, ["/", RADIUS, 16]];
// Suchtreffer und Vergleichsgruppen (B21): nie kleiner als TREFFER_MIN px, darüber nach Zahl der Treffer im Haus; die
// übrigen Adresspunkte werden während einer Suche auf höchstens GRUND_MAX px zurückgenommen — so liegen Treffer
// in jeder Zoomstufe mindestens so groß wie die gedimmten Grundpunkte.
const TREFFER_MIN = 6;
const GRUND_MAX = 4;
const RADIUS_TREFFER = ["max", TREFFER_MIN, RADIUS];
const RADIUS_GEDIMMT = ["min", GRUND_MAX, RADIUS];
const RADIUS_THEMA_GEDIMMT = ["interpolate", ["linear"], ["zoom"], 10, 1, 12, 2, 14, RADIUS_GEDIMMT];
const ICON_THEMA_GEDIMMT = ["interpolate", ["linear"], ["zoom"], 10, 1 / 16, 12, 2 / 16, 14, ["/", RADIUS_GEDIMMT, 16]];
const THEMA_EBENEN = ["thema-haus", "thema-ungenau", "thema-auswahl"];
const TREFFER_EBENEN = ["treffer-haus", "treffer-ungenau", "treffer-nr"];

function summeAktiv(ebenen) {
  // Summe der Einträge über die aktiven Ebenen als Ausdruck
  return ["+", ...ebenen.map((e) => ["coalesce", ["get", `n_${e}`], 0])];
}

async function ladeIcon(map, name, url, sdf) {
  const img = new Image(64, 64);
  await new Promise((ok, nein) => { img.onload = ok; img.onerror = nein; img.src = url; });
  if (!map.hasImage(name)) map.addImage(name, img, { sdf, pixelRatio: 2 });
}

// Popup einer Zeche. Betriebsjahre stammen aus dem Wikipedia-Artikel (ersatzweise der Liste); weicht die
// Liste ab, wird das gesagt statt eine Angabe als sicher zu zeigen. Nur auf de.wikipedia.org verlinken —
// quelle ist Rohdaten aus der Kuratierung, kein beliebiges Ziel soll unbeaufsichtigt verlinkt werden (I1).
export function zechePopupHtml(p) {
  const jahre = p.jahre_unbekannt ? "Betriebsjahre unbekannt" : `in Betrieb ${esc(p.betrieb_von)}–${esc(p.betrieb_bis)}`;
  const widerspruch = p.jahre_widerspruch
    ? `<br><small>Wikipedia-Liste abweichend: ${esc(p.liste_von)}–${esc(p.liste_bis)}</small>` : "";
  const plan = p.plan_1935 ? `<br><small>Stadtplan 1935: „${esc(p.plan_1935)}“</small>` : "";
  const link = p.quelle && WIKIPEDIA_QUELLE.test(p.quelle)
    ? `<br><a href="${esc(p.quelle)}" target="_blank" rel="noopener">Wikipedia</a>` : "";
  return `<b>${esc(p.name)}</b><br>${esc(p.stadtteil || "")}<br>${jahre}${widerspruch}${plan}${link}`;
}

// Umgebendes Rechteck [[west, süd], [ost, nord]] der Stadtteilgrenzen (stadtteile.geojson, Eigenschaft id = Name):
// eines Stadtteils, mit id = "" der ganzen Stadt; null, wenn der Stadtteil fehlt (B23).
export function stadtteilRahmen(geo, id = "") {
  let w = Infinity, s = Infinity, o = -Infinity, n = -Infinity;
  const punkte = (k) => { if (typeof k[0] === "number") { w = Math.min(w, k[0]); o = Math.max(o, k[0]); s = Math.min(s, k[1]); n = Math.max(n, k[1]); } else k.forEach(punkte); };
  for (const f of (geo && geo.features) || []) if (!id || (f.properties && f.properties.id === id)) if (f.geometry) punkte(f.geometry.coordinates);
  return Number.isFinite(w) ? [[w, s], [o, n]] : null;
}

export function ausserhalbEssen(lon, lat, rahmen = ESSEN_RAHMEN) {
  return !(lon >= rahmen[0][0] && lon <= rahmen[1][0] && lat >= rahmen[0][1] && lat <= rahmen[1][1]);
}

// Grau der Einheiten ohne Farbe (unter min_n oder gar nicht in den Ebenendaten) — wie GRAU in formen/skalen.js.
const GRAU_KARTE = "#c8c8c8";

// Weißer Rand um jeden Adresspunkt (Spec 2026-09-28 §4): in der Stadtansicht keiner (sonst weiße
// Flecken), ab Straßenzoom sichtbar — trennt überlappende Punkte und hält den Kontrast auf Liberty.
// Helle Füllfarben bekommen stattdessen einen dunklen Rand, schon in der Stadtansicht dünn (B18, kontur.js).
const HALO = ["interpolate", ["linear"], ["zoom"], 12, 0, 14, 1, 16, 1.6];

// Eigentümer-Vergleich (Spec 2026-09-29 §5): Trefferfarbe nach Gruppe (Feature-State), Rot ohne Gruppe.
const TREFFER_FARBE = ["match", ["coalesce", ["feature-state", "gruppe"], -1], ...FARBEN.gruppen.flatMap((f, i) => [i, f]), FARBEN.treffer];
// Ring um Häuser in mehreren gewählten Gruppen. Der Zoom-Ausdruck muss außen bleiben (MapLibre), die
// Fallunterscheidung sitzt deshalb in den Stützwerten.
const MEHRFACH = ["boolean", ["feature-state", "mehrfach"], false];
const TREFFER_STATE = ["boolean", ["feature-state", "treffer"], false];
// Rand der Adress- und Themenpunkte zur Füllfarbe `farbe` (Ausdruck ohne Trefferfall): schwarz bei mehreren Gruppen,
// sonst dunkel bei heller Füllung (ab Zoom 10 dünn, B18), weiß bei dunkler (erst ab Straßenzoom, Spec 2026-09-28 §4).
export function ringFarbe(farbe) {
  return ["case", MEHRFACH, FARBEN.auswahl, TREFFER_STATE, abbilden(TREFFER_FARBE, konturFarbe), abbilden(farbe, konturFarbe)];
}
export function ringBreite(farbe) {
  const h = ["case", TREFFER_STATE, abbilden(TREFFER_FARBE, hell), abbilden(farbe, hell)];
  return ["interpolate", ["linear"], ["zoom"], 10, ["case", MEHRFACH, 2, h, 0.3, 0], 12, ["case", MEHRFACH, 2, h, 0.5, 0],
    14, ["case", MEHRFACH, 2, 1], 16, ["case", MEHRFACH, 2.4, 1.6]];
}
// Gestrichelte Kreise (Symbole) behalten die bisherige Randbreite: ein dunkler Halo machte sie in der Stadtansicht zu Klecksen.
const RING_BREITE_SYMBOL = ["interpolate", ["linear"], ["zoom"], 12, ["case", MEHRFACH, 2, 0], 14, ["case", MEHRFACH, 2, 1], 16, ["case", MEHRFACH, 2.4, 1.6]];
// Trefferebene: dieselben Regeln, aber aus den Feldern der GeoJSON-Quelle statt aus dem Feature-State.
const TREFFER_FELD_FARBE = ["match", ["get", "gruppe"], ...FARBEN.gruppen.flatMap((f, i) => [i, f]), FARBEN.treffer];
const TREFFER_MEHRFACH = ["to-boolean", ["get", "mehrfach"]];
const TREFFER_RING_FARBE = ["case", TREFFER_MEHRFACH, FARBEN.auswahl, abbilden(TREFFER_FELD_FARBE, konturFarbe)];
// Treffer tragen schon in der Stadtansicht einen Rand (B21), damit sie sich von den Grundpunkten abheben.
const TREFFER_RING_BREITE = ["interpolate", ["linear"], ["zoom"], 12, ["case", TREFFER_MEHRFACH, 2, 1], 16, ["case", TREFFER_MEHRFACH, 2.4, 1.6]];

const ICONS = { "kreis-gestrichelt": ["bilder/kreis-gestrichelt.svg", true], zeche: ["bilder/zeche.svg", true] };
const LEERER_STIL = { version: 8, sources: {}, layers: [] };
// Hintergrund des Ersatzstils (B17), wenn die Grundkarte (OpenFreeMap) nicht lädt: hell und neutral wie Positron.
const ERSATZ_GRUND = "#f2efe9";

// Beschriftungen der MapLibre-Bedienelemente auf Deutsch (B61): Screenreader lasen „Close popup“, „Zoom in“, „Map“.
export const KARTE_TEXTE = {
  "Map.Title": "Kartenfläche (Pfeiltasten verschieben, Plus und Minus zoomen)",
  "Popup.Close": "Popup schließen",
  "NavigationControl.ZoomIn": "Vergrößern",
  "NavigationControl.ZoomOut": "Verkleinern",
  "NavigationControl.ResetBearing": "Karte nach Norden ausrichten",
  "GeolocateControl.FindMyLocation": "Eigenen Standort zeigen",
  "GeolocateControl.LocationNotAvailable": "Standort nicht verfügbar",
  "AttributionControl.ToggleAttribution": "Quellenangaben ein- oder ausblenden",
  "AttributionControl.MapFeedback": "Rückmeldung zur Karte",
};

export class Karte {
  constructor(container, zustand, ereignisse) {
    this.ereignisse = ereignisse;
    this.zustand = zustand;
    this.farbe = null;          // Themenfarbregel (Task 13) oder null
    this.ansicht = null;        // normalisierte Ansicht (Spec §8) oder null
    this.ansichtWerte = new Map();
    this._ansichtGen = 0;
    this.treffer = new Set();
    this.gruppen = null;        // Eigentümer-Gruppen der Treffer (für Neuaufsetzen nach Stil-/Themenwechsel)
    this.trefferGeo = null;     // Trefferpunkte aus dem Kurzindex (eigene Quelle, überlebt Stilwechsel)
    this.auswahl = null;
    this.themaId = null;        // aktives Thema mit eigener Kacheldatei (setzeThemaQuelle)
    this._stilCache = new Map();
    this._stilGen = 0;
    this.protokoll = new pmtiles.Protocol();
    maplibregl.addProtocol("pmtiles", this.protokoll.tile);
    // Die Karte startet mit einem leeren Stil; der eigentliche Stil kommt über setzeStil(), das die
    // Grundkarte als JSON lädt und unsere Quellen und Ebenen hineinmischt. So sind unsere Ebenen von
    // Anfang an Teil des Stils, und ein Stilwechsel kann sie nicht mehr wegräumen.
    this.map = new maplibregl.Map({
      container, style: LEERER_STIL, center: zustand.c || ESSEN_MITTE, zoom: zustand.z ?? 11,
      minZoom: 9, maxZoom: 18,
      attributionControl: false,
      locale: KARTE_TEXTE,
    });
    this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    // Standort außerhalb Essens (B22): nicht auf eine leere Karte fliegen, sondern melden. maxBounds würde auch Verschieben
    // und Herauszoomen begrenzen (und MapLibre 4.7.1 wirft ohne trackUserLocation in diesem Pfad). „geolocate“ kommt im
    // selben Takt direkt nach dem Start des Flugs, vor dessen erstem Bild: anhalten und den bisherigen Ausschnitt behalten.
    const standort = new maplibregl.GeolocateControl({ trackUserLocation: false });
    standort.on("geolocate", (pos) => {
      if (!pos || !pos.coords || !ausserhalbEssen(pos.coords.longitude, pos.coords.latitude)) return;
      const center = this.map.getCenter(), zoom = this.map.getZoom();
      this.map.stop();
      this.map.jumpTo({ center, zoom });
      if (ereignisse.onStandortAusserhalb) ereignisse.onStandortAusserhalb();
    });
    this.map.addControl(standort, "top-right");
    // Impressum/Datenschutz müssen von jeder Seite erreichbar sein — auf der Kartenseite über die Attribution.
    this.attribution = new maplibregl.AttributionControl({ compact: true, customAttribution: 'Adressbuch-Transkription: <a href="https://des.genealogy.net/essen1936/" rel="noopener">Verein für Computergenealogie</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.de" rel="noopener">CC BY-SA 4.0</a> · <a href="impressum.html">Impressum</a> · <a href="impressum.html#datenschutz">Datenschutz</a>' });
    this.massstab = new maplibregl.ScaleControl({ unit: "metric" });
    // Am Handy deckt das Blatt den unteren Rand ab: Attribution und Maßstab dort oben links unter dem Logo, mit Sidebar
    // Attribution unten rechts und Maßstab rechts neben der Sidebar (stil.css) — B51. Seit B52 wechselt das Layout beim
    // Drehen des Handys; die beiden wandern dann mit.
    const blatt = matchMedia(BLATT_MEDIA);
    this._ecksteuerung(blatt.matches);
    blatt.addEventListener("change", (e) => this._ecksteuerung(e.matches));
    this.popup = new maplibregl.Popup({ closeButton: true, maxWidth: "320px", offset: 10 });
    // Icons gehen bei jedem Stilwechsel verloren; MapLibre meldet fehlende Bilder, wir laden sie nach.
    this.map.on("styleimagemissing", (e) => { const d = ICONS[e.id]; if (d) ladeIcon(this.map, e.id, d[0], d[1]); });
    // Ausfälle einer Kartenquelle (B26): MapLibre meldet sie als "error" mit sourceId. Ohne eigenen Horcher schriebe MapLibre sie
    // nur in die Konsole; hier zusätzlich an app.js, das je Quelle einmal einen Hinweis zeigt. Themenquelle: Grundpunkte zurück.
    this.map.on("error", (e) => {
      console.error(e && e.error ? e.error : e);
      const q = fehlerQuelle(e);
      if (q === "thema") this._themaFehlgeschlagen();
      if (q && ereignisse.onQuellenFehler) ereignisse.onQuellenFehler(q, {});
    });
    // Ladezustand des Stadtplans 1935 (Ü14): Der Dienst der Stadt Essen antwortet langsam. "sourcedataloading" meldet jede
    // angeforderte Kachel, "sourcedata" jede angekommene, "idle" räumt auf, falls ein Ereignis ausbleibt.
    const planHorch = (e) => { if (e.sourceId === "stadtplan-1935") this._planPruefen(); };
    this.map.on("sourcedataloading", planHorch);
    this.map.on("sourcedata", planHorch);
    this.map.on("idle", () => this._planPruefen());
    this.map.on("moveend", () => {
      const c = this.map.getCenter();
      ereignisse.onBewegt(Math.round(this.map.getZoom() * 100) / 100, [+c.lng.toFixed(5), +c.lat.toFixed(5)]);
    });
    this._bereit = new Promise((ok) => this.map.once("load", ok)).then(() => this.setzeStil(zustand.karte));
  }

  bereit() { return this._bereit; }

  _ecksteuerung(mobil) {
    for (const c of [this.attribution, this.massstab]) if (this.map.hasControl(c)) this.map.removeControl(c);
    this.map.addControl(this.attribution, mobil ? "top-left" : "bottom-right");
    this.map.addControl(this.massstab, mobil ? "top-left" : "bottom-left");
    this._attributionBeobachten(mobil);
    // Am Handy (und quer bei wenig Höhe, B52) startet die kompakte Attribution sonst ausgeklappt (MapLibre-Standard) und
    // verdeckt bis zur ersten Kartenbewegung ein Viertel der Karte; eingeklappt bleibt sie über das „i“ erreichbar.
    if (!mobil && !matchMedia("(max-height: 500px)").matches) return;
    const zu = () => { if (!this._planSichtbar) this._attributionElement()?.classList.remove("maplibregl-compact-show"); };
    if (this.map.loaded()) zu(); else this.map.once("load", zu);
  }

  _attributionElement() { return this.map.getContainer().querySelector(".maplibregl-ctrl-attrib"); }

  // Neben der Sidebar steht die Legende über der Attribution statt auf ihr (B27): --attribution-oben = Abstand der
  // Attributions-Oberkante vom unteren Fensterrand, nachgeführt bei jedem Umbruch, Ein- und Ausklappen.
  _attributionBeobachten(mobil) {
    if (!this._attributionHoehe) this._attributionHoehe = new ResizeObserver(() => {
      const el = this._attributionElement();
      const oben = el && !this._attributionOben ? innerHeight - el.getBoundingClientRect().top : 0;
      document.documentElement.style.setProperty("--attribution-oben", `${Math.max(0, Math.round(oben))}px`);
    });
    this._attributionHoehe.disconnect();
    this._attributionOben = mobil;
    const el = this._attributionElement();
    if (el) this._attributionHoehe.observe(el);
  }

  _eigeneQuellen() {
    const q = {
      adressen: { type: "vector", url: `pmtiles://${new URL(DATEN + "adressen.pmtiles", location.href)}`, promoteId: "id" },
      zechen: { type: "geojson", data: new URL(DATEN + "zechen.geojson" + MARKE, location.href).href },
      // Flächen der Ansichten (Spec §8); promoteId hebt die Eigenschaft `id` zur Feature-ID,
      // damit Farben per feature-state gesetzt werden können.
      stadtteile: { type: "geojson", data: new URL(DATEN + "stadtteile.geojson" + MARKE, location.href).href, promoteId: "id" },
    };
    // Bei PLAN_FREIGEGEBEN false weder Quelle noch Ebene anlegen — kein einziger Request an den
    // Dienst, auch nicht über ?plan=1 (C1). Freigabe der Stadt Essen vom 2026-10-07: live über export.
    if (PLAN_FREIGEGEBEN) {
      q["stadtplan-1935"] = {
        type: "raster", tileSize: 256, minzoom: 10, maxzoom: 17,
        tiles: [`${STADTPLAN_EXPORT}?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&f=image`],
        attribution: "Stadtplan 1935: Stadt Essen (Geodatendienst der Stadt Essen)",
      };
    }
    return q;
  }

  // ohneSchrift: für den Ersatzstil ohne Schriftquelle (B17) — eine Ebene mit Text machte den ganzen Stil ungültig.
  _eigeneEbenen(ohneSchrift = false) {
    const sl = "adressen";
    const e = [];
    if (PLAN_FREIGEGEBEN) e.push({ id: "stadtplan-1935", type: "raster", source: "stadtplan-1935",
                                  layout: { visibility: "none" }, paint: { "raster-opacity": 0 } });
    // Ansichtsebenen liegen unter den Adresspunkten, damit die Punkte sichtbar bleiben; ohne
    // Ansicht sind alle drei unsichtbar. Ohne feature-state bleibt eine Einheit grau.
    e.push({ id: "stadtteile-flaeche", type: "fill", source: "stadtteile", layout: { visibility: "none" },
             paint: { "fill-color": ["coalesce", ["feature-state", "farbe"], GRAU_KARTE], "fill-opacity": 0.55, "fill-outline-color": "#fff" } });
    e.push({ id: "strassen-linie", type: "line", source: "adressen", "source-layer": "strassen", layout: { visibility: "none" },
             paint: { "line-color": ["coalesce", ["feature-state", "farbe"], GRAU_KARTE],
                      "line-width": ["interpolate", ["linear"], ["zoom"], 11, 1.5, 15, 5] } });
    e.push({ id: "hex-flaeche", type: "fill", source: "adressen", "source-layer": "hex", layout: { visibility: "none" },
             paint: { "fill-color": ["coalesce", ["feature-state", "farbe"], GRAU_KARTE], "fill-opacity": 0.6 } });
    e.push({ id: "adressen-haus", type: "circle", source: "adressen", "source-layer": sl,
             filter: ["==", ["get", "stufe"], "haus"],
             paint: { "circle-stroke-color": "#fff", "circle-stroke-width": HALO } });
    e.push({ id: "adressen-ungenau", type: "symbol", source: "adressen", "source-layer": sl,
             filter: ["!=", ["get", "stufe"], "haus"],
             layout: { "icon-image": "kreis-gestrichelt", "icon-allow-overlap": true, "icon-ignore-placement": true },
             paint: { "icon-halo-color": "#fff", "icon-halo-width": HALO } });
    e.push({ id: "adressen-auswahl", type: "circle", source: "adressen", "source-layer": sl,
             filter: ["==", ["get", "id"], ""],
             paint: { "circle-radius": 14, "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": FARBEN.auswahl, "circle-stroke-width": 3 } });
    const zechenText = ohneSchrift ? {} : { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 11, "text-offset": [0, 1.4], "text-anchor": "top" };
    e.push({ id: "zechen", type: "symbol", source: "zechen", filter: ["==", ["get", "aktiv_1936"], true],
             layout: { visibility: "none", "icon-image": "zeche", "icon-size": 0.7, ...zechenText, "icon-allow-overlap": true },
             paint: { "icon-color": "#111", "icon-halo-color": "#fff", "icon-halo-width": 1.5, ...(ohneSchrift ? {} : { "text-halo-color": "#fff", "text-halo-width": 1.5 }) } });
    return e;
  }

  // Grundkarte als JSON laden (einmal je Stil) und unsere Quellen und Ebenen hineinmischen.
  async _stilMitEbenen(name) {
    if (!this._stilCache.has(name)) {
      this._stilCache.set(name, fetch(STILE[name]).then((r) => { if (!r.ok) throw new Error(`Stil ${name}: ${r.status}`); return r.json(); }));
    }
    const basis = await this._stilCache.get(name);
    return { ...basis, sources: { ...basis.sources, ...this._eigeneQuellen() }, layers: [...basis.layers, ...this._eigeneEbenen()] };
  }

  // Ersatzstil (B17): nur eine Hintergrundfläche und unsere Quellen und Ebenen, ohne Schriften — Adresspunkte, Treffer,
  // Stadtplan 1935 und Zechen (ohne Namen) bleiben sichtbar, wenn die Grundkarte nicht lädt.
  _ersatzStil() {
    return { version: 8, sources: this._eigeneQuellen(), layers: [{ id: "hintergrund", type: "background", paint: { "background-color": ERSATZ_GRUND } }, ...this._eigeneEbenen(true)] };
  }

  // Stil setzen; ein späterer Aufruf überholt einen noch laufenden (Generationszähler), und der
  // überholte Aufruf löst trotzdem auf, damit niemand auf ihn hängen bleibt. Lädt die Grundkarte nicht (OpenFreeMap aus),
  // kommt der Ersatzstil, und ereignisse.onGrundkarte(false) meldet es; ein späterer Versuch lädt neu (B17).
  async setzeStil(name) {
    const gen = ++this._stilGen;
    let stil, ok = true;
    try { stil = await this._stilMitEbenen(name); }
    catch (e) { console.error(e); this._stilCache.delete(name); stil = this._ersatzStil(); ok = false; }
    if (gen !== this._stilGen) return;
    this.ersatz = !ok;
    this._melde("onGrundkarte", ok);
    // Nach setStyle(objekt) liegen Quellen und Ebenen sofort im neuen Stil; "styledata" bestätigt,
    // dass MapLibre ihn übernommen hat, danach Filter/Zustand anlegen.
    const uebernommen = new Promise((ok) => this.map.once("styledata", ok));
    this.map.setStyle(stil, { diff: false });
    await uebernommen;
    if (gen !== this._stilGen) return;
    this.ebenenAufsetzen();
  }

  _themaQuelle(id) {
    return { type: "vector", url: `pmtiles://${new URL(DATEN + `themen/${id}.pmtiles`, location.href)}`, promoteId: "id" };
  }

  // Ebenenpaar der Themenquelle, gleich gebaut wie adressen-haus/adressen-ungenau (Spec Themenkacheln §3).
  _themaEbenen() {
    return [
      { id: "thema-haus", type: "circle", source: "thema", "source-layer": "adressen", filter: ["==", ["get", "stufe"], "haus"],
        paint: { "circle-stroke-color": "#fff", "circle-stroke-width": HALO } },
      { id: "thema-ungenau", type: "symbol", source: "thema", "source-layer": "adressen", filter: ["!=", ["get", "stufe"], "haus"],
        layout: { "icon-image": "kreis-gestrichelt", "icon-allow-overlap": true, "icon-ignore-placement": true },
        paint: { "icon-halo-color": "#fff", "icon-halo-width": HALO } },
      // Auswahlring auf der Themenquelle: die Hauptquelle ist ausgedünnt, dort fehlt der geklickte Punkt oft.
      { id: "thema-auswahl", type: "circle", source: "thema", "source-layer": "adressen", filter: ["==", ["get", "id"], ""],
        paint: { "circle-radius": 14, "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": FARBEN.auswahl, "circle-stroke-width": 3 } },
    ];
  }

  // Kacheldatei eines Themas als zweite Punktquelle: bei id anlegen (vorhandene ersetzen) und die Hauptpunkte
  // ausblenden, bei null entfernen und die Hauptpunkte wieder zeigen. Vor dem ersten Stil nur merken.
  setzeThemaQuelle(id) {
    const vorher = this.themaId;
    this.themaId = id || null;
    const m = this.map;
    if (!m.getLayer("adressen-haus")) return;
    // Gleiche Quelle schon da (Legendenklick, Ebenenwechsel): nur Filter neu, kein Neuaufbau — sonst
    // flackern die Punkte und alle Kacheln werden neu geholt.
    if (this.themaId && this.themaId === vorher && m.getSource("thema") && m.getLayer("thema-haus")) { this.setzeFilter(this.zustand); return; }
    for (const l of THEMA_EBENEN) if (m.getLayer(l)) m.removeLayer(l);
    if (m.getSource("thema")) m.removeSource("thema");
    this._themaGen = (this._themaGen || 0) + 1;
    this._themaGeladen = false; this._themaFehler = false;
    if (this.themaId) {
      m.addSource("thema", this._themaQuelle(this.themaId));
      // Vor adressen-auswahl einfügen, damit der Auswahlring über den Themenpunkten liegt.
      for (const l of this._themaEbenen()) m.addLayer(l, this._vorTreffern());
      if (!this._themaHandler) {
        // Handler hängen an der Ebenen-ID und überleben remove/add der Ebene — einmal registrieren.
        this._themaHandler = true;
        for (const l of THEMA_EBENEN) {
          m.on("click", l, (e) => this.ereignisse.onKlick(e.features[0].properties.id, e.lngLat));
          m.on("mouseenter", l, (e) => { m.getCanvas().style.cursor = "pointer"; this.ereignisse.onHover(e.features[0].properties.id, e.lngLat); });
          m.on("mouseleave", l, () => { m.getCanvas().style.cursor = ""; this.ereignisse.onHover(null, null); });
        }
      }
    }
    // Grundpunkte bleiben stehen, bis die Themenquelle Kacheln hat (B32): sonst war die Karte beim Themenwechsel Sekunden leer.
    this._grundSichtbar(true);
    if (this.themaId) this._aufThemaWarten(this._themaGen);
    else this._melde("onThemaLaden", false);
    for (const l of THEMA_EBENEN) if (m.getLayer(l)) m.setLayoutProperty(l, "visibility", "visible");
    if (m.getLayer("thema-auswahl")) {
      m.setFilter("thema-auswahl", ["==", ["get", "id"], this.auswahl || ""]);
      m.setPaintProperty("thema-auswahl", "circle-stroke-color", this.auswahlFarbe || FARBEN.auswahl);
    }
    this.setzeFilter(this.zustand);
    if (this.themaId && this.treffer.size) this.setzeTreffer([...this.treffer], this.gruppen, this.trefferGeo);   // Gruppenfarben und Ring auch auf der neuen Quelle
  }

  _grundSichtbar(an) {
    for (const l of ["adressen-haus", "adressen-ungenau"]) if (this.map.getLayer(l)) this.map.setLayoutProperty(l, "visibility", an ? "visible" : "none");
  }

  // Auf die ersten Themenkacheln warten (B32): erst wenn eine Kachel der Themenquelle geladen ist und keine mehr lädt, treten die
  // Grundpunkte ab. Solange zeigen sie die Themenfarben als Auswahl. ereignisse.onThemaLaden(true/false) für den Ladehinweis.
  _aufThemaWarten(gen) {
    const m = this.map;
    if (this._themaHorch) m.off("sourcedata", this._themaHorch);
    this._melde("onThemaLaden", true);
    const horch = (e) => {
      if (gen !== this._themaGen || this._themaFehler) { m.off("sourcedata", horch); return; }
      if (e.sourceId !== "thema" || !e.tile || !m.getSource("thema") || !m.isSourceLoaded("thema")) return;
      m.off("sourcedata", horch);
      this._themaGeladen = true;
      this._grundSichtbar(false);
      this._melde("onThemaLaden", false);
    };
    this._themaHorch = horch;
    m.on("sourcedata", horch);
  }

  // Themenkacheln fehlen (B26): Grundpunkte (in Themenfarben, ausgedünnt) wieder zeigen, Ladehinweis weg.
  _themaFehlgeschlagen() {
    if (!this.themaId) return;
    this._themaFehler = true;
    this._grundSichtbar(true);
    this._melde("onThemaLaden", false);
  }

  _melde(name, ...werte) { const f = this.ereignisse && this.ereignisse[name]; if (f) f(...werte); }

  // Vollständige Themenpunkte auf der Karte: Themenquelle aktiv und geladen (Legende, B24).
  themaVollstaendig() { return !!(this.themaId && this._themaGeladen && !this._themaFehler); }

  // Zustand (Filter, Plan, Zechen, Treffer, Auswahl) auf die im Stil vorhandenen Ebenen legen.
  ebenenAufsetzen() {
    const m = this.map;
    // Klick-/Hover-Handler sind an die Karte gebunden, nicht an den Stil — nur einmal registrieren.
    if (!this._handlerAngehaengt) {
      this._handlerAngehaengt = true;
      for (const id of ["adressen-haus", "adressen-ungenau"]) {
        m.on("click", id, (e) => this.ereignisse.onKlick(e.features[0].properties.id, e.lngLat));
        m.on("mouseenter", id, (e) => { m.getCanvas().style.cursor = "pointer"; this.ereignisse.onHover(e.features[0].properties.id, e.lngLat); });
        m.on("mouseleave", id, () => { m.getCanvas().style.cursor = ""; this.ereignisse.onHover(null, null); });
      }
      m.on("click", "zechen", (e) => {
        const p = e.features[0].properties;
        this.zeigePopup(e.lngLat, zechePopupHtml(p));
      });
    }
    this.setzeFilter(this.zustand);
    this.setzePlan(this.zustand.plan);
    this.setzeZechen(this.zustand.zechen);
    this.setzeTreffer(this.treffer.size ? [...this.treffer] : null, this.gruppen, this.trefferGeo);
    this.setzeAuswahl(this.auswahl, this.auswahlFarbe);
    this.setzeThemaQuelle(this.themaId);   // Themenquelle ist nicht Teil des Stils — nach dem Wechsel neu anlegen
    // Nach einem Stilwechsel sind Quellen und feature-state neu — Ansicht erneut auflegen.
    this.setzeAnsicht(this.ansicht, this.ansichtWerte);
  }

  // Eine Ansicht (Spec §8) auf der Karte zeigen: passende Ebene sichtbar, Farben per feature-state,
  // Adresspunkte gedimmt. `werte` ist eine Map id → { farbe, … } aus ansicht_farben.js.
  setzeAnsicht(ansicht, werte) {
    this.ansicht = ansicht || null;
    this.ansichtWerte = werte || new Map();
    const m = this.map;
    this._ansichtGen = (this._ansichtGen || 0) + 1;   // hebt noch wartende Farbanwendungen auf
    if (!m.getLayer("stadtteile-flaeche")) return;    // vor dem ersten Stil: kommt über ebenenAufsetzen()
    const ebene = this.ansicht ? this.ansicht.ebene : null;
    m.setLayoutProperty("stadtteile-flaeche", "visibility", ebene === "stadtteil" ? "visible" : "none");
    m.setLayoutProperty("strassen-linie", "visibility", ebene === "strasse" ? "visible" : "none");
    m.setLayoutProperty("hex-flaeche", "visibility", ebene === "hex" ? "visible" : "none");
    if (ebene && ebene !== "adresse") {
      const quelle = ebene === "stadtteil" ? { source: "stadtteile" }
        : { source: "adressen", sourceLayer: ebene === "strasse" ? "strassen" : "hex" };
      this._farbenAnwenden(quelle, this._ansichtGen);
    }
    this._deckkraftSetzen();
  }

  // feature-state lässt sich erst setzen, wenn die Quelle geladen ist; sonst bliebe alles grau.
  // Deshalb bei Bedarf einmal auf "sourcedata" warten und dann anwenden.
  _farbenAnwenden(quelle, gen) {
    const m = this.map;
    const anwenden = () => {
      if (gen !== this._ansichtGen) return true;      // von einer neueren Ansicht überholt
      try {
        m.removeFeatureState(quelle);
        for (const [id, w] of this.ansichtWerte) m.setFeatureState({ ...quelle, id }, { farbe: w.farbe });
      } catch { return false; }
      return true;
    };
    if (m.isSourceLoaded(quelle.source) && anwenden()) return;
    const horch = (e) => {
      if (gen !== this._ansichtGen) { m.off("sourcedata", horch); return; }
      if (e.sourceId !== quelle.source || !e.isSourceLoaded) return;
      if (anwenden()) m.off("sourcedata", horch);
    };
    m.on("sourcedata", horch);
  }

  // Farbe und Größe aus Zustand + Themenregel ableiten und auf beide Adressebenen legen.
  setzeFilter(z) {
    this.zustand = z;
    const m = this.map;
    if (!m.getLayer("adressen-haus")) return;   // vor dem ersten Stil: Zustand wird beim Aufsetzen angewendet
    const n = summeAktiv(z.ebene);
    // Präsenzfelder genügen statt der Ebenen-Summe: Pill „Eigentümer“ zeigt auch Häuser mit belegtem Besitz aus einer
    // Sammelzeile des Adressbuchs (Teil II) (n_besitz, n_II = 0); ein Thema kann ein weiteres Feld nennen (filter.praesenz).
    const praesenz = new Set([...(z.ebene.includes("II") ? ["n_besitz"] : []), ...(this.farbe && this.farbe.praesenz ? [this.farbe.praesenz] : [])]);
    const vorhanden = praesenz.size ? ["any", [">", n, 0], ...[...praesenz].map((f) => [">", ["coalesce", ["get", f], 0], 0])] : [">", n, 0];
    const bedingungen = [vorhanden, ["in", ["get", "stufe"], ["literal", z.praez]]];
    if (z.stadtteil) bedingungen.push(["==", ["get", "stadtteil"], z.stadtteil]);
    if (this.farbe && this.farbe.merkmal) bedingungen.push([">", ["coalesce", ["get", `m_${this.farbe.merkmal}`], 0], 0]);
    if (this.farbe && this.farbe.filter) bedingungen.push(this.farbe.filter);   // Schalter eines Themas (Spec Bergbau §5)
    // Während einer Suche treten die Grundpunkte auch in der Größe zurück (B21) und werden grau (B43); Treffer zeichnet die
    // Trefferebene darüber.
    const suche = this.treffer.size > 0;
    const grund = suche ? FARBEN.gedimmt : this.farbe ? this.farbe.ausdruck : (z.ebene.length === 1 ? FARBEN[z.ebene[0]] : FARBEN.neutral);
    const farbe = ["case", TREFFER_STATE, TREFFER_FARBE, grund];
    const ring = ringFarbe(grund), ringB = ringBreite(grund);
    // Hauptebenen: Stadtansicht nicht zulaufen lassen. Themenebenen: keine Zoomgrenze — sie sollen von oben alles zeigen.
    const haupt = [...bedingungen, ["any", [">=", ["zoom"], 12], [">=", n, 5]]];
    const paare = [["adressen-haus", "adressen-ungenau", haupt, suche ? RADIUS_GEDIMMT : RADIUS, ["/", suche ? RADIUS_GEDIMMT : RADIUS, 16]],
      ["thema-haus", "thema-ungenau", bedingungen, suche ? RADIUS_THEMA_GEDIMMT : RADIUS_THEMA, suche ? ICON_THEMA_GEDIMMT : ICON_THEMA]];
    for (const [hausId, ungenauId, bed, radiusRegel, iconRegel] of paare) {
      if (!m.getLayer(hausId)) continue;
      m.setFilter(hausId, ["all", ["==", ["get", "stufe"], "haus"], ...bed]);
      m.setFilter(ungenauId, ["all", ["!=", ["get", "stufe"], "haus"], ...bed]);
      m.setPaintProperty(hausId, "circle-color", farbe);
      m.setPaintProperty(hausId, "circle-radius", ["let", "n", n, radiusRegel]);
      m.setPaintProperty(hausId, "circle-stroke-color", ring);
      m.setPaintProperty(hausId, "circle-stroke-width", ringB);
      m.setPaintProperty(ungenauId, "icon-halo-color", ring);
      m.setPaintProperty(ungenauId, "icon-halo-width", RING_BREITE_SYMBOL);
      m.setPaintProperty(ungenauId, "icon-color", farbe);
      m.setLayoutProperty(ungenauId, "icon-size", ["let", "n", n, iconRegel]);
    }
    // Trefferebene: eigene Punkte aus dem Kurzindex — nur Präzision und Stadtteil filtern, keine Ebenen-Summe
    // (Häuser aus Hausnummernspannen haben n_II = 0 und wären sonst unsichtbar). Farbe/Ring aus den Feldern.
    if (m.getLayer("treffer-haus")) {
      const tb = [["in", ["get", "stufe"], ["literal", z.praez]], ...(z.stadtteil ? [["==", ["get", "stadtteil"], z.stadtteil]] : [])];
      const tn = ["coalesce", ["get", "n"], 1];
      m.setFilter("treffer-haus", ["all", ["==", ["get", "stufe"], "haus"], ...tb]);
      m.setFilter("treffer-ungenau", ["all", ["!=", ["get", "stufe"], "haus"], ...tb]);
      m.setPaintProperty("treffer-haus", "circle-color", TREFFER_FELD_FARBE);
      m.setPaintProperty("treffer-haus", "circle-radius", ["let", "n", tn, RADIUS_TREFFER]);
      m.setPaintProperty("treffer-haus", "circle-stroke-color", TREFFER_RING_FARBE);
      m.setPaintProperty("treffer-haus", "circle-stroke-width", TREFFER_RING_BREITE);
      m.setPaintProperty("treffer-ungenau", "icon-color", TREFFER_FELD_FARBE);
      m.setPaintProperty("treffer-ungenau", "icon-halo-color", TREFFER_RING_FARBE);
      m.setPaintProperty("treffer-ungenau", "icon-halo-width", TREFFER_RING_BREITE);
      m.setLayoutProperty("treffer-ungenau", "icon-size", ["let", "n", tn, ["/", RADIUS_TREFFER, 16]]);
      if (m.getLayer("treffer-nr")) m.setFilter("treffer-nr", ["all", [">=", ["get", "gruppe"], 0], ...tb]);
    }
    this._deckkraftSetzen();
  }

  // Ohne Treffermenge sind alle Punkte voll sichtbar; mit Treffermenge nur die Treffer, der Rest
  // gedimmt. Unter einer Flächenansicht treten die Punkte insgesamt zurück, damit die Fläche lesbar bleibt.
  _deckkraftSetzen() {
    if (!this.map.getLayer("adressen-haus")) return;
    const basis = this.ansicht && this.ansicht.ebene !== "adresse" ? 0.15 : 0.9;
    const d = this.treffer.size ? ["case", ["boolean", ["feature-state", "treffer"], false], basis, Math.min(basis, 0.25)] : basis;
    this.map.setPaintProperty("adressen-haus", "circle-opacity", d);
    this.map.setPaintProperty("adressen-haus", "circle-stroke-opacity", d);
    this.map.setPaintProperty("adressen-ungenau", "icon-opacity", d);
    if (this.map.getLayer("treffer-haus")) {
      this.map.setPaintProperty("treffer-haus", "circle-opacity", basis);
      this.map.setPaintProperty("treffer-haus", "circle-stroke-opacity", basis);
      this.map.setPaintProperty("treffer-ungenau", "icon-opacity", basis);
      if (this.map.getLayer("treffer-nr")) this.map.setPaintProperty("treffer-nr", "text-opacity", basis);
    }
    if (this.map.getLayer("thema-haus")) {
      this.map.setPaintProperty("thema-haus", "circle-opacity", d);
      this.map.setPaintProperty("thema-haus", "circle-stroke-opacity", d);
      this.map.setPaintProperty("thema-ungenau", "icon-opacity", d);
    }
  }

  setzeFarbe(regel) { this.farbe = regel; this.setzeFilter(this.zustand); }

  // Ebene, vor der Themenebenen eingefügt werden: unter den Treffern, sonst unter dem Auswahlring.
  _vorTreffern() {
    const m = this.map;
    return m.getLayer("treffer-haus") ? "treffer-haus" : m.getLayer("adressen-auswahl") ? "adressen-auswahl" : undefined;
  }

  _trefferEbenen() {
    const e = [
      { id: "treffer-haus", type: "circle", source: "treffer", filter: ["==", ["get", "stufe"], "haus"],
        paint: { "circle-stroke-color": "#fff", "circle-stroke-width": HALO } },
      { id: "treffer-ungenau", type: "symbol", source: "treffer", filter: ["!=", ["get", "stufe"], "haus"],
        layout: { "icon-image": "kreis-gestrichelt", "icon-allow-overlap": true, "icon-ignore-placement": true },
        paint: { "icon-halo-color": "#fff", "icon-halo-width": HALO } },
      // Gruppennummer im Punkt ab Zoom 15 (B42): die Gruppe bleibt ohne Farbe erkennbar, wie in Leiste, Liste und Popup.
      { id: "treffer-nr", type: "symbol", source: "treffer", minzoom: 15, filter: [">=", ["get", "gruppe"], 0],
        layout: { "text-field": ["to-string", ["+", ["get", "gruppe"], 1]], "text-font": ["Noto Sans Bold"], "text-size": 10,
                  "text-allow-overlap": true, "text-ignore-placement": true },
        paint: { "text-color": ["match", ["get", "gruppe"], ...FARBEN.gruppen.flatMap((f, i) => [i, schriftFarbe(f)]), "#fff"] } },
    ];
    // Im Ersatzstil gibt es keine Schriftquelle (B17): ohne Nummernebene, sonst fiele die ganze Trefferquelle aus.
    return this.ersatz ? e.filter((l) => l.id !== "treffer-nr") : e;
  }

  // Trefferquelle aus dem Kurzindex an- oder ablegen (Spec Eigentümer-Vergleich, Nachtrag 2026-09-29): alle Treffer
  // sichtbar, auch wenn die Kachel ausgedünnt ist oder der Ebenenfilter das Haus ausblendet.
  _trefferQuelleSetzen() {
    const m = this.map;
    if (!m.getLayer("adressen-haus")) return;
    if (!this.trefferGeo) {
      for (const l of TREFFER_EBENEN) if (m.getLayer(l)) m.removeLayer(l);
      if (m.getSource("treffer")) m.removeSource("treffer");
      return;
    }
    const q = m.getSource("treffer");
    if (q && typeof q.setData === "function") q.setData(this.trefferGeo);
    else {
      if (q) { for (const l of TREFFER_EBENEN) if (m.getLayer(l)) m.removeLayer(l); m.removeSource("treffer"); }
      m.addSource("treffer", { type: "geojson", data: this.trefferGeo });
    }
    if (!m.getLayer("treffer-haus")) for (const l of this._trefferEbenen()) m.addLayer(l, m.getLayer("adressen-auswahl") ? "adressen-auswahl" : undefined);
    if (!this._trefferHandler) {
      this._trefferHandler = true;
      for (const l of TREFFER_EBENEN) {
        m.on("click", l, (e) => this.ereignisse.onKlick(e.features[0].properties.id, e.lngLat));
        m.on("mouseenter", l, (e) => { m.getCanvas().style.cursor = "pointer"; this.ereignisse.onHover(e.features[0].properties.id, e.lngLat); });
        m.on("mouseleave", l, () => { m.getCanvas().style.cursor = ""; this.ereignisse.onHover(null, null); });
      }
    }
  }

  // Treffer per Feature-State: alle bisherigen zurücksetzen, neue setzen, Rest dimmen. Mit Gruppen
  // (Eigentümer-Vergleich) trägt jede Adresse ihre erste Gruppe und ob sie in mehreren liegt.
  setzeTreffer(adressIds, gruppen = null, geo = null) {
    const m = this.map;
    if (!m.getSource("adressen")) return;
    this.trefferGeo = geo && geo.features && geo.features.length ? geo : null;
    this.treffer = new Set(adressIds || []);
    this._trefferQuelleSetzen();
    const quellen = [["adressen", "adressen"], ...(m.getSource("thema") ? [["thema", "adressen"]] : [])];
    for (const [source, sourceLayer] of quellen) m.removeFeatureState({ source, sourceLayer });
    this.gruppen = gruppen;
    const zuordnung = gruppen ? gruppenZuordnung(gruppen) : null;
    for (const [source, sourceLayer] of quellen) for (const id of this.treffer) {
      const z = zuordnung && zuordnung.get(id);
      m.setFeatureState({ source, sourceLayer, id }, z ? { treffer: true, gruppe: z.gruppe, mehrfach: z.mehrfach } : { treffer: true });
    }
    this.setzeFilter(this.zustand);   // Größen der Grund- und Trefferpunkte hängen davon ab, ob gesucht wird (B21); setzt auch die Deckkraft
  }

  // farbe: Ring in der Farbe des Teils, wenn ein einzelner Eintrag gewählt ist (2026-12-10); sonst der dunkle Auswahlring.
  setzeAuswahl(adressId, farbe = null) {
    this.auswahl = adressId;
    this.auswahlFarbe = farbe;
    for (const l of ["adressen-auswahl", "thema-auswahl"]) {
      if (!this.map.getLayer(l)) continue;
      this.map.setFilter(l, ["==", ["get", "id"], adressId || ""]);
      this.map.setPaintProperty(l, "circle-stroke-color", farbe || FARBEN.auswahl);
    }
  }

  setzePlan(deckkraft) {
    if (!PLAN_FREIGEGEBEN || !this.map.getLayer("stadtplan-1935")) return;
    this.map.setLayoutProperty("stadtplan-1935", "visibility", deckkraft > 0 ? "visible" : "none");
    this.map.setPaintProperty("stadtplan-1935", "raster-opacity", deckkraft);
    // Beim Einschalten des Plans die Attribution aufklappen (B27), damit der Quellenvermerk der Stadt Essen zu sehen ist —
    // auch dort, wo sie sonst eingeklappt startet (Handy). Zuklappen bleibt wie gewohnt über das „i“ oder Verschieben.
    const an = deckkraft > 0;
    if (an && !this._planSichtbar) { this._attributionElement()?.classList.add("maplibregl-compact-show"); this._planErst = true; }
    this._planSichtbar = an;
    this._planPruefen();
  }

  // Meldet onPlanLaden(laedt, erst), sobald sich der Ladezustand des Stadtplans ändert (Ü14). laedt: der Plan ist sichtbar und
  // mindestens eine Kachel ist unterwegs (eine fehlgeschlagene Kachel gilt bei MapLibre als fertig, den Ausfall meldet "error").
  // erst: erstes Laden seit dem Einschalten — nur dann zeigt app.js die Zeile über der Karte, beim Verschieben nur den Ring.
  _planPruefen() {
    const m = this.map;
    if (!PLAN_FREIGEGEBEN || !m.style) return;
    const laedt = !!this._planSichtbar && !!m.getSource("stadtplan-1935") && !m.isSourceLoaded("stadtplan-1935");
    if (laedt === !!this._planLaedt) return;
    this._planLaedt = laedt;
    this._melde("onPlanLaden", laedt, !!this._planErst);
    if (!laedt) this._planErst = false;
  }

  setzeZechen(an) {
    if (this.map.getLayer("zechen")) this.map.setLayoutProperty("zechen", "visibility", an ? "visible" : "none");
  }

  // rand: { top, right, bottom, left } in px, die Sidebar bzw. Blatt verdecken (B20/B40). flyTo bekommt einen Versatz statt
  // padding: padding bliebe nach der Animation an der Karte hängen und verschöbe die Mitte, die in die URL geschrieben wird.
  fliegeZu(lngLat, zoom = 16, rand = null) {
    const r = { top: 0, right: 0, bottom: 0, left: 0, ...rand };
    this.map.flyTo({ center: lngLat, zoom: Math.max(this.map.getZoom(), zoom), duration: 600, offset: [(r.left - r.right) / 2, (r.top - r.bottom) / 2] });
  }

  // Polster für fitBounds: 60 px rundum plus der verdeckte Rand; nie so groß, dass keine Fläche zum Einpassen bleibt.
  _polster(rand = null) {
    const r = { top: 0, right: 0, bottom: 0, left: 0, ...rand };
    const p = { top: 60 + r.top, right: 60 + r.right, bottom: 60 + r.bottom, left: 60 + r.left };
    const c = this.map.getContainer();
    const w = c.clientWidth || 0, h = c.clientHeight || 0;
    if (w && p.left + p.right > w - 80) { const s = Math.max(0, w - 80) / (p.left + p.right); p.left *= s; p.right *= s; }
    if (h && p.top + p.bottom > h - 80) { const s = Math.max(0, h - 80) / (p.top + p.bottom); p.top *= s; p.bottom *= s; }
    return p;
  }

  _rahmen() { return new maplibregl.LngLatBounds(); }

  // Auf die Treffer einpassen. Mit Koordinaten (Kurzindex) ohne Kachelabfrage; sonst nur auf die
  // geladenen Treffer — nicht geladene Kacheln kennen wir nicht → dann kein Zoom.
  passeEin(adressIds, koordinaten = null, rand = null) {
    const b = this._rahmen();
    let n = 0;
    if (koordinaten) {
      for (const id of adressIds) { const k = koordinaten.get(id); if (k) { b.extend(k); n++; } }
    } else {
      const ids = new Set(adressIds);
      for (const x of this.map.querySourceFeatures("adressen", { sourceLayer: "adressen" })) if (ids.has(x.properties.id)) { b.extend(x.geometry.coordinates); n++; }
    }
    if (!n) return false;
    this.map.fitBounds(b, { padding: this._polster(rand), maxZoom: 16, duration: 600 });
    return true;
  }

  // Auf ein Rechteck [[w, s], [o, n]] einpassen, mit demselben Polster wie passeEin (B23).
  passeRahmen(rahmen, rand = null) {
    if (!rahmen) return false;
    this.map.fitBounds(rahmen, { padding: this._polster(rand), maxZoom: 15, duration: 600 });
    return true;
  }

  // Koordinate eines Punktes aus den geladenen Kacheln (für die Liste → Karte-Kopplung).
  position(adressId) {
    const f = this.map.querySourceFeatures("adressen", { sourceLayer: "adressen", filter: ["==", ["get", "id"], adressId] });
    return f.length ? f[0].geometry.coordinates : null;
  }

  // Popup in die sichtbare Kartenfläche legen (B55, B57): ereignisse.freieFlaeche() liefert die Fläche ohne Blatt bzw.
  // Sidebar und Logozeile sowie die Hindernisse (Knopfspalte rechts, Maßstab/Attribution oben links). Das Popup bekommt
  // höchstens diese Breite und Höhe (Inhalt scrollt, „Haus im Detail ›“ bleibt unten stehen), einen festen Anker auf der
  // Seite mit Platz und, wenn es dann noch übersteht, eine kurze Kartenverschiebung.
  zeigePopup(lngLat, html) {
    this.popup.options.anchor = undefined;
    this.popup.setLngLat(lngLat).setHTML(`<div class="popup-rumpf">${html}</div>`).addTo(this.map);
    const f = this.ereignisse.freieFlaeche && this.ereignisse.freieFlaeche();
    if (!f || f.frei.bottom - f.frei.top < 160 || f.frei.right - f.frei.left < 200) return;
    const { frei, hindernisse } = f;
    const el = this.popup.getElement(), rumpf = el.querySelector(".popup-rumpf");
    const rechts = Math.min(frei.right, ...(hindernisse.rechts || []).map((h) => h.left - 4));
    this.popup.setMaxWidth(`${Math.max(200, Math.min(320, rechts - frei.left))}px`);
    rumpf.style.maxHeight = `${Math.max(120, frei.bottom - frei.top - 40)}px`;   // 40: Spitze, Abstand, Innenrand
    const c = this.map.getContainer().getBoundingClientRect(), p = this.map.project(lngLat);
    this.popup.options.anchor = popupAnker({ x: c.left + p.x, y: c.top + p.y }, { w: el.offsetWidth, h: el.offsetHeight }, frei, 20);
    this.popup.setLngLat(lngLat);   // neu zeichnen mit festem Anker
    const b = el.getBoundingClientRect();   // DOMRect: Felder sind Getter, daher ausdrücklich übernehmen
    const [dx, dy] = popupVersatz({ left: b.left, top: b.top, right: b.right, bottom: b.bottom }, frei, hindernisse);
    if (dx || dy) this.map.panBy([dx, dy], { duration: 300 });
  }
  schliessePopup() { this.popup.remove(); }
}
