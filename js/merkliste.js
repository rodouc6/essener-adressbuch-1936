// Merkliste: gespeicherte Auswahlen von Karte (karte.html) und Auswertung (auswertung.html).
// Ein Eintrag ist Name, Notiz und die Adresse der Auswahl (der Teil hinter dem „?“); die Daten selbst liegen nicht darin.
// Abgelegt wird im Speicher des Browsers (localStorage), ohne Konto: nur auf diesem Gerät, und der Browser darf ihn leeren.
// Zum Behalten und Weitergeben gibt es die Liste als CSV mit dem Link je Zeile; die Datei lässt sich wieder einlesen.
// Dieses Modul rechnet nur; die Bedienung steht in merkliste_feld.js.
import { csvZeile } from "./exportcsv.js";

export const SCHLUESSEL = "essen1936.merkliste";
export const MAX_EINTRAEGE = 200, MAX_NAME = 80, MAX_NOTIZ = 600;
export const SEITEN = { karte: { datei: "karte.html", titel: "Karte" }, auswertung: { datei: "auswertung.html", titel: "Auswertung" }, vergleich: { datei: "vergleich.html", titel: "Vergleich" } };
// Als Ebene eines Vergleichs taugen Auswahlen der Karte und der Auswertung, ein gemerkter Vergleich selbst nicht.
export const ALS_EBENE = ["karte", "auswertung"];

const kurz = (text, max) => { const t = String(text ?? "").replace(/\s+/g, " ").trim(); return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t; };
const ohneFrage = (q) => String(q ?? "").replace(/^\?/, "");

// Nur was die Form eines Eintrags hat, bleibt; alles andere (fremde oder beschädigte Daten im Speicher) fällt weg.
export function pruefe(roh) {
  if (!Array.isArray(roh)) return [];
  const ids = new Set(), liste = [];
  for (const e of roh) {
    if (!e || typeof e !== "object" || typeof e.id !== "string" || !e.id || ids.has(e.id) || !SEITEN[e.seite] || typeof e.q !== "string") continue;
    ids.add(e.id);
    liste.push({ id: e.id, seite: e.seite, q: ohneFrage(e.q), name: kurz(e.name, MAX_NAME) || "ohne Namen", notiz: String(e.notiz ?? "").slice(0, MAX_NOTIZ),
      beschreibung: String(e.beschreibung ?? ""), zeit: Number.isFinite(e.zeit) ? e.zeit : 0 });
    if (liste.length >= MAX_EINTRAEGE) break;
  }
  return liste;
}

// speicher: localStorage oder etwas mit getItem/setItem. Gibt { liste, fehler } zurück; fehler = true, wenn der Browser
// das Lesen verweigert (dann lässt sich auch nichts ablegen).
export function lies(speicher) {
  try {
    const text = speicher.getItem(SCHLUESSEL);
    if (!text) return { liste: [], fehler: false };
    return { liste: pruefe(JSON.parse(text)), fehler: false };
  } catch (f) {
    return { liste: [], fehler: !(f instanceof SyntaxError) };
  }
}
export function schreibe(speicher, liste) {
  try { speicher.setItem(SCHLUESSEL, JSON.stringify(liste)); return true; } catch { return false; }
}

// Die Auswahl in Worten, eine Zeile je Suche und je Merkmal: „Stellung im Beruf: Arbeiter, Angestellte“.
// merkmale: [{ k, titel }], wahl: { k: [werte] }, text(m, wert) → Anzeigename, marken: [{ text }] (Suchen der Karte).
export function auswahlZeilen(merkmale, wahl, text, marken = []) {
  const zeilen = [];
  if (marken.length) zeilen.push(`Suche: ${marken.map((m) => m.text).join(", ")}`);
  for (const m of merkmale) { const w = wahl[m.k] || []; if (w.length) zeilen.push(`${m.titel}: ${w.map((x) => text(m, x)).join(", ")}`); }
  return zeilen;
}
// Vorschlag für den Namen: die Werte ohne die Merkmalstitel, gekürzt.
export function vorschlagName(zeilen) {
  return kurz(zeilen.map((z) => z.slice(z.indexOf(": ") + 2)).join(" · "), MAX_NAME) || "Ganze Stadt";
}

