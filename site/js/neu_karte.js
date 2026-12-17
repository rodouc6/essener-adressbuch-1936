// Karte der Seite mit Mehrfachauswahl (karte.html). Grundkarte, Ersatzstil, Stadtplan 1935 mit Ladeanzeige, Zechen,
// Standort, Quellenangaben und Popup kommen aus der Karte der bisherigen Seite (karte.js); neu ist nur die Punktquelle:
// statt der Adresskacheln eine GeoJSON-Quelle mit genau den Häusern der Auswahl, wie neu_auswahl.js sie rechnet.
// Jeder Punkt trägt seine Farbe selbst (Eigenschaft c), deshalb gibt es keine Farbregeln je Thema und keine zweite Quelle.
import { Karte, zechePopupHtml } from "./karte.js";
import { FARBEN, DATEN, VERSION } from "./konfig.js";
import { hell, konturFarbe } from "./kontur.js";
import { KUCHEN_AB, KUCHEN_R, maleKuchen } from "./kuchen.js";

const MARKE = VERSION && VERSION !== "dev" ? `?v=${VERSION}` : "";
const LEER = { type: "FeatureCollection", features: [] };

// Größe nach Zahl der Einträge (Wurzel), mit dem Zoom wachsend: aus der Vogelperspektive feine Punkte, im Straßenzoom die
// Größenunterschiede. MapLibre erlaubt je Eigenschaft nur einen Zoom-Ausdruck, und der muss außen stehen.
const wurzel = ["sqrt", ["max", ["get", "n"], 1]];
const R10 = ["min", 3, ["+", 0.7, ["*", 0.25, wurzel]]];
const R14 = ["min", 11, ["+", 2.5, ["*", 1.1, wurzel]]];
const R17 = ["min", 18, ["+", 5, ["*", 1.6, wurzel]]];
// Mindestmaß: Wenige Häuser (die Treffer einer Namenssuche) wären mit den feinen Punkten der Stadtansicht kaum zu finden.
// Bis WENIGE Häuser gilt das Maß der Suchtreffer der bisherigen Karte (TREFFER_MIN = 6 px), bis EINIGE ein kleineres;
// darüber bleiben die feinen Punkte, sonst verklebten Tausende Häuser zu Flächen.
const WENIGE = 200, EINIGE = 2000;
export function mindestRadius(anzahl) {
  if (!anzahl || anzahl > EINIGE) return 0;
  return anzahl <= WENIGE ? 6 : 3.5;
}
const mit = (min, r) => (min ? ["max", min, r] : r);
export function radiusRegel(min = 0) {
  return ["interpolate", ["linear"], ["zoom"], 10, mit(min, R10), 14, mit(min, R14), 17, mit(min, R17)];
}
// Symbol „gestrichelter Kreis“: 64 px bei pixelRatio 2, also 16 px Radius bei Größe 1.
export function symbolRegel(min = 0) {
  return ["interpolate", ["linear"], ["zoom"], 10, ["/", mit(min, R10), 16], 14, ["/", mit(min, R14), 16], 17, ["/", mit(min, R17), 16]];
}
// Rand: dunkel und kräftig bei mehreren gewählten Werten im Haus (m), dünn und dunkel bei heller Füllung (l, B18),
// sonst weiß ab dem Straßenzoom, damit überlappende Punkte sich trennen.
const M = ["==", ["get", "m"], 1], L = ["==", ["get", "l"], 1];
const RAND = ["interpolate", ["linear"], ["zoom"], 10, ["case", M, 1.2, L, 0.3, 0], 12, ["case", M, 1.8, L, 0.5, 0], 14, ["case", M, 2, 1], 16, ["case", M, 2.4, 1.6]];
const PUNKT_EBENEN = ["punkte-haus", "punkte-ungenau", "kuchen"];
// Kuchen (kuchen.js) lösen ab KUCHEN_AB die einfarbigen Punkte ab; Häuser ohne Einwohner (q fehlt) bleiben Punkte.
const deck = (voll) => ["step", ["zoom"], voll, KUCHEN_AB, ["case", ["==", ["get", "q"], 1], 0, voll]];
const kr = (a, b, max) => ["/", ["min", max, ["+", a, ["*", b, wurzel]]], KUCHEN_R];
const ka = (a, b, max) => ["+", 0.4, ["/", ["min", max, ["+", a, ["*", b, wurzel]]], 11]];   // Radius in Schriftgrößen (11 px)
// Textfeld und Textabstand rechnet MapLibre je ganzer Zoomstufe der Kachel, nicht stufenlos: Grenzen deshalb ganzzahlig, der
// Abstand auf die Kuchengröße in der Mitte bis oberen Hälfte der Stufe.
const KUCHEN_ABSTAND = ["step", ["zoom"], ka(7, 2.4, 22), 17, ka(9.5, 3.4, 31), 18, ka(11, 4, 36)];
// Zahl der Häuser an einer Stelle: aus der Nähe ab zwei, sonst erst ab fünf, damit die Karte nicht mit Schrift zuläuft.
const haeuserText = (ab) => ["case", [">=", ["get", "k"], ab], ["get", "t"], ""];
const KUCHEN_GROESSE = ["interpolate", ["linear"], ["zoom"], 16, kr(4, 1.8, 14), 17, kr(7, 2.4, 22), 18, kr(11, 4, 36)];
// Übrige Häuser in Grau erst aus der Nähe (Christos 2026-12-17, S13.F1), etwa ab Stadtteilgröße: In der Stadtansicht machten sie das
// Bild unruhig. Klein, ohne Rand und durchscheinend, damit sie sich von grauen Werten der Legende unterscheiden.
export const REST_AB = 13;
const REST = "punkte-rest", REST_FARBE = "#8b93a1";
const VON_KACHELN = new Set(["stadtteile-flaeche", "strassen-linie", "hex-flaeche", "adressen-haus", "adressen-ungenau", "adressen-auswahl"]);

