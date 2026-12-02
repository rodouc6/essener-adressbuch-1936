import test from "node:test";
import assert from "node:assert/strict";
import { themaKlasse, imThema } from "../js/themaklasse.js";

// Themen wie in site/daten/themen/*.json (gekürzt).
const BERUFE = { id: "berufe", filter: { ebenen: ["I"] }, farbe: { art: "kategorien", feld: "stellung", werte: { arbeiter: "#e69f00", angestellte: "#56b4e9", gemischt: "#ffffff" }, sonst: "#c8c8c8" },
  schalter: { feld: "stellung", klassen: ["arbeiter", "angestellte", "gemischt", "ungeprueft"] } };
const BERGBAU = { id: "bergbau", filter: { ebenen: ["I"] }, farbe: { art: "kategorien", feld: "bergbau", werte: { leitung: "#4c1d95", aufsicht: "#60a5fa", belegschaft: "#c2410c", invaliden: "#047857" } },
  schalter: { praefix: "n_bb_", klassen: ["leitung", "aufsicht", "belegschaft", "invaliden"], namen: { leitung: "Leitung und Beamte", aufsicht: "Aufsicht", belegschaft: "Belegschaft", invaliden: "Berginvaliden" } } };
const BESITZ = { id: "besitz", filter: { ebenen: ["II"], praesenz: "n_besitz" }, farbe: { art: "kategorien", feld: "besitz", werte: { industrie: "#b91c1c", gemischt: "#ffffff" }, sonst: "#c8c8c8" },
  schalter: { feld: "besitz", klassen: ["industrie", "gemischt", "ungeprueft"] } };
const I = (stellung, quelle = "hand", norm = "Bergmann") => ({ teil: "I", beruf_norm: norm, stellung, stellung_quelle: quelle });

test("Berufe: Mehrheit nur mit mehr als der Hälfte der Bewohner mit geprüftem Beruf (Regel _stellung)", () => {
  const e = [I("arbeiter"), I("arbeiter"), I("arbeiter", "vorschlag"), I("angestellte"), I("angestellte"), { teil: "I", beruf_norm: "", stellung: "" }, { teil: "II" }];
  assert.deepEqual(themaKlasse(BERUFE, { n_I: 6, stellung: "arbeiter" }, e), { farbe: "#e69f00", text: "Mehrheit: Arbeiter (3 von 5 Bewohnern mit geprüftem Beruf; eine Stellung ist Vorschlag der Automatik)" });
  // genau die Hälfte ist keine Mehrheit
  const halb = [I("arbeiter"), I("arbeiter"), I("angestellte"), I("angestellte")];
  assert.deepEqual(themaKlasse(BERUFE, { n_I: 4, stellung: "gemischt" }, halb), { farbe: "#ffffff", text: "mehrere Stellungen: keine hat mehr als die Hälfte der 4 Bewohner mit geprüftem Beruf" });
  assert.equal(themaKlasse(BERUFE, { n_I: 1, stellung: "ungeprueft" }, [{ teil: "I", beruf_norm: "" }]).text, "ungeprüft: kein Bewohner mit geprüftem Beruf");
  assert.equal(themaKlasse(BERUFE, { n_I: 1, stellung: "arbeiter" }, [I("arbeiter")]).text, "Mehrheit: Arbeiter (1 von 1 Bewohner mit geprüftem Beruf)");
  // Geprüfter Beruf ohne Stellung zählt als „unbestimmt“ im Nenner (wie UNBESTIMMT im Export)
  assert.equal(themaKlasse(BERUFE, { n_I: 3, stellung: "gemischt" }, [I("arbeiter"), I(""), I("")]), null);   // Regel ergäbe „unbestimmt“: Abweichung → nichts
  // Punktattribut passt nicht zu den Einträgen: lieber keine Zeile als eine falsche
  assert.equal(themaKlasse(BERUFE, { n_I: 2, stellung: "angestellte" }, [I("arbeiter"), I("arbeiter")]), null);
});

test("Bergbau: höchste Gruppe in der Rangfolge, mit abgeschalteten Klassen die höchste eingeschaltete", () => {
  const eig = { n_I: 4, n_bb_aufsicht: 1, n_bb_belegschaft: 3, bergbau: "aufsicht" };
  assert.deepEqual(themaKlasse(BERGBAU, eig), { farbe: "#60a5fa", text: "höchste Gruppe im Haus: Aufsicht (Aufsicht 1, Belegschaft 3)" });
  assert.deepEqual(themaKlasse(BERGBAU, eig, [], "belegschaft,invaliden"), { farbe: "#c2410c", text: "höchste eingeschaltete Gruppe im Haus: Belegschaft (Aufsicht 1, Belegschaft 3)" });
  assert.deepEqual(themaKlasse(BERGBAU, { n_I: 3, n_bb_belegschaft: 2, bergbau: "belegschaft" }), { farbe: "#c2410c", text: "Bergbau-Gruppe im Haus: Belegschaft (2 Bewohner)" });
  assert.equal(themaKlasse(BERGBAU, { n_I: 2 }), null);                          // kein Bergbau im Haus: gehört nicht zum Thema
  assert.equal(themaKlasse(BERGBAU, { ...eig, bergbau: "belegschaft" }), null);   // Attribut widerspricht der Rangfolge
});

test("Besitz: Kategorie mit Herkunft und Regelvermerk, mehrere Kategorien, ungeprüft", () => {
  assert.deepEqual(themaKlasse(BESITZ, { n_II: 1, besitz: "industrie", besitz_quelle: "eintrag", besitz_pruefung: "hand" }), { farbe: "#b91c1c", text: "Besitzklasse: Industrie (eigene Eigentümerangabe)" });
  assert.equal(themaKlasse(BESITZ, { n_I: 2, n_besitz: 1, besitz: "privatperson", besitz_quelle: "spanne", besitz_pruefung: "regel" }).text,
    "Besitzklasse: Privatperson (Hausnummernspanne im Adressbuch; per Regel: Person ohne Firmenname → Privatperson)");
  assert.equal(themaKlasse(BESITZ, { n_II: 2, besitz: "gemischt", besitz_quelle: "eintrag" }).text, "Besitzklasse: mehrere Kategorien (eigene Eigentümerangabe)");
  assert.deepEqual(themaKlasse(BESITZ, { n_II: 1, besitz: "ungeprueft" }), { farbe: "#c8c8c8", text: "Besitzklasse ungeprüft" });
  assert.equal(themaKlasse(BESITZ, { n_I: 3, besitz: "ungeprueft" }), null);      // weder Teil II noch belegter Besitz: nicht im Thema
});

test("imThema und Themen ohne Kategorienfarbe", () => {
  assert.equal(imThema(BESITZ, { n_I: 1, n_besitz: 1 }), true);
  assert.equal(imThema(BERUFE, { n_II: 1 }), false);
  assert.equal(themaKlasse(null, { n_I: 1 }), null);
  assert.equal(themaKlasse({ farbe: { art: "einfach", wert: "#111" } }, { n_I: 1 }), null);
});