// Legt die Auswahl oben in die Liste. Steht dieselbe Auswahl (Seite und Adresse) schon darin, bleibt die Liste, wie sie ist.
// Gibt { liste, eintrag, schon, voll } zurück.
export function hinzu(liste, { seite, q, name, beschreibung }, jetzt) {
  const adr = ohneFrage(q), da = liste.find((e) => e.seite === seite && e.q === adr);
  if (da) return { liste, eintrag: da, schon: true, voll: false };
  if (liste.length >= MAX_EINTRAEGE) return { liste, eintrag: null, schon: false, voll: true };
  let id = `m${Math.round(jetzt).toString(36)}`;
  for (let i = 2; liste.some((e) => e.id === id); i++) id = `m${Math.round(jetzt).toString(36)}-${i}`;
  const eintrag = { id, seite, q: adr, name: kurz(name, MAX_NAME) || "ohne Namen", notiz: "", beschreibung: String(beschreibung ?? ""), zeit: jetzt };
  return { liste: [eintrag, ...liste], eintrag, schon: false, voll: false };
}
export function aendere(liste, id, { name, notiz }) {
  return liste.map((e) => (e.id !== id ? e : { ...e, name: name === undefined ? e.name : kurz(name, MAX_NAME) || e.name, notiz: notiz === undefined ? e.notiz : String(notiz).slice(0, MAX_NOTIZ) }));
}
export function entferne(liste, id) { return liste.filter((e) => e.id !== id); }
// Setzt einen gelöschten Eintrag an seinen alten Platz zurück (Rückgängig).
export function setzeZurueck(liste, eintrag, platz) {
  if (!eintrag || liste.some((e) => e.id === eintrag.id)) return liste;
  const neu = [...liste]; neu.splice(Math.max(0, Math.min(platz, neu.length)), 0, eintrag); return neu;
}

export const adresse = (e) => `${SEITEN[e.seite].datei}${e.q ? "?" + e.q : ""}`;
export function datumText(zeit) {
  if (!zeit) return "";
  const d = new Date(zeit), zwei = (n) => String(n).padStart(2, "0");
  return `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}`;
}

// Die Liste als CSV: eine Zeile je Eintrag, der Link öffnet die Auswahl wieder. basis: Adresse des Ordners der Seiten.
export function alsCsv(liste, basis, trenner = ",") {
  const zeilen = [csvZeile(["name", "notiz", "seite", "auswahl", "gespeichert", "link"], trenner),
    ...liste.map((e) => csvZeile([e.name, e.notiz, SEITEN[e.seite].titel, e.beschreibung, datumText(e.zeit), new URL(adresse(e), basis).href], trenner))];
  return "﻿" + zeilen.join("\r\n") + "\r\n";
}

