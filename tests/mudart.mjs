// cairn.mudart calls only the host ABI: the host's compiled-art reader and its canvas.
// Run: node tests/mudart.mjs   (after: go run ./tools/build wpmu)
import assert from "node:assert/strict";

const asked = [];
const patched = [];
const any = () => new Proxy(() => ({ windows: [], console: null, heads: [], current: "main" }), { get: () => any() });
const raw = {
  canvas: () => true,
  mudart: {
    frame: (source, state) => {
      if (source === "bad.mudart") throw new Error("mudart: not JSON");
      asked.push([source, JSON.parse(JSON.stringify(state))]);
      return { viewBox: [0, 0, 1, 1], layers: [{ key: "a", x: 0, y: 0, w: 1, h: 1, svg: "<svg/>", anim: { tracks: [] } }],
        hits: [], boxes: {}, fonts: [{ family: "F", file: "f.woff2" }] };
    },
    info: (source) => {
      if (source === "bad.mudart") throw new Error("mudart: not JSON");
      return { states: ["red"], animations: [{ id: "go" }] };
    },
  },
  callback: () => "cb1",
  catalogue: () => ({ canvas: ["menu", "hit"] }),
  wm: new Proxy({
    window: (spec, node) => { patched.push(node); return { id: "w", tree: "t1" }; },
    patch: (tree, ops) => patched.push(...ops),
  }, { get: (t, k) => (k in t ? t[k] : any()) }),
  anim: any(),
};
globalThis.wpmu = { ui: { _raw: raw, el: {} }, log: { error() {}, warn() {}, info() {} } };
const cairn = await import(new URL("../dist/cairn.wpmu.js", import.meta.url));
const turn = () => new Promise((r) => setTimeout(r, 0));

const a = cairn.mudart.load("art/x.mudart");
assert.equal(a.compiled, true);
assert.equal(a.widget, "canvas");
const win = cairn.wm.window({ id: "w" });
cairn.mudart.show(a, win);
await turn();
assert.equal(asked.length, 1);
let clicked = null;
a.part("dot", { fill: "red" });
a.repeat("row", [{ key: "1" }]);
a.hit("dot", { value: "d", name: "Dot" }, (e) => { clicked = e.value.ref; });
await turn();
assert.equal(asked.length, 2, "one frame for the changes of one turn");
assert.deepEqual(asked[1], ["art/x.mudart", { parts: { dot: { fill: "red" } }, rows: { row: [{ key: "1" }] }, hits: { dot: { value: "d", name: "Dot" } }, states: [], animations: [] }]);
assert.ok(patched.some((p) => p.op === "set_prop" && p.prop === "layers"), "the layers reach the canvas node");
a._emit({ type: "hit", target: a, value: { ref: "dot" }, stopPropagation() {} });
assert.equal(clicked, "dot");
assert.throws(() => cairn.mudart.load("bad.mudart"), (e) => e.code === "BAD_ART");

a.setState("red");
a.play("go");
await turn();
assert.deepEqual([asked[2][1].states, asked[2][1].animations], [["red"], [{ id: "go", play: 1 }]]);
a.play("go");
await turn();
assert.deepEqual(asked[3][1].animations, [{ id: "go", play: 2 }], "playing again is a new number");
a.stop("go");
a.clearState("red");
await turn();
assert.deepEqual([a.states(), asked[4][1].animations], [[], []]);
assert.ok(patched.filter((p) => p.op === "set_prop" && p.prop === "fonts").length === 0, "fonts are not sent again");
assert.deepEqual(a._node().props.fonts, [{ family: "F", file: "f.woff2" }], "fonts go with the first drawing");
console.log("mudart: ok");

// ---- a layout's <art> and a package-drawn widget draw the .mudart on the canvas ----
asked.length = 0;
const L = cairn.layout;
L.defineWidget({ id: "t.dots", fallback: "list", art: "art/dots.mudart", props: [{ name: "label", default: "D" }],
  parts: [{ ref: "caption", attrs: { text: { prop: "label" } } }],
  repeats: [{ ref: "dot", rows: { prop: "contacts" }, parts: [], on: [{ event: "click", emit: "select" }] }] });
L.defineWidget({ id: "t.gone", fallback: "label", art: "bad.mudart", props: [{ name: "value", default: "V" }] });
const sent = [];
const spec = L.parseXML(`<layout format="1" id="m"><art src="art/frame.svg"/>
  <screen id="s"><svg-part ref="edge" fill="#f00"/>
    <hit ref="pill" accessible-name="Pill"><on event="click" cmd="pill.press"/></hit><label id="on-art" anchor="slot_a" text="x"/>
    <t.dots id="dots" contacts="{@C:list}"><on event="select" cmd="pick" args='{"k":"{$event.key}"}'/></t.dots>
    <t.gone id="gone"/></screen></layout>`);
