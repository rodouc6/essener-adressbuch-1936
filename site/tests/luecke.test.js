import test from "node:test";
import assert from "node:assert/strict";
import { LUECKE_LANG, LUECKE_KURZ, lueckeFaksimileUrl, lueckeHinweisHtml } from "../js/luecke.js";

test("Lücke H–J: Wortlaut sagt „in der Transkription“, nie „Vorlage“ (B76)", () => {
  for (const t of [LUECKE_LANG, LUECKE_KURZ]) {
    assert.match(t, /in der Transkription/); assert.match(t, /186–258/); assert.doesNotMatch(t, /Vorlage/);
    assert.match(t, /Teil II/); assert.match(t, /Teil III/);
  }
});

test("Lücke H–J: Faksimile-Link auf Teil I, S. 186 aus der Tabelle, sonst kein Link (B73)", () => {
  assert.equal(lueckeFaksimileUrl({ "I-186": 208 }), "https://www.digibib.genealogy.net/viewer/image/857439804_1936/208/");
  assert.equal(lueckeFaksimileUrl(null), null);
  assert.equal(lueckeFaksimileUrl({ "I-185": 207 }), null);
  const mit = lueckeHinweisHtml({ "I-186": 208 }, true);
  assert.match(mit, /^<div class="hinweis warn luecke-hj">Keine Treffer\. Einwohner/);
  assert.match(mit, /href="https:\/\/www\.digibib\.genealogy\.net\/viewer\/image\/857439804_1936\/208\/"/);
  assert.doesNotMatch(lueckeHinweisHtml(null), /<a /);
  assert.doesNotMatch(lueckeHinweisHtml(null), /Keine Treffer/);
});