// ---- Gesicherte Liste wieder einlesen (Entscheidung Christos 2026-12-17, S12.F2) ----
// Datei → Text: UTF-8; speichert Excel sie neu, ist es oft Windows-1252. puffer: ArrayBuffer.
export function textAusDatei(puffer) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(puffer); } catch { return new TextDecoder("windows-1252").decode(puffer); }
}
// CSV → Zeilen aus Feldern: Anführungszeichen, verdoppelte Anführungszeichen und Umbrüche im Feld; Trenner aus der Kopfzeile.
export function csvZeilen(text) {
  const t = String(text ?? "").replace(/^\uFEFF/, ""), kopf = t.slice(0, (t.search(/[\r\n]/) + 1 || t.length + 1) - 1);
  const trenner = [";", ",", "\t"].map((z) => [kopf.split(z).length, z]).sort((a, b) => b[0] - a[0])[0][1];
  const zeilen = [];
  let zeile = [], feld = "", inAnf = false;
  const fertig = () => { zeile.push(feld); feld = ""; if (zeile.some((f) => f.trim())) zeilen.push(zeile); zeile = []; };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inAnf) { if (c !== '"') feld += c; else if (t[i + 1] === '"') { feld += '"'; i++; } else inAnf = false; }
    else if (c === '"' && !feld) inAnf = true;
    else if (c === trenner) { zeile.push(feld); feld = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; fertig(); }
    else feld += c;
  }
  if (feld || zeile.length) fertig();
  return zeilen;
}
const gleicheAuswahl = (q) => new URLSearchParams(ohneFrage(q)).toString();   // unabhängig davon, wie Umlaute kodiert sind
const ohneSchutz = (s) => s.replace(/^'(?=[=+\-@])/, "");                       // Schutzzeichen gegen Formeln, siehe csvZeile

// Einträge aus dem Text einer gesicherten Liste. Vom Link zählen nur die Seite (Karte, Auswertung, Vergleich) und die Auswahl
// hinter dem „?“, nie die Internetadresse: So geht die Liste auch nach einem Umzug der Seite, und fremde Links kommen nicht hinein.
// Gibt { eintraege, unlesbar } zurück oder null, wenn die Datei keine gesicherte Merkliste ist.
export function ausCsv(text) {
  const [kopf, ...zeilen] = csvZeilen(text), namen = (kopf || []).map((f) => f.trim().toLowerCase()), nr = (n) => namen.indexOf(n);
  if (nr("name") < 0 || nr("link") < 0) return null;
  const eintraege = [];
  let unlesbar = 0;
  for (const z of zeilen) {
    const feld = (n) => ohneSchutz(String(z[nr(n)] ?? "").trim()), link = feld("link").split("#")[0], i = link.indexOf("?");
    const datei = (i < 0 ? link : link.slice(0, i)).split("/").pop(), seite = Object.keys(SEITEN).find((s) => SEITEN[s].datei === datei || (s === "karte" && datei === "karte-neu.html"));   // Arbeitsname bis 2026-12-17, in früh gesicherten Listen
    if (!seite) { unlesbar++; continue; }
    const d = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(feld("gespeichert"));
    eintraege.push({ seite, q: i < 0 ? "" : link.slice(i + 1), name: kurz(feld("name"), MAX_NAME) || "ohne Namen", notiz: feld("notiz").slice(0, MAX_NOTIZ), beschreibung: feld("auswahl"),
      zeit: d ? new Date(+d[3], +d[2] - 1, +d[1]).getTime() : 0 });
  }
  return { eintraege, unlesbar };
}
// Fügt nur Fehlendes hinzu, ans Ende und in der Reihenfolge der Datei. Was schon in der Liste steht, behält Name und Notiz; nur
// eine leere Notiz wird ergänzt. Gibt { liste, neu, ergaenzt, schon, abweichend, zuViel } zurück; abweichend = Namen der
// Einträge, deren Name oder Notiz in der Datei anders lautet und hier unverändert blieb.
export function nimmAuf(liste, eintraege) {
  const r = { liste: [...liste], neu: 0, ergaenzt: 0, schon: 0, abweichend: [], zuViel: 0 };
  for (const e of eintraege) {
    const platz = r.liste.findIndex((x) => x.seite === e.seite && gleicheAuswahl(x.q) === gleicheAuswahl(e.q));
    if (platz >= 0) {
      const da = r.liste[platz], leer = !da.notiz.trim() && !!e.notiz.trim();
      if (leer) { r.liste[platz] = { ...da, notiz: e.notiz }; r.ergaenzt++; } else r.schon++;
      if (da.name !== e.name || (!leer && e.notiz.trim() && da.notiz.trim() !== e.notiz.trim())) r.abweichend.push(da.name);
      continue;
    }
    if (r.liste.length >= MAX_EINTRAEGE) { r.zuViel++; continue; }
    const stamm = `e${Math.round(e.zeit).toString(36)}`;
    let id = stamm;
    for (let i = 2; r.liste.some((x) => x.id === id); i++) id = `${stamm}-${i}`;
    r.liste.push({ id, ...e }); r.neu++;
  }
  return r;
}
// Was beim Einlesen geschah, in einem Satz je Sachverhalt.
export function aufnahmeText(r, unlesbar = 0) {
  const n = (z, ein, viele) => `${z} ${z === 1 ? ein : viele}`, t = [r.neu ? `${n(r.neu, "Eintrag", "Einträge")} eingelesen.` : "Nichts Neues in der Datei."];
  if (r.ergaenzt) t.push(`Bei ${n(r.ergaenzt, "vorhandenen Eintrag", "vorhandenen Einträgen")} die Notiz ergänzt.`);
  if (r.schon) t.push(`${n(r.schon, "Eintrag stand", "Einträge standen")} schon in der Liste.`);
  if (r.abweichend.length) t.push(`Name oder Notiz lauten in der Datei anders, hier blieb der vorhandene Text: ${r.abweichend.map((x) => `„${x}“`).join(", ")}.`);
  if (r.zuViel) t.push(`${n(r.zuViel, "Eintrag passte", "Einträge passten")} nicht mehr hinein (höchstens ${MAX_EINTRAEGE}).`);
  if (unlesbar) t.push(`${n(unlesbar, "Zeile", "Zeilen")} ohne gültigen Link übergangen.`);
  return t.join(" ");
}