assert.equal(spec.art, "art/frame.svg");
const lay = L.load(spec, { data: () => ({ list: [{ name: "k1" }] }), send: (verb, args) => sent.push([verb, args]) });
lay.mount(win);
await turn();
assert.equal(lay.root.widget, "canvas", "an older .svg name means the .mudart beside it");
const rootAsk = asked.filter((x) => x[0] === "art/frame.mudart").at(-1)[1];
assert.deepEqual([rootAsk.parts, rootAsk.hits], [{ edge: { fill: "#f00" } }, { pill: { name: "Pill" } }]);
assert.equal(lay.element("on-art")._node().layout.anchor, "slot_a");
assert.equal(lay.element("dots").widget, "canvas");
const dotsAsk = asked.filter((x) => x[0] === "art/dots.mudart").at(-1)[1];
assert.deepEqual(dotsAsk.parts, { caption: { text: "D" } });
assert.equal(dotsAsk.rows.dot[0].key, "k1");
assert.equal(lay.element("gone").widget, "label", "a drawing that cannot be read leaves the fallback");
assert.equal(lay.element("gone")._node().props.text, "V", "the stand-in shows the definition's default value");
assert.equal(lay.element("gone")._node().props.value, undefined);
lay.root._emit({ type: "hit", target: lay.root, value: { ref: "pill" }, stopPropagation() {} });
lay.element("dots")._emit({ type: "hit", target: lay.element("dots"), value: { ref: "dot", repeat: "dot", key: "k1" }, stopPropagation() {} });
assert.deepEqual(sent, [["pill.press", {}], ["pick", { k: "k1" }]]);

// opts.read gives the host the text instead of the path
asked.length = 0;
L.load({ format: 1, kind: "layout", id: "r", art: "art/frame.mudart", screens: [{ id: "s", root: [] }] }, { read: () => '{"format":1}' });
assert.equal(asked[0][0], '{"format":1}');
console.log("mudart: layout art ok");

// ---- on an engine that refuses unknown props: no alt on a stack, and a bound show-if is run in script ----
{
  const view = { on: false };
  const l = L.load(L.parseXML('<layout format="1" id="v"><screen id="s"><label id="a" text="a" show-if="{@V:on}"/></screen></layout>'), { data: () => view });
  assert.deepEqual([l.element("a")._node().bind, l.element("a")._node().layout.hidden], [undefined, true]);
  view.on = true;
  l.refresh();
  assert.equal(l.element("a")._node().layout.hidden, false);
  raw.canvas = () => false;
  const flat = L.art({ src: "art/frame.mudart", alt: "x" });
  assert.deepEqual([flat.widget, flat._node().props], ["stack", {}]);
}
console.log("mudart: strict host ok");

// ---- animations that start on load or click, and effects on a compiled drawing ----
{
  raw.canvas = () => true;
  const seen = [];
  const plain = { frame: raw.mudart.frame, info: raw.mudart.info };
  raw.mudart.info = () => ({ ids: ["a"], tags: ["z"], states: [], animations: [{ id: "in", start: "load" }, { id: "press", start: "click" }] });
  raw.mudart.frame = (source, state) => {
    seen.push([source, JSON.parse(JSON.stringify(state))]);
    return { viewBox: [0, 0, 1, 1], layers: [], hits: [{ ref: "a", key: "a", play: ["press"] }], boxes: {} };
  };
  const ticks = [];
  globalThis.wpmu.timer = { every: (ms, fn) => { ticks.push(fn); return 1; }, cancel: () => ticks.splice(0), after: () => 2 };
  const d = cairn.mudart.load("art/s.mudart");
  await turn();
  cairn.mudart.show(d, cairn.wm.window({ id: "s" }));
  await turn();
  assert.deepEqual(seen.at(-1)[1].animations, [{ id: "in", play: 1 }], "a load animation starts when shown");
  d._emit({ type: "hit", target: d, value: { ref: "a", key: "a" }, stopPropagation() {} });
  await turn();
  assert.deepEqual(seen.at(-1)[1].animations.map((x) => x.id), ["in", "press"], "a click plays what the area lists");
  d.stop();
  await turn();
  assert.deepEqual(seen.at(-1)[1].animations, [{ id: "in", stop: true }], "stopping says a load animation does not run");
  // by path only: the opacity is set from the library's timer
  const stop = d.groupEffect("a", "blink", { period: 200 });
  await turn();
  assert.equal(seen.at(-1)[1].parts.a.opacity, 1);
  ticks[0]();
  assert.equal(seen.at(-1)[1].parts.a.opacity, 0.2);
  stop();
  await turn();
  assert.equal(seen.at(-1)[1].parts.a, undefined);
  assert.equal(ticks.length, 0, "the timer stops with the effect");
  // with the text: the host is given it in the drawing and runs it
  const e = cairn.mudart.load('{"format":1,"animations":[{"id":"own"}]}');
  e.groupEffect("a", "pulse", { period: 800 });
  await turn();
  assert.deepEqual(JSON.parse(seen.at(-1)[0]).animations.map((x) => x.id), ["cairn-fx:a:pulse", "own"]);
  assert.deepEqual(JSON.parse(seen.at(-1)[0]).animations[0].keys, [[0, 1], [400, 0.2], [800, 1]]);
  assert.equal(seen.at(-1)[1].animations[0].id, "cairn-fx:a:pulse");
  Object.assign(raw.mudart, plain);
}
console.log("mudart: start and effects ok");
