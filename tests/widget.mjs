// cairn.widget tests: the shared vectors (tests/vectors/widget/*.json, the contract with cairn-lua: the same steps must
// give the same host-call log and the same WidgetInfo), the templates against layout-core's golden file, the examples of
// docs/widget.md, and what only cairn-js has (gag).
// Run: node tests/widget.mjs   (after: GOWORK=off go run ./tools/build wpmu)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canon, loadWidgetVectors, runWidgetVector } from "./widget_harness.mjs";

const dir = new URL("./vectors/widget/", import.meta.url);
let n = 0;
for (const v of loadWidgetVectors(dir)) {
  const got = await runWidgetVector(v, "../dist/cairn.wpmu.js");
  assert.deepStrictEqual(canon(got), canon(v.expect), `${v.name}: the log differs`);
  n++;
}
console.log(`widget: ${n} vectors ok`);

// the templates are layout-core's, byte for byte
const golden = JSON.parse(readFileSync(new URL("templates.json", dir), "utf8"));
const deep = (p) => new Proxy(() => undefined, { get: (_, k) => (k === "canvas" || k === "mudart" ? undefined : deep(p + "." + String(k))), apply: () => ({ windows: [], console: null, heads: [], current: "main" }) });
globalThis.wpmu = { ui: { _raw: deep("raw"), el: { bind() {}, set() {} } }, log: { error() {}, warn() {}, info() {} } };
const cairn = await import(new URL("../dist/cairn.wpmu.js?templates", import.meta.url));
const T = cairn.widget._templates;
const kinds = { "log": "log", "text": "text", "bars": "bars", "list": "list", "buttons": "buttons" };
for (const g of golden) {
  assert.equal(T.widgetXml(kinds[g.kind], g.spec), g.xml, `${g.name}: xml`);
  assert.deepStrictEqual(canon(T.widgetDoc(g.kind, g.spec)), canon(g.doc), `${g.name}: doc`);
  assert.equal(T.layoutId(g.spec.id), g.layoutId);
  assert.equal(T.dataName(g.spec.id), g.dataName);
  assert.equal(T.windowId(g.spec.id), g.windowId);
}
console.log(`widget: ${golden.length} templates equal layout-core's`);
assert.throws(() => T.widgetXml("bars", { id: "x", bars: [{ id: "a", colour: "#ff0000" }] }), (e) => e.code === "BAD_OPTION");
assert.ok(!golden.some((g) => /#[0-9a-fA-F]{3,8}/.test(g.xml)), "no colour literal");

// the examples of the docs are in the page, as the vectors run them
const docs = readFileSync(new URL("../docs/widget.md", import.meta.url), "utf8");
for (const v of loadWidgetVectors(dir).filter((x) => x.name.startsWith("example-"))) {
  assert.ok(docs.includes(v.steps[0].script.js), `${v.name}: docs/widget.md holds the example exactly`);
}
console.log("widget: the docs examples are the tested ones");

// gag: only where triggers exist (cairn-lua raises UNSUPPORTED)
{
  const gagged = [];
  const trig = [];
  globalThis.wpmu = {
    ui: { _raw: { wm: { window: (s) => ({ id: s.id, tree: "t" }), op() {}, info: () => ({ windows: [] }), on() {}, data: { set() {} }, patch() {}, theme: {} }, callback: () => "c", catalogue: () => ({}) }, el: { bind() {}, set() {} } },
    log: { error() {}, warn() {}, info() {} },
    triggers: { add: (s) => { trig.push(s); return trig.length; }, remove() {} },
    line: { text: () => "", gag: () => gagged.push(1) },
  };
  const c = await import(new URL("../dist/cairn.wpmu.js?gag", import.meta.url));
  const w = c.widget.log({ id: "g", match: ["spam"], gag: true });
  trig[0].fn({ line: "a spam line" });
  trig[0].fn({ line: "fine" });
  assert.equal(gagged.length, 1);
  assert.equal(w.info().id, "g");
  console.log("widget: gag ok");
}
