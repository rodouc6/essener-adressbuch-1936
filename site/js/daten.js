import { DATEN, VERSION } from "./konfig.js";

// Lädt Dateien des Datenpakets und hält sie im Speicher. Ein 404 (Scherbe existiert nicht) ist
// kein Fehler, sondern "keine Daten" → null. Ein gescheiterter Ladeversuch (Netz weg, 500) bleibt nicht im
// Speicher: der nächste Aufruf lädt neu, statt die Suche bis zum Neuladen der Seite lahmzulegen (B13).
export class Lader {
  constructor(basis = DATEN, fetchFn = (u) => fetch(u), version = VERSION) {
    this.basis = basis;
    this.fetchFn = fetchFn;
    this.version = version;
    this.cache = new Map();
  }

  async json(pfad) {
    const url = this.basis + pfad + (this.version && this.version !== "dev" ? `?v=${this.version}` : "");
    if (!this.cache.has(url)) {
      const p = (async () => {
        const r = await this.fetchFn(url);
        if (!r.ok) {
          if (r.status === 404) return null;
          throw new Error(`Laden fehlgeschlagen: ${url} (${r.status})`);
        }
        return r.json();
      })();
      this.cache.set(url, p);
      p.catch(() => { if (this.cache.get(url) === p) this.cache.delete(url); });
    }
    return this.cache.get(url);
  }

  // Einträge eines Hauses. Ein String unter der ID ist ein Alias (B37): die Adress-ID ist in einem zusammengeführten Haus
  // aufgegangen — dann keine Einträge hier, hausId() liefert die ID des Hauses.
  async scherbe(adressId) {
    const s = await this.json(`haus/${adressId.slice(0, 2)}.json`);
    return s && Array.isArray(s[adressId]) ? s[adressId] : null;
  }
  // Haus-ID zu einer Adress-ID (B37): alte Links (karte.html?id=…, geteilte Listen, CSV) nennen noch die Adress-ID einer
  // Schreibung; die Hausscherbe der alten ID führt sie per Alias zum Haus. Unbekannte oder fehlende Scherbe → die ID selbst.
  async hausId(adressId) {
    const s = await this.json(`haus/${adressId.slice(0, 2)}.json`);
    return s && typeof s[adressId] === "string" ? s[adressId] : adressId;
  }
  // Punkteigenschaften einer Adresse — Fallback, wenn die Adresse (noch) nicht in den geladenen
  // Kartenkacheln liegt (z. B. außerhalb des Viewports); unabhängig vom Kachelstand des Browsers.
  async adresse(adressId) {
    const s = await this.json(`adressen/${adressId.slice(0, 2)}.json`);
    return s && s[adressId] ? s[adressId] : null;
  }
  // Kurzindex (Spec Eigentümer-Vergleich §2): je Datei die ersten zwei Zeichen der ID (256 Dateien, B64), sieben Werte je
  // Adresse. Lädt nur die Dateien, die unter den IDs vorkommen; json() hält sie im Cache. Fehlende Datei → keine Einträge.
  async adressenKurz(ids) {
    const dateien = [...new Set(ids.map((id) => id.slice(0, 2)))];
    const geladen = await Promise.all(dateien.map((x) => this.json(`adressen_kurz/${x}.json`)));
    const je = new Map(dateien.map((x, i) => [x, geladen[i] || {}]));
    const m = new Map();
    for (const id of ids) {
      const w = je.get(id.slice(0, 2))[id];
      if (w) m.set(id, { id, lon: w[0], lat: w[1], stufe: w[2], stadtteil: w[3], strasse_heute: w[4], hausnr: w[5], historisch: w[6] });
    }
    return m;
  }
  // Orte der Personensuche (B64): die Ortsscherben der Namensanfänge (suche/namen_orte/<praefix>.json, [lon, lat, stufe,
  // stadtteil]) genügen für Liste, Kartenpunkte und Einpassen — statt des Kurzindex, den eine häufige Namenssuche sonst ganz
  // lädt. Was dort fehlt (älteres Datenpaket ohne Ortsscherben), kommt aus dem Kurzindex.
  async orte(praefixe, ids) {
    const scherben = await Promise.all([...new Set(praefixe)].map((p) => this.json(`suche/namen_orte/${p}.json`)));
    const m = new Map();
    for (const id of ids) {
      const s = scherben.find((x) => x && x[id]);
      if (s) { const w = s[id]; m.set(id, { id, lon: w[0], lat: w[1], stufe: w[2], stadtteil: w[3] }); }
    }
    const fehlt = ids.filter((id) => !m.has(id));
    if (fehlt.length) for (const [id, e] of await this.adressenKurz(fehlt)) m.set(id, e);
    return m;
  }
  // Adressen ohne verortbare Hausnummer, die sich einen Kartenpunkt teilen (B16): stapel.json ist eine Liste von Punkten mit
  // [Adress-ID, Einträge]; liefert die Liste des Punktes, auf dem adressId liegt, sonst null (Datei fehlt: ebenfalls null).
  async stapel(adressId) {
    if (!this._stapel) {
      this._stapel = this.json("stapel.json").then((liste) => {
        const m = new Map();
        for (const punkt of liste || []) for (const [id] of punkt) m.set(id, punkt);
        return m;
      });
      this._stapel.catch(() => { this._stapel = null; });
    }
    return (await this._stapel).get(adressId) || null;
  }
  namen(praefix) { return this.json(`suche/namen/${praefix}.json`); }
  firmen(praefix) { return this.json(`suche/firmen/${praefix}.json`); }
  berufeScherbe(praefix) { return this.json(`suche/berufe/${praefix}.json`); }
  strassen() { return this.json("suche/strassen.json"); }
  strassenScherbe(praefix) { return this.json(`suche/strassen/${praefix}.json`); }
  berufe() { return this.json("suche/berufe.json"); }
  berufeNorm() { return this.json("suche/berufe_norm.json"); }
  berufeNormScherbe(praefix) { return this.json(`suche/berufe_norm/${praefix}.json`); }
  rubriken() { return this.json("suche/rubriken.json"); }
  rubrikScherbe(praefix) { return this.json(`suche/rubriken/${praefix}.json`); }
  eigentuemer() { return this.json("suche/eigentuemer.json"); }
  eigentuemerScherbe(praefix) { return this.json(`suche/eigentuemer/${praefix}.json`); }
  stadtteile() { return this.json("suche/stadtteile.json"); }
  kennzahlen() { return this.json("kennzahlen.json"); }
  startseite() { return this.json("startseite.json"); }
  faksimile() { return this.json("faksimile.json"); }
  stolpersteine() { return this.json("stolpersteine.json"); }   // Steine je Haus und bestätigte Personen (pipeline/lib/stolpersteine.py)
  thema(id) { return this.json(`themen/${id}.json`); }
  themaListe(id) { return this.json(`themen/${id}_liste.json`); }   // Klappliste des Themenbaums (Spec Themenbaum §6)
  ebene(name) { return this.json(`ebenen/${name}.json`); }
  layout(name) { return this.json(`layout/${name}.json`); }
  hauptgruppen() { return this.json("hauptgruppen.json"); }
  stadtteilePolygone() { return this.json("stadtteile.geojson"); }
  perspektivenIndex() { return this.json("perspektiven/index.json"); }
  kapitel(id) { return this.json(`perspektiven/${id}.json`); }
  herkunft(name) { return this.json(`herkunft/${name}.json`); }
  punkte() { return this.json("perspektiven/bergbau_punkte.json"); }
  zechen() { return this.json("zechen.geojson"); }
}
