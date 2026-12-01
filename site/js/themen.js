// Ein Thema ist eine Voreinstellung: Merkmalsfilter, Farbregel, Zusatzebenen, Text (Spec §8).

// Schalter eines Themas (Spec Bergbau §5): welche Klassen an sind, welcher Kartenfilter und welche Farbe daraus folgt.
// `klassen` ist der URL-String: "" = alle, "keine" = keine, sonst Komma-Liste; Unbekanntes fällt weg.
export function schalterKlassen(thema, klassen = "") {
  const s = thema && thema.schalter;
  if (!s || !Array.isArray(s.klassen)) return [];
  if (klassen === "keine") return [];
  if (!klassen) return [...s.klassen];
  const gew = new Set(String(klassen).split(",").map((k) => k.trim()));
  return s.klassen.filter((k) => gew.has(k));
}
// Zwei Schalterformen: `praefix` zählt Personen je Klasse (Bergbau: n_bb_<klasse> > 0, Farbe nach Rang);
// `feld` wählt Adressen nach dem Wert im Farbfeld (Besitz, Berufe: ein Wert je Adresse, Farbe bleibt am Feld).
const feld = (thema, k) => [">", ["coalesce", ["get", `${thema.schalter.praefix}${k}`], 0], 0];
export function schalterFilter(thema, klassen = "") {
  const an = schalterKlassen(thema, klassen);
  if (!an.length) return null;
  if (thema.schalter.feld) return ["match", ["get", thema.schalter.feld], an, true, false];
  return ["any", ...an.map((k) => feld(thema, k))];
}
// Farbe nach Rang: die Reihenfolge in schalter.klassen ist der Rang; abgeschaltete Klassen färben nicht.
// Im Feld-Modus färbt jeder eingeschaltete Wert mit seiner Farbe; ein Wert ohne Farbe (ungeprüft) mit `sonst`.
export function schalterFarbe(thema, klassen = "") {
  const an = schalterKlassen(thema, klassen);
  const werte = (thema.farbe && thema.farbe.werte) || {};
  const sonst = (thema.farbe && thema.farbe.sonst) || "#c8c8c8";
  if (!an.length) return sonst;     // ein `case`/`match` ohne Bedingung ist für MapLibre ungültig
  if (thema.schalter.feld) return ["match", ["get", thema.schalter.feld], ...an.flatMap((k) => [k, werte[k] || sonst]), sonst];
  return ["case", ...an.flatMap((k) => [feld(thema, k), werte[k] || "#c8c8c8"]), sonst];
}

// Schalter „Vorschläge ausblenden“ (B35): mit vorschlaege = "aus" nur Häuser, deren Farbe ganz auf handgeprüften Stellungen
// beruht (thema.vorschlag.feld = Zahl der Vorschläge im Haus, 0). Die übrigen Häuser bleiben, wie sie sind — keine neue Zählung.
export function vorschlagFilter(thema, vorschlaege = "") {
  const f = thema && thema.vorschlag && thema.vorschlag.feld;
  return f && vorschlaege === "aus" ? ["==", ["coalesce", ["get", f], 0], 0] : null;
}
const beide = (a, b) => (a && b ? ["all", a, b] : a || b || null);

export function farbregel(thema, klassen = "", vorschlaege = "") {
  const f = thema.farbe;
  if (!f) return null;
  if (f.art === "einfach") return { merkmal: thema.filter?.merkmal || null, ausdruck: f.wert };
  if (f.art === "skala") {
    const stufen = f.stufen.flatMap(([w, farbe]) => [w, farbe]);
    return { merkmal: f.merkmal, ausdruck: ["interpolate", ["linear"], ["coalesce", ["get", `m_${f.merkmal}`], 0], ...stufen] };
  }
  if (f.art === "kategorien") {
    // praesenz: Zählfeld, das statt der Ebenen-Summe genügt (Thema Besitz: n_besitz, Spannen-Häuser ohne Teil-II-Zeile)
    const praesenz = thema.filter?.praesenz || null;
    if (thema.schalter) {
      return { merkmal: null, ausdruck: schalterFarbe(thema, klassen), kategorien: f.werte || {}, sonst: f.sonst || "#c8c8c8",
               filter: beide(schalterFilter(thema, klassen), vorschlagFilter(thema, vorschlaege)), klassen: schalterKlassen(thema, klassen), praesenz };
    }
    const paare = Object.entries(f.werte || {}).flatMap(([k, farbe]) => [k, farbe]);
    return { merkmal: null, ausdruck: ["match", ["get", f.feld], ...paare, f.sonst || "#c8c8c8"], kategorien: f.werte || {}, sonst: f.sonst || "#c8c8c8", filter: vorschlagFilter(thema, vorschlaege), praesenz };
  }
  return null;
}

export async function ladeThema(lader, id, klassen = "", vorschlaege = "") {
  const t = await lader.thema(id);
  if (!t) return null;
  // kacheln: eigene Kacheldatei themen/<id>.pmtiles (Spec Themenkacheln §2); fehlt sie im Index (älteres
  // Datenpaket), verhält sich die Karte wie ohne Themenquelle.
  const index = (await lader.json("themen/index.json")) || [];
  const eintrag = index.find((e) => e.id === id);
  return { ...t, farbregel: farbregel(t, klassen, vorschlaege), ebenen: t.filter?.ebenen || null, kacheln: !!(eintrag && eintrag.kacheln) };
}

// ID der Themenquelle für die Karte: nur mit Kacheldatei und nur, wenn die aktiven Ebenen Teilmenge der
// Themen-Ebenen sind — die Kacheln tragen nur Adressen der Themen-Ebenen, sonst zeigte die Karte still weniger.
export function themaQuelleFuer(thema, ebene) {
  if (!thema || !thema.kacheln) return null;
  if (thema.ebenen && !(ebene || []).every((e) => thema.ebenen.includes(e))) return null;
  return thema.id;
}

export async function themenListe(lader) {
  const l = (await lader.json("themen/index.json")) || [];
  return l.filter((t) => t.freigegeben).map((t) => ({ id: t.id, titel: t.titel }));
}
