import test from "node:test";
import assert from "node:assert/strict";
import { zitatText, eintragText, QUELLE, TRANSKRIPTION } from "../js/zitat.js";

const DATUM = new Date(2026, 11, 2);

test("zitatText (B46): Quelle mit Teil und Seite, Eintrag aus der Transkription, Faksimile, Karte, Abrufdatum", () => {
  const e = { id: "15", teil: "I", seite: "I-265", name: "Kannengießer", vorname: "Karl", beruf: "Bergm.", stand: "", beruf_norm: "Bergmann" };
  assert.equal(zitatText({ e, adresse: "Hermannstr. 25", faksimile: "https://www.digibib.genealogy.net/viewer/image/857439804_1936/301/", karte: "https://x.de/karte.html?id=ab.15", datum: DATUM }),
    "Essener Adreßbuch 1936 (Verlag August Scherl), Teil I (Einwohner), Seite I-265: Kannengießer, Karl, Bergm., Hermannstr. 25. " +
    "Faksimile: https://www.digibib.genealogy.net/viewer/image/857439804_1936/301/. Transkription: Verein für Computergenealogie, CC BY-SA 4.0. Karte: Essen 1936 – Das Adressbuch auf der Karte, https://x.de/karte.html?id=ab.15. Abgerufen am 2.12.2026.");
});

test("zitatText: ohne Seitenbild sagt das Zitat es; Teil III mit Firmenzeile, Teil II mit Stand", () => {
  const z = zitatText({ e: { teil: "III", seite: "III-039", name: "Schäfer", vorname: "W.", firma: "W. Schäfer, Dekorationsmaler" }, adresse: "Grenzstr. 1", karte: "k", datum: DATUM });
  assert.match(z, /^Essener Adreßbuch 1936 \(Verlag August Scherl\), Teil III \(Gewerbe\), Seite III-039: W\. Schäfer, Dekorationsmaler, Grenzstr\. 1\. Faksimile: im Digitalisat nicht vorhanden\. Transkription: Verein für Computergenealogie, CC BY-SA 4\.0\. Karte: /);
  assert.equal(eintragText({ teil: "II", name: "Kannengießer", stand: "Erben" }), "Kannengießer, Erben");
  assert.ok(QUELLE.includes("Adreßbuch 1936"));
});

test("zitatText nennt die Transkription vor der Karte (Namensnennung nach CC BY-SA)", () => {
  const z = zitatText({ e: { teil: "I", seite: "I-1", name: "A" }, karte: "k", datum: DATUM });
  assert.equal(TRANSKRIPTION, "Verein für Computergenealogie, CC BY-SA 4.0");
  assert.ok(z.indexOf("Transkription: Verein für Computergenealogie, CC BY-SA 4.0. ") < z.indexOf("Karte: "));
  assert.ok(z.indexOf("Faksimile: ") < z.indexOf("Transkription: "));
});
