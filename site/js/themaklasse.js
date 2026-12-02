// Klasse, nach der ein Haus im aktiven Thema gefärbt ist (B39) — für die Kennzeile in Popup und Hausansicht.
// Die Regeln stehen in pipeline/lib/karte_export.py und müssen hier wörtlich stimmen:
//  - Berufe (Feld stellung, _stellung): nur Teil I mit geprüftem Beruf; eine Stellung mit MEHR ALS DER HÄLFTE → diese Stellung,
//    sonst „mehrere Stellungen“; ohne geprüften Beruf „ungeprüft“. Vorschläge der Automatik zählen mit.
//  - Bergbau (Feld bergbau, rang_gruppe): die höchste Gruppe im Haus in der Rangfolge von schalter.klassen; sind Klassen
//    abgeschaltet, färbt die höchste eingeschaltete (themen.js schalterFarbe).
//  - Besitz (Feld besitz, _besitz/_uebernimm_besitz): eine Kategorie aus den Belegen → diese, verschiedene → „mehrere Kategorien“,
//    Herkunft besitz_quelle (eigene Zeile, gleiche Hausnummer, Hausnummernspanne), besitz_pruefung „regel“ = per Regel.
// Liefert { farbe, text } oder null (kein Thema mit Farbfeld, Haus gehört nicht zum Thema, Daten passen nicht zur Regel).
import { STELLUNGEN, KATEGORIEN } from "./kategorien.js";
import { schalterKlassen } from "./themen.js";

const BESITZ_HERKUNFT = { eintrag: "eigene Eigentümerangabe", nummer: "Eigentümerangabe derselben Hausnummer in anderer Schreibung", spanne: "Hausnummernspanne im Adressbuch" };

function farbeVon(thema, klasse) {
  const f = thema.farbe || {};
  return (f.werte && f.werte[klasse]) || f.sonst || "#c8c8c8";
}

// Gehört das Haus zum Thema? Gleiche Auswahl wie thema_adressen im Export: Summe der Themen-Ebenen > 0 oder Präsenzfeld > 0,
// bei Zähl-Schaltern (praefix) mindestens ein Schalterfeld > 0.
export function imThema(thema, eig) {
  const fi = thema.filter || {};
  const ebenen = fi.ebenen || ["I", "II", "III"];
  const n = (k) => Number(eig[k]) || 0;
  if (!ebenen.some((e) => n(`n_${e}`) > 0) && !(fi.praesenz && n(fi.praesenz) > 0)) return false;
  const s = thema.schalter;
  if (s && s.praefix && !s.klassen.some((k) => n(`${s.praefix}${k}`) > 0)) return false;
  return true;
}

function stellungsKlasse(thema, eig, eintraege) {
  const gepr = eintraege.filter((e) => e.teil === "I" && e.beruf_norm);
  const n = new Map();
  for (const e of gepr) n.set(e.stellung || "unbestimmt", (n.get(e.stellung || "unbestimmt") || 0) + 1);
  const gesamt = gepr.length;
  const [beste, anzahl] = [...n.entries()].sort((a, b) => b[1] - a[1])[0] || [null, 0];
  const regel = !gesamt ? "ungeprueft" : anzahl * 2 > gesamt ? beste : "gemischt";
  if (regel !== eig.stellung) return null;   // Einträge und Punktattribut passen nicht zusammen: lieber nichts als etwas Falsches
  const farbe = farbeVon(thema, regel);
  if (regel === "ungeprueft") return { farbe, text: "ungeprüft: kein Bewohner mit geprüftem Beruf" };
  const vorschlag = gepr.filter((e) => e.stellung_quelle === "vorschlag").length;
  const zusatz = vorschlag ? `; ${vorschlag === 1 ? "eine Stellung ist" : `${vorschlag} Stellungen sind`} Vorschlag der Automatik` : "";
  const bewohner = gesamt === 1 ? "Bewohner" : "Bewohnern";
  if (regel === "gemischt") return { farbe, text: `mehrere Stellungen: keine hat mehr als die Hälfte der ${gesamt} Bewohner mit geprüftem Beruf${zusatz}` };
  return { farbe, text: `Mehrheit: ${STELLUNGEN[regel] || regel} (${anzahl} von ${gesamt} ${bewohner} mit geprüftem Beruf${zusatz})` };
}

function bergbauKlasse(thema, eig, klassen) {
  const s = thema.schalter || {};
  const namen = s.namen || {};
  const n = (k) => Number(eig[`${s.praefix}${k}`]) || 0;
  const vorhanden = (s.klassen || []).filter((k) => n(k) > 0);
  const hoechste = vorhanden[0];
  if (!hoechste || hoechste !== eig.bergbau) return null;   // Punktattribut weicht von der Rangfolge ab: nichts behaupten
  const an = schalterKlassen(thema, klassen);
  const faerbt = vorhanden.find((k) => an.includes(k));
  if (!faerbt) return null;
  const farbe = farbeVon(thema, faerbt);
  // Nur eine Gruppe im Haus: keine Rangfolge zu nennen, nur die Zahl der Bewohner (Teil-I-Einträge) dieser Gruppe.
  if (vorhanden.length === 1) return { farbe, text: `Bergbau-Gruppe im Haus: ${namen[faerbt] || faerbt} (${n(faerbt)} Bewohner)` };
  const liste = vorhanden.map((k) => `${namen[k] || k} ${n(k)}`).join(", ");
  const wort = faerbt === hoechste ? "höchste Gruppe im Haus" : "höchste eingeschaltete Gruppe im Haus";
  return { farbe, text: `${wort}: ${namen[faerbt] || faerbt} (${liste})` };
}

function besitzKlasse(thema, eig) {
  const k = eig.besitz || "ungeprueft";
  const farbe = farbeVon(thema, k);
  if (k === "ungeprueft") return { farbe, text: "Besitzklasse ungeprüft" };
  const teile = [BESITZ_HERKUNFT[eig.besitz_quelle] || "", eig.besitz_pruefung === "regel" ? "per Regel: Person ohne Firmenname → Privatperson" : ""].filter(Boolean);
  const name = k === "gemischt" ? "mehrere Kategorien" : KATEGORIEN[k] || k;
  return { farbe, text: `Besitzklasse: ${name}${teile.length ? ` (${teile.join("; ")})` : ""}` };
}

export function themaKlasse(thema, eig, eintraege = [], klassen = "") {
  const feld = thema && thema.farbe && thema.farbe.art === "kategorien" ? thema.farbe.feld : null;
  if (!feld || !eig || !imThema(thema, eig)) return null;
  if (feld === "stellung") return stellungsKlasse(thema, eig, eintraege);
  if (feld === "bergbau") return bergbauKlasse(thema, eig, klassen);
  if (feld === "besitz") return besitzKlasse(thema, eig);
  return null;
}
