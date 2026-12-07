// XML layer 1 tests: text -> neutral DOM, against hand-written vectors (tests/vectors/xml-dom/*.json).
// Run: node tests/xmldom.mjs   (after: GOWORK=off go run ./tools/build wpmu)
// {name, xml, expect: DOM} | {name, xml, expectOk} | {name, xml, expectError: {code, line, col}}
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const recorder = (path) => new Proxy(() => undefined, {
  get: (_, k) => recorder(path + "." + String(k)),
  apply: () => ({ windows: [], console: null, heads: [], current: "main" }),
});
globalThis.wpmu = { ui: { _raw: recorder("raw") }, log: { error() {}, warn() {}, info() {} } };
const cairn = await import(new URL("../dist/cairn.wpmu.js", import.meta.url));

const dir = new URL("./vectors/xml-dom/", import.meta.url);
let n = 0;
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
  const v = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
  n++;
  if (v.expectError) {
    assert.throws(() => cairn.xml.parse(v.xml), (e) => {
      assert.equal(e.code, v.expectError.code, `${v.name}: code`);
      assert.equal(e.line, v.expectError.line, `${v.name}: line (${e.message})`);
      assert.equal(e.col, v.expectError.col, `${v.name}: col (${e.message})`);
      return true;
    }, v.name);
  } else if (v.expectOk) {
    cairn.xml.parse(v.xml);
  } else {
    assert.deepStrictEqual(cairn.xml.parse(v.xml), v.expect, `${v.name}: DOM`);
  }
  // a host that offers a parser is used; one that throws is reported as BAD_XML
}
console.log(`xml-dom: ${n} vectors ok`);

// --- a host that provides its own parser (abi.xml.parse) is used, and its failures are BAD_XML
{
  const dom = { name: "from-host", attrs: {}, attrOrder: [], children: [], text: "", line: 1, col: 1 };
  const mk = (parse) => {
    globalThis.wpmu = { ui: { _raw: recorder("raw") }, log: { error() {}, warn() {}, info() {} }, xml: { parse } };
    return import(new URL("../dist/cairn.wpmu.js?host" + Math.random(), import.meta.url));
  };
  const ok = await mk(() => dom);
  assert.equal(ok.xml.parse("<ignored/>"), dom, "the host's parser is used");
  assert.equal(ok.xml.parseScript("<a/>").name, "a", "the portable scanner stays available");
  const bad = await mk(() => { const e = new Error("host says no"); e.line = 7; e.col = 9; throw e; });
  assert.throws(() => bad.xml.parse("<a/>"), (e) => e.code === "BAD_XML" && e.line === 7 && e.col === 9);
  const odd = await mk(() => ({ tag: "a" }));
  assert.throws(() => odd.xml.parse("<a/>"), (e) => e.code === "BAD_XML");
  console.log("xml-dom: host parser adapter ok");
}
