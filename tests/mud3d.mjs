// cairn.mud3d is a thin binding to the host's 3D renderer: this runs the script of tests/vectors/mud3d/host.json
// against a test double of that renderer, as cairn-lua's tests/mud3d.lua does, and checks sharing and cleanup.
// Run: node tests/mud3d.mjs   (after: go run ./tools/build wpmu)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const script = JSON.parse(readFileSync(new URL("vectors/mud3d/host.json", import.meta.url), "utf8"));

// ---- the stand-in engine --------------------------------------------------------------------
const nodes = new Map();
const loaded = new Map();
const logs = [];
let calls = [];
let patched = new Map();
let onWm = null;
let configured = null;
let loads = 0;
const keep = (node) => {
  nodes.set(node.id, node);
  for (const c of node.children ?? []) keep(c);
};
const forget = (id) => {
  for (const c of nodes.get(id)?.children ?? []) forget(c.id);
  nodes.delete(id);
};
const renderer = {
  load: (source) => {
    calls.push("load " + source);
    if (source === "bad") throw new Error("mud3d: not JSON");
    const id = "m" + ++loads;
    loaded.set(id, source);
    return { id, hash: "h:" + source, name: "x", title: "Title of " + source, zones: ["hull", "pod"], palettes: ["karath"],
      faces: 12, vertices: 16, view: { heading: 35, elevation: 28 } };
  },
  unload: (id) => {
    calls.push("unload " + id);
    loaded.delete(id);
  },
  configure: (o) => { configured = o; },
};
const raw = {
  canvas: () => true,
  mud3d: renderer,
  catalogue: () => ({}),
  callback: () => "cb",
  wm: {
    info: () => ({ windows: [], heads: [], current: "main" }),
    window: (spec, node) => { keep(structuredClone(node)); return { id: spec.id, tree: spec.id }; },
    op: () => {},
    on: (fn) => { onWm = fn; },
    patch: (tree, ops) => {
      for (const p of structuredClone(ops)) {
        const node = nodes.get(p.node);
        if (p.op === "set_prop" && node) {
          if (p.value === null || p.value === undefined) delete node.props[p.prop];
          else node.props[p.prop] = p.value;
          const k = `${p.node}.${p.prop}`;
          patched.set(k, (patched.get(k) ?? 0) + 1);
        } else if (p.op === "set_layout" && node) node.layout = p.layout;
        else if (p.op === "insert") {
          (node.children ??= []).push(p.sub);
          keep(p.sub);
        } else if (p.op === "remove") forget(p.node);
      }
    },
  },
};
globalThis.wpmu = { ui: { _raw: raw, el: {} }, log: { error: (t) => logs.push(t), warn() {}, info() {} } };
const cairn = await import(new URL("../dist/cairn.wpmu.js", import.meta.url));
const { mud3d } = cairn;
const turn = () => new Promise((r) => setTimeout(r, 0));
const closeWindow = (id) => onWm({ kind: "window", detail: "close", window: id });

// An empty list and an empty object are the same thing to Lua, so they compare as one here.
const plain = (v) => {
  if (Array.isArray(v)) return v.length ? v.map(plain) : {};
  if (v === null || typeof v !== "object") return v;
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== null).map(([k, x]) => [k, plain(x)]));
};
function snapshot() {
  const ships = {};
  for (const [id, node] of nodes) {
    if (node.widget !== "mud3d") continue;
    const p = node.props;
    ships[id] = { model: loaded.get(p.model), heading: p.heading, elevation: p.elevation, pixels: p.pixels, palette: p.palette,
      damage: p.damage, lod: p.lod, step: p.step, anchor: node.layout?.anchor };
  }
  const stage = nodes.get("s");
  return plain({ calls, patched: [...patched.keys()].filter((k) => !k.endsWith(".model")).sort(), ships,
    viewBox: stage?.props.viewBox, boxes: stage?.props.boxes, layers: stage?.props.layers });
}