// Eigenschaften eines Kartenpunkts: h Nummer des Hauses, n Größe, c Füllfarbe, r Randfarbe, m mehrere Werte, l helle Füllung,
// u nicht hausgenau verortet (gestrichelter Kreis).
export function punktFeature(h, lng, lat, n, farbe, mehrfach, ungenau) {
  return { type: "Feature", geometry: { type: "Point", coordinates: [lng, lat] },
    properties: { h, n, c: farbe, r: mehrfach ? FARBEN.auswahl : konturFarbe(farbe), m: mehrfach ? 1 : 0, l: hell(farbe) ? 1 : 0, u: ungenau ? 1 : 0 } };
}

export class KarteNeu extends Karte {
  _eigeneQuellen() {
    const q = super._eigeneQuellen();
    delete q.adressen;   // keine Adresskacheln: die Punkte kommen aus der Haustabelle
    q.punkte = { type: "geojson", data: this._punkte || LEER };
    q[REST] = { type: "geojson", data: this._rest || LEER };
    q.kuchen = { type: "geojson", data: this._kuchen || LEER };
    q.auswahl = { type: "geojson", data: this._auswahlGeo || LEER };
    return q;
  }

  _eigeneEbenen(ohneSchrift = false) {
    const basis = super._eigeneEbenen(ohneSchrift).filter((e) => !VON_KACHELN.has(e.id));
    const eigene = [
      // Umriss der gewählten Stadtteile (Grenzen aus stadtteile.geojson)
      { id: "stadtteil-umriss", type: "line", source: "stadtteile", filter: this._umrissFilter(),
        paint: { "line-color": FARBEN.auswahl, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.2, 15, 2.5], "line-opacity": 0.7, "line-dasharray": [3, 2] } },
      { id: REST, type: "circle", source: REST, minzoom: REST_AB,
        paint: { "circle-color": REST_FARBE, "circle-opacity": 0.55, "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 1.8, 15, 3, 17, 5] } },
      { id: "punkte-haus", type: "circle", source: "punkte", filter: ["==", ["get", "u"], 0],
        paint: { "circle-radius": radiusRegel(this._minRadius || 0), "circle-color": ["to-color", ["get", "c"]], "circle-opacity": deck(0.9),
          "circle-stroke-color": ["to-color", ["get", "r"]], "circle-stroke-width": RAND, "circle-stroke-opacity": deck(0.9) } },
      // Rand der gestrichelten Punkte als eigener Kreis darunter: Ein Saum am Symbol wird bei kleinen Punkten eckig.
      { id: "punkte-ungenau-grund", type: "circle", source: "punkte", filter: ["==", ["get", "u"], 1],
        paint: { "circle-radius": radiusRegel(this._minRadius || 0), "circle-color": "#ffffff", "circle-opacity": deck(0.75),
          "circle-stroke-color": ["to-color", ["get", "r"]], "circle-stroke-width": RAND, "circle-stroke-opacity": deck(0.9) } },
      { id: "punkte-ungenau", type: "symbol", source: "punkte", filter: ["==", ["get", "u"], 1],
        layout: { "icon-image": "kreis-gestrichelt", "icon-size": symbolRegel(this._minRadius || 0), "icon-allow-overlap": true, "icon-ignore-placement": true },
        paint: { "icon-color": ["to-color", ["get", "c"]], "icon-opacity": deck(0.9) } },
      { id: "kuchen", type: "symbol", source: "kuchen", minzoom: KUCHEN_AB,
        layout: { "icon-image": ["get", "i"], "icon-size": KUCHEN_GROESSE, "icon-allow-overlap": true, "icon-ignore-placement": true, "symbol-sort-key": ["-", 0, ["get", "n"]],
          ...(ohneSchrift ? {} : { "text-field": ["step", ["zoom"], haeuserText(5), 17, haeuserText(2)], "text-font": ["Noto Sans Bold"], "text-size": 11,
            "text-anchor": "top", "text-radial-offset": KUCHEN_ABSTAND, "text-max-width": 30, "text-optional": true }) },
        paint: ohneSchrift ? {} : { "text-color": "#111827", "text-halo-color": "#fff", "text-halo-width": 1.6 } },
      { id: "punkte-auswahl", type: "circle", source: "auswahl",
        paint: { "circle-radius": 14, "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": ["to-color", ["get", "farbe"]], "circle-stroke-width": 3 } },
    ];
    const vorZechen = basis.findIndex((e) => e.id === "zechen");
    return vorZechen < 0 ? [...basis, ...eigene] : [...basis.slice(0, vorZechen), ...eigene, ...basis.slice(vorZechen)];
  }

  _umrissFilter() { return ["in", ["get", "id"], ["literal", this._umriss || []]]; }

  // Zustand auf die Ebenen des (neuen) Stils legen. Punkte, Auswahlring und Umriss stehen schon in Quellen und Ebenen.
  ebenenAufsetzen() {
    const m = this.map;
    if (!this._handlerNeu) {
      this._handlerNeu = true;
      m.on("styleimagemissing", (e) => { const k = maleKuchen(e.id); if (k && !m.hasImage(e.id)) m.addImage(e.id, k.bild, { pixelRatio: k.dichte }); });
      m.on("click", (e) => {
        // Zechenzeichen liegen über den Punkten: getroffen ist, was dem Klick näher liegt (S07)
        const h = this._naechster(e.point), z = m.getLayer("zechen") ? m.queryRenderedFeatures(e.point, { layers: ["zechen"] }) : [];
        if (h !== null && !(z.length && this._abstand(z[0], e.point) <= this._hausAbstand)) return this._melde("onKlick", h, e.lngLat);
        if (z.length) return this.zeigePopup(e.lngLat, zechePopupHtml(z[0].properties));
        const r = this._naechster(e.point, 5, [REST]);          // graues Haus außerhalb der Auswahl
        if (r !== null) return this._melde("onKlick", r, e.lngLat);
        this._melde("onLeerKlick");
      });
      m.on("mousemove", (e) => {
        const punkt = this._naechster(e.point, 2), h = punkt === null ? this._naechster(e.point, 2, [REST]) : punkt;
        if (h === this._ueber) return;
        this._ueber = h;
        m.getCanvas().style.cursor = h === null ? "" : "pointer";
        this._melde("onHover", h, h === null ? null : e.lngLat);
      });
      m.on("zoom", () => this._baueRest());
      m.on("mouseout", () => { if (this._ueber !== null && this._ueber !== undefined) { this._ueber = null; m.getCanvas().style.cursor = ""; this._melde("onHover", null, null); } });
    }
    this.setzePlan(this.zustand.plan);
    this.setzeZechen(this.zustand.zechen);
  }

  // Haus unter dem Zeiger: der nächstgelegene Punkt in einem kleinen Umkreis (kleine Punkte bleiben so treffbar).
  _abstand(f, punkt) { const p = this.map.project(f.geometry.coordinates); return (p.x - punkt.x) ** 2 + (p.y - punkt.y) ** 2; }
  _naechster(punkt, umkreis = 5, aus = PUNKT_EBENEN) {
    const m = this.map, ebenen = aus.filter((l) => m.getLayer(l));
    if (!ebenen.length) return null;
    const f = m.queryRenderedFeatures([[punkt.x - umkreis, punkt.y - umkreis], [punkt.x + umkreis, punkt.y + umkreis]], { layers: ebenen });
    let best = null, abstand = Infinity;
    for (const x of f) {
      const d = this._abstand(x, punkt);
      if (d < abstand) { abstand = d; best = x.properties.h; }
    }
    this._hausAbstand = abstand;
    return best;
  }

  // bauer: liefert die übrigen Häuser als [h, lng, lat]; null = keine zeigen. Gerechnet wird erst, wenn die Ebene zu sehen ist.
  setzeRest(bauer) { this._restBauer = bauer; this._restFertig = false; if (!bauer || !this._baueRest()) this._zeigeRest(LEER); }
  restSichtbar() { return !!this._restBauer && this.map.getZoom() >= REST_AB; }
  _baueRest() {
    if (this._restFertig || !this.restSichtbar()) return false;
    this._restFertig = true;
    this._zeigeRest({ type: "FeatureCollection", features: this._restBauer().map(([h, lng, lat]) => ({ type: "Feature", geometry: { type: "Point", coordinates: [lng, lat] }, properties: { h } })) });
    return true;
  }
  _zeigeRest(geo) { if (this._rest === geo) return; this._rest = geo; const q = this.map.getSource(REST); if (q && typeof q.setData === "function") q.setData(geo); }

  setzePunkte(features) {
    this._punkte = { type: "FeatureCollection", features };
    const q = this.map.getSource("punkte");
    if (q && typeof q.setData === "function") q.setData(this._punkte);
    const min = mindestRadius(features.length);
    if (min !== (this._minRadius || 0)) {
      this._minRadius = min;
      for (const e of ["punkte-haus", "punkte-ungenau-grund"]) if (this.map.getLayer(e)) this.map.setPaintProperty(e, "circle-radius", radiusRegel(min));
      if (this.map.getLayer("punkte-ungenau")) this.map.setLayoutProperty("punkte-ungenau", "icon-size", symbolRegel(min));
    }
  }

  setzeKuchen(features) {
    this._kuchen = { type: "FeatureCollection", features };
    const q = this.map.getSource("kuchen");
    if (q && typeof q.setData === "function") q.setData(this._kuchen);
  }

  // Ring um das geöffnete Haus; liegt in einer eigenen Quelle, damit er auch steht, wenn das Haus nicht zur Auswahl gehört.
  setzeAuswahlPunkt(lngLat, farbe = null) {
    this._auswahlGeo = lngLat ? { type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Point", coordinates: lngLat }, properties: { farbe: farbe || FARBEN.auswahl } }] } : LEER;
    const q = this.map.getSource("auswahl");
    if (q && typeof q.setData === "function") q.setData(this._auswahlGeo);
  }

  setzeUmriss(namen) {
    this._umriss = [...(namen || [])];
    if (this.map.getLayer("stadtteil-umriss")) this.map.setFilter("stadtteil-umriss", this._umrissFilter());
  }

  // Auf Punkte einpassen: liste = [[lng, lat], …]. rand wie bei passeEin (von Leiste oder Blatt verdeckter Kartenrand).
  passePunkte(liste, rand = null) {
    if (!liste.length) return false;
    const b = this._rahmen();
    for (const k of liste) b.extend(k);
    this.map.fitBounds(b, { padding: this._polster(rand), maxZoom: 16, duration: 600 });
    return true;
  }
}

// Adresse der Stadtteilgrenzen (für den Rahmen eines Stadtteils in neu_app.js).
export const STADTTEILE_GEO = DATEN + "stadtteile.geojson" + MARKE;
