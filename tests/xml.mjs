// XML layer 2 tests: layout XML -> compiled form, against the shared vectors (tools/gen_xml_vectors.mjs).
// Run: node tests/xml.mjs   (after: GOWORK=off go run ./tools/build wpmu)
// Vectors: tests/vectors/xml/*.json. Kinds: (default) {name, xml, expect: CLayout}; "loadSource" {name, xml?,
// compiled?, expectSource}; "defs", "catalogue" and "gmcp" {name, xml, expect}; "error" {name, xml, expectError: {code, line?, col?}}.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const recorder = (path) => new Proxy(() => undefined, {
  get: (_, k) => recorder(path + "." + String(k)),
  apply: () => ({ windows: [], console: null, heads: [], current: "main" }),
});
globalThis.wpmu = { ui: { _raw: recorder("raw") }, log: { error() {}, warn() {}, info() {} } };
const cairn = await import(new URL("../dist/cairn.wpmu.js", import.meta.url));

const dir = new URL("./vectors/xml/", import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
let n = 0;
const timings = [];
for (const f of files) {
  const v = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
  n++;
  const kind = v.kind || "parse";
  if (kind === "parse") {
    const t0 = performance.now();
    const got = cairn.layout.parseXML(v.xml);
    timings.push([v.name, v.xml.length, performance.now() - t0]);
    // `source` is the file path and is not known to a parse; everything else must be identical, sourceFnv included
    const { source: _a, ...want } = v.expect;
    const { source: _b, ...have } = got;
    assert.deepStrictEqual(have, want, `${v.name}: compiled form differs from the reference compiler`);
    assert.equal(cairn.layout.fnv1a(v.xml), v.expect.sourceFnv, `${v.name}: sourceFnv`);
    // the same text through the DOM and fromDOM is the same thing
    assert.deepStrictEqual(cairn.layout.fromDOM(cairn.xml.parseScript(v.xml), "", cairn.layout.fnv1a(v.xml)), { ...have, source: "" }, `${v.name}: fromDOM`);
    // and in slices
    const h = cairn.layout.parseXMLChunked(v.xml, 1);
    let steps = 0;
    while (!h.step()) steps++;
    assert.deepStrictEqual(h.result(), { ...have, source: "" }, `${v.name}: chunked`);
  } else if (kind === "defs") {
    const got = cairn.layout.parseWidgetDefsXML(v.xml);
    const { source: _a, ...want } = v.expect;
    const { source: _b, ...have } = got;
    assert.deepStrictEqual(have, want, `${v.name}: widget definitions differ from the reference compiler`);
  } else if (kind === "catalogue" || kind === "gmcp") {
    const got = kind === "gmcp" ? cairn.layout.parseGmcpXML(v.xml, { compiledNames: true }) : cairn.layout.parseCatalogueXML(v.xml);
    const { source: _a, ...want } = v.expect;
    const { source: _b, ...have } = got;
    assert.deepStrictEqual(JSON.parse(JSON.stringify(have)), want, `${v.name}: compiled form`);
  } else if (kind === "loadSource") {
    const l = cairn.layout.loadSource({ xml: v.xml, compiled: v.compiled });
    assert.equal(l.source, v.expectSource, `${v.name}: source`);
    if (v.expectId !== undefined) assert.equal(l.id, v.expectId, `${v.name}: id`);
  } else if (kind === "error") {
    assert.throws(() => cairn.layout.parseXML(v.xml), (e) => {
      assert.equal(e.code, v.expectError.code, `${v.name}: code`);
      if (v.expectError.line !== undefined) assert.equal(e.line, v.expectError.line, `${v.name}: line`);
      if (v.expectError.col !== undefined) assert.equal(e.col, v.expectError.col, `${v.name}: col`);
      return true;
    });
  }
}
console.log(`xml: ${n} vectors ok`);
if (process.env.TIMINGS) for (const [name, len, ms] of timings) console.log(`  ${name}: ${len} chars, ${ms.toFixed(2)} ms`);

// --- a host with its own layout reader (abi.layout.parse) is used when there is XML and no compiled form
{
  const parse = () => ({ format: 1, kind: "layout", id: "from-native", version: "1", screens: [{ id: "s", root: [{ w: "label", props: { text: "n" } }] }] });
  const raw = new Proxy(recorder("raw"), { get: (t, k) => (k === "layout" ? { parse } : t[k]) });
  globalThis.wpmu = { ui: { _raw: raw }, log: { error() {}, warn() {}, info() {} } };
  const c2 = await import(new URL("../dist/cairn.wpmu.js?native" + Math.random(), import.meta.url));
  const l = c2.layout.loadSource({ xml: "<layout id='x'/>" });
  assert.equal(l.source, "native");
  assert.equal(l.id, "from-native");
  // without XML there is nothing to parse: the compiled form is used
  assert.equal(c2.layout.loadSource({ compiled: { format: 1, kind: "layout", id: "c", screens: [{ id: "s", root: [] }] } }).source, "compiled");
  assert.throws(() => c2.layout.loadSource({}), (e) => e.code === "BAD_LAYOUT");
  console.log("xml: native layout reader ok");
}