// ---- the shared script ------------------------------------------------------------------------
const win = cairn.wm.window({ id: "w" });
let stage = null;
const ships = new Map();
for (const [i, step] of script.steps.entries()) {
  calls = [];
  patched = new Map();
  const ship = ships.get(step.ship);
  if (step.do === "stage") {
    stage = mud3d.stage({ id: "s", width: step.width, height: step.height, pixels: step.pixels });
    win.add(stage);
  } else if (step.do === "add") ships.set(step.ship, stage.add({ id: step.ship, ...step.spec }));
  else if (step.do === "move") ship.move(step.x, step.y);
  else if (step.do === "update") ship.update(step.changes);
  else if (step.do === "resize") ship.resize(step.size);
  else if (step.do === "destroy") ship.destroy();
  else if (step.do === "pan") stage.pan(step.dx, step.dy);
  else if (step.do === "depth") ship.depth(step.z);
  else if (step.do === "ring") ship.ring(step.on);
  else if (step.do === "backdrop") stage.backdrop(step.spec);
  else if (step.do === "look") stage.look(step.x, step.y, step.width);
  else if (step.do === "close") closeWindow("w");
  await turn();
  assert.deepEqual(snapshot(), plain(script.expect[i]), `host step ${i + 1} ${step.do}`);
}
assert.deepEqual(mud3d.stats(), { models: 0, views: 0 }, "closing the window lets go of everything");
assert.equal(loaded.size, 0, "the host holds nothing");

// ---- handles, refusals, many ships, release ---------------------------------------------------
const m = mud3d.model("models/x.mud3d");
const m2 = mud3d.model("models/x.mud3d");
assert.equal(m.hash, "h:models/x.mud3d");
assert.equal(m.info().title, "Title of models/x.mud3d");
calls = [];
m.release();
assert.equal(calls.length, 0, "still held by the other handle");
m2.release();
m2.release();
assert.equal(calls.length, 1, "the last release unloads, once");
assert.throws(() => mud3d.model("bad"), (e) => e.code === "BAD_MODEL");
cairn.wm.window({ id: "w2" }, mud3d.view({ model: "bad" }));
await turn();
assert.match(logs.at(-1), /mud3d: not JSON/, "a refused model in a view is logged");
mud3d.limit(5);
assert.deepEqual(configured, { limit: 5 });
mud3d.view({ model: "models/y.mud3d" });
assert.equal(mud3d.stats().models, 0, "a view never shown holds nothing");

calls = [];
const many = mud3d.stage({ id: "big" });
const fleet = [];
for (let i = 0; i < 50; i++) fleet.push(many.add({ id: "n" + i, model: "models/x.mud3d", x: i * 19, y: i * 14, size: 80 }));
cairn.wm.window({ id: "w3" }, many);
await turn();
assert.equal(calls.length, 1, "fifty ships, one load");
patched = new Map();
many.pan(10, 10);
await turn();
assert.deepEqual([...patched], [["big.viewBox", 1]], "a pan sends one thing");
patched = new Map();
for (const [i, v] of fleet.entries()) v.move(i, i);
await turn();
assert.deepEqual([...patched], [["big.boxes", 1]], "fifty moves send the places once");
mud3d.release();
await turn();
assert.deepEqual(mud3d.stats(), { models: 0, views: 0 });
assert.equal(loaded.size, 0, "release unloads everything");

let done = null;
const group = mud3d.preload(["models/x.mud3d", "bad"], { done: (handles, errors) => { done = errors.length; } });
assert.equal(done, 1, "a refused model is reported");
let title;
group.handles[0].ready((i) => { title = i.title; });
assert.equal(title, "Title of models/x.mud3d");
group.release();
group.release();
assert.equal(loaded.size, 0, "a preload lets go");
const canvas = cairn.Canvas({ id: "c", viewBox: [0, 0, 10, 10] });
cairn.wm.window({ id: "w4" }, canvas);
canvas.set({ layers: [{ key: "x", x: 0, y: 0, w: 1, h: 1, svg: "<svg/>" }] });
await turn();
assert.equal(nodes.get("c").widget, "canvas");
assert.equal(nodes.get("c").props.layers[0].key, "x");

// ---- an engine without the renderer -----------------------------------------------------------
delete raw.mud3d;
const bare = await import(new URL("../dist/cairn.wpmu.js?bare", import.meta.url));
assert.equal(bare.mud3d.available(), false);
for (const call of [() => bare.mud3d.view({ model: "x" }), () => bare.mud3d.stage(), () => bare.mud3d.model("x")]) {
  assert.throws(call, (e) => e.code === "UNSUPPORTED");
}
console.log("cairn mud3d: all checks passed");
