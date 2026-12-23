// Behaviour tests for the cairn library, against the built wpmu bundle and a recording host.
// Run: node tests/behaviour.mjs   (after: go run ./tools/build wpmu)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// overrides[path] replaces what a host call returns; the default is a window-manager stand-in.
const overrides = {};
const recorder = (path) => new Proxy(() => undefined, {
  get: (_, k) => recorder(path + "." + String(k)),
  apply: (_, __, args) => (overrides[path] ? overrides[path](...args) : { windows: [], console: null, heads: [], current: "main" }),
});
// The host's event callback: the library hands it onUIEvent once, and tests dispatch through it.
let dispatch = null;
overrides["raw.callback"] = (fn) => { dispatch = fn; return "cb1"; };
overrides["raw.catalogue"] = () => ({ button: ["click", "menu"], list: ["select"], console: ["select"], label: ["show", "hide", "change"] });
globalThis.wpmu = { ui: { _raw: recorder("raw") }, log: { error() {}, warn() {}, info() {} } };
const cairn = await import(new URL("../dist/cairn.wpmu.js", import.meta.url));
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);
cairn.Button({ text: "registers the host callback" })._node(); // a node with events hands the host its callback
// A host event, as the host sends it, to a node mounted on tree `tree`.
const hostEvent = (tree, el, name, value) => dispatch({ tree, node: el.id, name, value });

// --- easing: the spec's formulas (GMCP+ 3.2.17)
close(cairn.ease("outCubic", 0.5), 0.875);
close(cairn.ease("inCubic", 0.5), 0.125);
close(cairn.ease("inOutSine", 0.5), 0.5);
close(cairn.ease("outBack", 1), 1);
close(cairn.ease("linear", 0.3), 0.3);
close(cairn.ease("smooth", 0.5), 0.5);
close(cairn.ease("steps(4)", 0.5), 0.5);
close(cairn.ease("cubic(0,0,1,1)", 0.5), 0.5, 1e-3);
for (const name of Object.keys(cairn.EASINGS)) {
  close(cairn.ease(name, 0), 0, 1e-9);
  close(cairn.ease(name, 1), 1, 1e-9);
}
assert.throws(() => cairn.ease("bogus", 0.5), (e) => e.code === "UNKNOWN_EASING");
assert.throws(() => cairn.ease("steps(0)", 0.5), (e) => e.code === "UNKNOWN_EASING");

// --- animation: degrades to the end state when the host has no animation
const lbl = cairn.Label({ text: "a" });
const h = cairn.anim.tween(lbl, { opacity: 0.5 }, { ms: 300, ease: "outBack" });
assert.equal(h.done, true, "a degraded tween is done at once");
let fired = false;
h.onDone(() => { fired = true; });
assert.equal(fired, true, "onDone after done calls at once");
assert.throws(() => cairn.anim.tween(lbl, {}, { ease: "nope" }), (e) => e.code === "UNKNOWN_EASING");
assert.throws(() => cairn.anim.tween(lbl, {}, { ms: 9000 }), (e) => e.code === "LIMIT_EXCEEDED");
assert.throws(() => cairn.anim.effect(lbl, "wobble"), (e) => e.code === "UNKNOWN_EFFECT");
assert.equal(cairn.anim.effect(lbl, "pulse").done, true);
assert.equal(cairn.anim.sequence(h, h).done, true);
assert.equal(cairn.anim.parallel().done, true);

// --- 3.2.10: every cairn.anim name in the spec exists (tween, effect, stop, pause, resume, sequence, parallel, ease)
for (const n of ["tween", "effect", "stop", "pause", "resume", "sequence", "parallel", "ease"]) {
  assert.equal(typeof cairn.anim[n], "function", `anim.${n} exists`);
}
const degraded = cairn.anim.tween(lbl, { opacity: 0 }, { ms: 100 });
cairn.anim.stop(degraded, { finish: true });
cairn.anim.pause(degraded);
cairn.anim.resume(degraded);
assert.equal(degraded.done, true, "stop, pause and resume on a degraded handle do nothing harmful");
const pending = cairn.anim.tween(lbl, { opacity: 0 }, { ms: 100 });
assert.equal(pending.done, true, "degraded tween is done");

// --- 3.2.17: only the version-1 animatable properties are accepted
for (const prop of ["x", "y", "w", "h", "opacity", "scale", "scaleX", "scaleY", "rotation", "fill", "stroke", "glow"]) {
  cairn.anim.tween(lbl, { [prop]: 1 }, { ms: 0 });
}
for (const prop of ["text", "width", "visible", "bogus"]) {
  assert.throws(() => cairn.anim.tween(lbl, { [prop]: 1 }), (e) => e.code === "UNSUPPORTED_PROPERTY", prop);
}
assert.throws(() => lbl.animate({ opacity: 0, text: "x" }), (e) => e.code === "UNSUPPORTED_PROPERTY", "refused even with a valid property present");

// --- 3.2.17: durations are 0 to 5000 ms, NaN is refused, and an effect's ms is bounded too
assert.throws(() => cairn.anim.tween(lbl, { opacity: 0 }, { ms: NaN }), (e) => e.code === "LIMIT_EXCEEDED", "NaN ms");
assert.throws(() => cairn.anim.tween(lbl, { opacity: 0 }, { ms: -1 }), (e) => e.code === "LIMIT_EXCEEDED");
assert.throws(() => cairn.anim.effect(lbl, "pulse", { ms: 6000 }), (e) => e.code === "LIMIT_EXCEEDED", "effect ms above 5000");
assert.throws(() => cairn.anim.effect(lbl, "pulse", { ms: NaN }), (e) => e.code === "LIMIT_EXCEEDED", "effect NaN ms");
assert.equal(cairn.anim.effect(lbl, "pulse", { ms: 5000 }).done, true, "effect at the limit is accepted");

// --- 3.2.17: a cubic() easing with a non-number is an unknown easing
assert.throws(() => cairn.ease("cubic(-,0,1,1)", 0.5), (e) => e.code === "UNKNOWN_EASING");

// --- 3.2.10: CairnUnsupported carries code, name (the cairn name) and feature
const unsup = new cairn.CairnUnsupported("anim.progress", "animation");
assert.equal(unsup.code, "UNSUPPORTED");
assert.equal(unsup.name, "anim.progress");
assert.equal(unsup.cairnName, "anim.progress");
assert.equal(unsup.feature, "animation");
assert.ok(unsup instanceof cairn.CairnError);

// --- the spec's core and optional widgets all exist
for (const n of ["Textport", "Label", "Bar", "Gauge", "Graph", "List", "Table", "Button", "Toggle", "Slider", "Log", "Joystick", "Lights", "Viewscreen", "Radar"]) {
  assert.equal(typeof cairn[n], "function", `${n} exists`);
}

// --- the new widgets behave
const g = cairn.Graph({ samples: 4, min: 0, max: 4 });
g.push(0); g.push(4); g.push(2);
assert.equal(g.widget, "graph", "a graph is the host's graph widget");
assert.deepEqual(g._props.value, [0, 4, 2], "a graph's value is its samples, newest last");
g.push(1); g.push(3);
assert.deepEqual(g._props.value, [4, 2, 1, 3], "a graph keeps the last `samples` samples");
const gb = cairn.Graph({ value: "gmcp:Char.Vitals.hp", samples: 10 });
assert.equal(gb._bind.value, "gmcp:Char.Vitals.hp", "a graph's value can be bound");
const sl = cairn.Slider({ min: 0, max: 10, step: 2, value: 4 });
const seen = [];
sl.onChange((v) => seen.push(v));
sl.set(100);
assert.equal(sl.value, 10, "slider clamps to max");
sl.set(10);
assert.deepEqual(seen, [10], "change fires once per change");
const j = cairn.Joystick();
j.set(150, -30);
assert.deepEqual([j.x, j.y], [100, -30], "joystick clamps readings");
const lt = cairn.Lights({ names: ["shields"] });
lt.set("shields", true);
assert.equal(lt.get("shields"), true);
assert.equal(lt.get("warp"), false);
assert.equal(cairn.features && Object.keys(cairn.features).length, 0, "no feature set is claimed yet");

// --- 3.2.4 events: a button's event is `click`; `press` still hears it
const mountOn = (tree, el) => { el._mount(tree); return el; };
const btn = mountOn("T1", cairn.Button({ text: "go" }));
const seenClick = [], seenPress = [];
btn.on("click", (e) => seenClick.push(e.type));
btn.on("press", (e) => seenPress.push(e.type));
hostEvent("T1", btn, "click", undefined);
assert.deepEqual(seenClick, ["click"], "a host click reaches a click listener");
assert.deepEqual(seenPress, ["click"], "a press listener hears the click too");

// --- 3.2.4 slider: its buttons work (they listen for click) and it emits change
const sl2 = mountOn("T2", cairn.Slider({ min: 0, max: 10, step: 2, value: 4 }));
const changes = [];
sl2.on("change", (e) => changes.push(e.value));
hostEvent("T2", sl2.children[2], "click", undefined); // plus
assert.equal(sl2.value, 6, "the plus button raises the slider");
hostEvent("T2", sl2.children[0], "click", undefined); // minus
assert.equal(sl2.value, 4, "the minus button lowers it");
assert.deepEqual(changes, [6, 4], "a slider emits change with the new value");

// --- 3.2.4 toggle: a click emits change with a boolean
const tg = mountOn("T3", cairn.Toggle({ text: "shields", value: false }));
const tchanges = [];
tg.on("change", (e) => tchanges.push(e.value));
hostEvent("T3", tg, "click", "down");
hostEvent("T3", tg, "click", "up");
assert.deepEqual(tchanges, [true, false], "a toggle emits change with its new state as a boolean");

// --- 3.2.4 log: rows are the lines
const lg = cairn.Log({ rows: ["a", "b"], max: 5 });
assert.deepEqual(lg.lines, ["a", "b"], "a log's rows show as its lines");
assert.equal(lg._props.rows, undefined, "a log sends lines, not rows, to the host");

// --- 3.2.4 bar and gauge: label is the shown text
assert.equal(cairn.Bar({ value: 3, label: "HP" }).text, "HP", "a bar's label is shown on it");
assert.equal(cairn.Gauge({ value: 3, label: "HP", text: "shown" }).text, "shown", "an explicit text wins");

// --- 3.2.4 optional radar: the host draws the radar widget natively
const rd = cairn.Radar({ contacts: [{ id: "x", name: "Probe", bearing: 90, range: 4 }] });
assert.equal(rd.widget, "radar");
assert.equal(rd._props.contacts.length, 1, "its contacts are its contacts");

// --- 3.2.17 with a host that animates: a sequence starts each handle when the one before finishes,
// stop and pause and resume reach the host, and a pause before the start is kept.
const hostCalls = [];
const doneFns = {};
let nextAnim = 0;
let nilIds = false; // when true, the host's tween returns no id
const liveAnim = {
  tween: (target, to) => { if (nilIds) return undefined; const id = "anim" + ++nextAnim; hostCalls.push(["tween", target, id]); return id; },
  effect: (target, name) => { const id = "anim" + ++nextAnim; hostCalls.push(["effect", target, name, id]); return id; },
  stop: (id, opts) => hostCalls.push(["stop", id, !!opts.finish]),
  pause: (id) => hostCalls.push(["pause", id]),
  resume: (id) => hostCalls.push(["resume", id]),
  done: (id, fn) => { doneFns[id] = fn; },
};
globalThis.wpmu = { ui: { _raw: { anim: liveAnim, wm: recorder("live.wm"), callback: recorder("live.callback"), catalogue: recorder("live.catalogue") } }, log: { error() {}, warn() {}, info() {} } };
const live = await import(new URL("../dist/cairn.wpmu.js?live", import.meta.url));
const tweenedTargets = () => hostCalls.filter((c) => c[0] === "tween").map((c) => c[1]);
const la = live.Label({ text: "a" });
const lb = live.Label({ text: "b" });
const lc = live.Label({ text: "c" });
const h1 = live.anim.tween(la, { opacity: 0 }, { ms: 100 });
const h2 = live.anim.tween(lb, { opacity: 0 }, { ms: 100 });
const seq = live.anim.sequence(h1, h2);
await new Promise((r) => setTimeout(r, 0));
assert.deepEqual(tweenedTargets(), [la.id], "a sequence holds the second handle until the first finishes");
doneFns[h1._hostId]();
assert.deepEqual(tweenedTargets(), [la.id, lb.id], "the second handle starts when the first finishes");
assert.equal(seq.done, false, "the sequence waits for the second handle");
doneFns[h2._hostId]();
assert.equal(seq.done, true, "the sequence finishes with its last handle");
assert.equal(h2.done, true);

// stop reaches the host and finishes the handle; onDone sees it
const h3 = live.anim.tween(lc, { opacity: 0 }, { ms: 100 });
let stopped = false;
h3.onDone(() => { stopped = true; });
await new Promise((r) => setTimeout(r, 0));
live.anim.stop(h3, { finish: true });
assert.ok(hostCalls.some((c) => c[0] === "stop" && c[1] === h3._hostId && c[2] === true), "stop reaches the host with finish");
assert.equal(h3.done, true);
assert.equal(stopped, true, "a stopped handle calls onDone");

// pause and resume reach the host; a pause made before the start is applied at the start
live.anim.pause(h3);
const h4 = live.anim.tween(lc, { opacity: 1 }, { ms: 100 });
live.anim.pause(h4);
await new Promise((r) => setTimeout(r, 0));
assert.ok(hostCalls.some((c) => c[0] === "pause" && c[1] === h4._hostId), "a pause before the start is applied at the start");
live.anim.resume(h4);
assert.ok(hostCalls.some((c) => c[0] === "resume" && c[1] === h4._hostId), "resume reaches the host");

// a stopped handle releases the sequence after it, so the next one starts
const h5 = live.anim.tween(la, { opacity: 0 }, { ms: 100 });
const h6 = live.anim.tween(lb, { opacity: 0 }, { ms: 100 });
const seq2 = live.anim.sequence(h5, h6);
await new Promise((r) => setTimeout(r, 0));
live.anim.stop(h5);
await new Promise((r) => setTimeout(r, 0));
assert.ok(tweenedTargets().filter((t) => t === lb.id).length === 2, "stopping the first handle starts the second");
live.anim.stop(h6);
assert.equal(seq2.done, true, "the sequence finishes when its last handle stops");

// a host that returns no animation id: the handle finishes at once, and onDone fires
{
  nilIds = true;
  const hn = live.anim.tween(la, { opacity: 0 }, { ms: 100 });
  let firedNil = false;
  hn.onDone(() => { firedNil = true; });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(hn.done, true, "a nil animation id finishes the handle");
  assert.equal(firedNil, true, "a nil animation id calls onDone");
  assert.equal(doneFns["undefined"], undefined, "abi.anim.done is not called with a nil id");
  nilIds = false;
}

// --- the ABI's timer and attention entries forward to the host (hosts/cairn.wpmu.js): a fresh
// copy of the ABI is loaded against a recording host, so these calls do not depend on the rest.
{
  const hostCalls = [];
  // args is copied: some engines hand a proxy trap their live argument stack
  const rec = (path) => new Proxy(() => undefined, {
    get: (_, k) => rec(path + "." + String(k)),
    apply: (_, __, args) => { hostCalls.push([path, [...args]]); return path === "timer.after" ? 7 : path === "timer.every" ? 8 : undefined; },
  });
  const saved = globalThis.wpmu;
  globalThis.wpmu = { ui: { _raw: rec("raw") }, timer: rec("timer"), log: { error() {}, warn() {}, info() {} } };
  const { abi: hostAbi } = await import(new URL("../hosts/cairn.wpmu.js?timer-entries", import.meta.url));
  globalThis.wpmu = saved;
  for (const n of ["after", "every", "cancel"]) assert.equal(typeof hostAbi.timer[n], "function", `abi.timer.${n} exists`);
  const tick = () => {};
  assert.equal(hostAbi.timer.after(250, tick), 7, "after returns the host's handle");
  assert.equal(hostAbi.timer.every(1000, tick), 8, "every returns the host's handle");
  hostAbi.timer.cancel(7);
  assert.deepEqual(hostCalls, [["timer.after", [250, tick]], ["timer.every", [1000, tick]], ["timer.cancel", [7]]], "timer calls forward their arguments");
  hostAbi.wm.attention("w1", "warn");
  assert.deepEqual(hostCalls.at(-1), ["raw.wm.attention", ["w1", "warn"]], "attention forwards its arguments");
}

// --- a host recorder for the sections below: each call is logged, and each part can be replaced.
// loadCairn imports a fresh copy of the bundle against that host (a new module URL per load).
function makeHost({ info = () => ({ windows: [], heads: [], console: null, current: "main" }), anim, states = false } = {}) {
  const calls = [];
  const cb = {};
  const fn = (path, ret) => (...args) => { calls.push([path, args]); return ret ? ret(...args) : undefined; };
  const raw = {
    wm: {
      op: fn("wm.op"), patch: fn("wm.patch"), on: fn("wm.on"), info: fn("wm.info", info), window: fn("wm.window"),
      frame: fn("wm.frame"), data: { get: fn("wm.data.get"), set: fn("wm.data.set") },
    },
    callback: fn("callback", (f) => { cb.fn = f; return "cb"; }),
    catalogue: fn("catalogue", () => ({ label: ["show", "hide", "change"], button: ["click"] })),
  };
  if (anim) raw.anim = anim;
  // ui.el: the element entries. setState is present only on a host that draws element states.
  const el = { bind: fn("el.bind"), set: fn("el.set"), ...(states ? { setState: fn("el.setState") } : {}) };
  const gmcp = { supportReport: fn("gmcp.supportReport") };
  return { calls, cb, host: { ui: { _raw: raw, el }, gmcp, log: { error() {}, warn() {}, info() {} } } };
}
let loads = 0;
async function loadCairn(host) {
  const saved = globalThis.wpmu;
  globalThis.wpmu = host;
  const lib = await import(new URL(`../dist/cairn.wpmu.js?load${++loads}`, import.meta.url));
  globalThis.wpmu = saved;
  return lib;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

// --- cairn.gmcp.send: forwarded to host.gmcp.send as (name, data); UNSUPPORTED on a host without it
{
  const H = makeHost();
  H.host.gmcp.send = (...a) => H.calls.push(["gmcp.send", a]);
  const c = await loadCairn(H.host);
  c.gmcp.send("Comm.Channel.List");
  c.gmcp.send("Comm.Channel.Redirect", { channel: "x" });
  assert.deepEqual(H.calls.filter((x) => x[0] === "gmcp.send").map((x) => x[1]), [["Comm.Channel.List", undefined], ["Comm.Channel.Redirect", { channel: "x" }]], "send forwards name and data");
  const bare = await loadCairn(makeHost().host);
  assert.throws(() => bare.gmcp.send("Comm.Channel.List"), (e) => e.code === "UNSUPPORTED", "a host without gmcp.send is UNSUPPORTED");
}

// --- L2: the version, the ABI version, the manifest, and the load-time ABI check
assert.equal(globalThis.wpmu.ui.version, "0.9.10", "cairn.version is semver");
assert.equal(globalThis.wpmu.ui.abi, 18, "cairn.abi is the ABI version the library needs");
const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
assert.deepEqual(manifest, { id: "cairn", version: "0.9.10", abi: 18, requires: { engine: ">=0.1.0-beta9" } }, "the library record states the engine it needs");
{
  // A bundle whose ABI declares another version is refused at load, with reason abi_mismatch.
  const src = readFileSync(new URL("../dist/cairn.wpmu.js", import.meta.url), "utf8");
  assert.equal(src.split("\n  version: 18,").length - 1, 1, "the bundle carries one ABI version line");
  const other = src.replace("\n  version: 18,", "\n  version: 2,");
  const saved = globalThis.wpmu;
  globalThis.wpmu = makeHost().host;
  await assert.rejects(import("data:text/javascript," + encodeURIComponent(other)), (e) => e.name === "CairnError" && e.code === "ABI_MISMATCH" && e.reason === "abi_mismatch");
  globalThis.wpmu = saved;
}

// --- cairn.batch: the changes made inside go out as one patch per tree when the outermost batch ends (the twin of cairn-lua's cairn.batch)
{
  const H = makeHost();
  const c = await loadCairn(H.host);
  const a = c.Label({ text: "a" });
  const b = c.Label({ text: "b" });
  for (const e of [a, b]) { e._node(); e._mount("TBATCH"); }
  const sent = () => H.calls.filter((x) => x[0] === "wm.patch");
  const before = sent().length;
  c.batch(() => {
    a.text = "a2";
    c.batch(() => { b.text = "b2"; });
    assert.equal(sent().length, before, "nothing is sent inside a batch, nested or not");
  });
  assert.equal(sent().length, before + 1, "the outermost batch sends one patch call for the tree, at once");
  assert.equal(sent().at(-1)[1][1].length >= 2, true, "both changes are in it");
  assert.throws(() => c.batch(() => { a.text = "a3"; throw new Error("boom"); }), /boom/);
  assert.equal(sent().length, before + 2, "a throw still sends what was queued");
  assert.equal(typeof c.wm.batch, "function", "wm.batch stays");
}

// --- cairn.log and cairn.timer: the host services both libraries share (cairn-lua has them since 0.9)
{
  const lines = [];
  const timers = [];
  const H = makeHost();
  H.host.log = { error: (t) => lines.push(["error", t]), warn: (t) => lines.push(["warn", t]), info: (t) => lines.push(["info", t]) };
  H.host.timer = { after: (ms, fn) => { timers.push(["after", ms, fn]); return 7; }, every: (ms, fn) => { timers.push(["every", ms, fn]); return 8; }, cancel: (h) => timers.push(["cancel", h]) };
  const c = await loadCairn(H.host);
  c.log("warn", "careful");
  c.log("warning", "also a warning");
  c.log("error", "bad");
  c.log("anything", "info by default");
  assert.deepEqual(lines, [["warn", "careful"], ["warn", "also a warning"], ["error", "bad"], ["info", "info by default"]], "cairn.log reaches the host's log at the level");
  assert.equal(c.timer.after(250, () => {}), 7, "after returns the host's handle");
  assert.equal(c.timer.every(1000, () => {}), 8);
  c.timer.cancel(7);
  assert.deepEqual(timers.map((x) => x.slice(0, 2)), [["after", 250], ["every", 1000], ["cancel", 7]], "timer calls reach the host");
}

// --- L3: element states on a host without state support: hover is emulated from hover and leave
{
  const H = makeHost();
  const c = await loadCairn(H.host);
  const hv = c.Button({ text: "hv" });
  assert.throws(() => hv.state("sparkle", {}), (e) => e.code === "UNKNOWN_STATE", "an unknown state is refused");
  hv.state("hover", { fill: "red" });
  hv.state("focus", { fill: "green" });
  hv._node(); // rendering the node registers the host callback, as opening a window does
  hv._mount("TH");
  const patchesOf = () => H.calls.filter((c2) => c2[0] === "wm.patch").flatMap((c2) => c2[1][1]);
  const fillSets = () => patchesOf().filter((p) => p.op === "set_prop" && p.node === hv.id && p.prop === "fill").map((p) => p.value);
  assert.equal(H.calls.some((c2) => c2[0] === "wm.op"), false, "no host state call without host support");
  H.cb.fn({ tree: "TH", node: hv.id, name: "hover", value: undefined });
  await tick();
  assert.deepEqual(fillSets(), ["red"], "hover applies the hover overrides with the element's setter");
  H.cb.fn({ tree: "TH", node: hv.id, name: "focus", value: undefined });
  await tick();
  assert.deepEqual(fillSets(), ["red"], "focus has no effect without host support");
  H.cb.fn({ tree: "TH", node: hv.id, name: "leave", value: undefined });
  await tick();
  assert.deepEqual(fillSets(), ["red", null], "leave restores the value the state replaced (unset, sent as null)");
  // a container that hears its child's hover does not apply the child's state
  const parent = c.Stack({});
  const child = c.Button({ text: "kid" });
  parent.state("hover", { fill: "blue" });
  parent.add(child);
  parent._node();
  parent._mount("TP");
  H.cb.fn({ tree: "TP", node: child.id, name: "hover", value: undefined });
  await tick();
  assert.equal(H.calls.filter((c2) => c2[0] === "wm.patch").flatMap((c2) => c2[1][1]).some((p) => p.node === parent.id && p.prop === "fill"), false, "a child's hover does not apply its container's hover state");
}

// --- L3: a host that draws states gets the states map through el.set, by element name, and is not
// emulated; no hover subscription is needed
{
  const H = makeHost({ states: true });
  const c = await loadCairn(H.host);
  const b = c.Button({ text: "drawn" });
  b.state("hover", { fill: "red" });
  b._mount("TS");
  await tick();
  assert.deepEqual(H.calls.filter((c2) => c2[0] === "el.set").map((c2) => c2[1]), [[b.id, { states: { hover: { fill: "red" } } }]], "the states map goes to the host by element name");
  assert.equal(H.calls.some((c2) => c2[0] === "wm.op"), false, "no window operation is used for states");
  assert.equal(b._node().on.hover, undefined, "a host that draws states needs no emulated hover subscription");
}

// --- the degraded widgets and the animation fallback are reported to the client once each
{
  const H = makeHost();
  const c = await loadCairn(H.host);
  c.Joystick();
  c.Joystick();
  c.Lights({ names: ["x"] });
  c.anim.tween(c.Label({ text: "r" }), { opacity: 0 }, { ms: 10 });
  const reports = H.calls.filter((c2) => c2[0] === "gmcp.supportReport").map((c2) => c2[1]);
  assert.deepEqual(reports, [
    ["", [{ kind: "widget", name: "joystick", reason: "unsupported_widget" }]],
    ["", [{ kind: "widget", name: "lights", reason: "unsupported_widget" }]],
    ["", [{ kind: "feature", name: "animation", reason: "not_implemented" }]],
  ], "a degraded item is reported once, with pkg \"\" for the client");
}

// --- L4 and L5: change, show and hide reach listeners when the host lists them; reduced motion
{
  const H = makeHost();
  const c = await loadCairn(H.host);
  const ev = c.Label({ text: "shown" });
  ev._node(); // rendering subscribes the label to the host events it lists
  ev._mount("TE");
  const seen = [];
  for (const n of ["show", "hide", "change"]) ev.on(n, (e) => seen.push(e.type));
  H.cb.fn({ tree: "TE", node: ev.id, name: "show", value: undefined });
  H.cb.fn({ tree: "TE", node: ev.id, name: "hide", value: undefined });
  H.cb.fn({ tree: "TE", node: ev.id, name: "change", value: 3 });
  assert.deepEqual(seen, ["show", "hide", "change"], "the host's show, hide and change reach the element");
  assert.ok(c.Label({ text: "x" })._node().on.show, "a label is subscribed to show when the host lists it");
  assert.ok(c.Button({ text: "n" })._node().on.show, "every element is subscribed to show, change and hide, without gating on the listing");
  assert.equal(c.reducedMotion(), false, "reduced motion defaults to false");
}
{
  // With reduced motion on, a tween or an effect completes at once on the degrade path, and the host
  // is not asked to animate. With it off, the host animates.
  const state = { reducedMotion: true };
  const animCalls = [];
  const A = makeHost({
    info: () => ({ windows: [], heads: [], console: null, current: "main", reducedMotion: state.reducedMotion }),
    anim: {
      tween: (...a) => { animCalls.push(["tween", a]); return "t1"; },
      effect: (...a) => { animCalls.push(["effect", a]); return "e1"; },
      stop() {}, pause() {}, resume() {}, done() {},
    },
  });
  const c = await loadCairn(A.host);
  const el = c.Label({ text: "rm" });
  assert.equal(c.reducedMotion(), true, "cairn.reducedMotion() reads reducedMotion from the host's info");
  const th = c.anim.tween(el, { opacity: 0.25 }, { ms: 300 });
  assert.equal(th.done, true, "reduced motion completes a tween at once");
  assert.equal(el._get("opacity"), 0.25, "the tween's end state is set");
  assert.equal(c.anim.effect(el, "pulse").done, true, "reduced motion ends an effect at once");
  assert.deepEqual(animCalls, [], "the host is not asked to animate under reduced motion");
  state.reducedMotion = false;
  assert.equal(c.reducedMotion(), false);
  const tw = c.anim.tween(el, { opacity: 0.5 }, { ms: 300 });
  assert.equal(tw.done, false, "without reduced motion the host animates");
  await tick(); // the host call starts at the end of the turn
  assert.deepEqual(animCalls.map((x) => x[0]), ["tween"], "the host's tween is called");
}

// --- L7: a toggle's value binds to the host button's state (up or down, from a boolean); a slider's
// value binds through its label, formatted.
{
  const H = makeHost();
  const c = await loadCairn(H.host);
  const tg = c.Toggle({ text: "shields" });
  tg.value = true;
  assert.equal(tg._props.state, "down", "a toggle's value sets the host state");
  assert.equal(tg.value, true);
  tg.bind("value", "gmcp:Char.Shields");
  assert.equal(tg._bind.state, '=v ? "down" : "up"', "a bound value maps the boolean to up or down, natively");
  assert.deepEqual(tg._props.scope, { v: "gmcp:Char.Shields" }, "the boolean source is the expression's variable");
  tg.unbind("value");
  assert.equal(tg._bind.state, undefined, "unbinding the value unbinds the state");
  const sl = c.Slider({ min: 0, max: 10, step: 0.5, value: 2 });
  sl.bind("value", "gmcp:Char.Vitals.hp");
  assert.equal(sl.children[1]._bind.text, "=fmt(v, 1)", "a slider's label shows the value formatted to the step's decimals");
  const sl1 = c.Slider({ min: 0, max: 10, step: 1 });
  sl1.bind("value", "gmcp:Char.Vitals.hp");
  assert.equal(sl1.children[1]._bind.text, "=fmt(v, 0)", "a whole-number step formats with no decimals");
}

// --- a toggle emits one change per click: the host's own change for the toggle is not forwarded
{
  const H = makeHost();
  const c = await loadCairn(H.host);
  const tg = c.Toggle({ text: "t" });
  tg._node(); // rendering registers the host callback and subscribes the toggle to change
  tg._mount("TT");
  const seen = [];
  tg.on("change", (e) => seen.push(e.value));
  H.cb.fn({ tree: "TT", node: tg.id, name: "click", value: "down" });
  H.cb.fn({ tree: "TT", node: tg.id, name: "change", value: "down" });
  H.cb.fn({ tree: "TT", node: tg.id, name: "click", value: "up" });
  H.cb.fn({ tree: "TT", node: tg.id, name: "change", value: "up" });
  assert.deepEqual(seen, [true, false], "a package hears exactly one change per click");
}

// --- L8: a gauge's orientation is `orientation`, never `orient`; Bar and Gauge keep min and max as props
{
  const g = cairn.Gauge({ max: 100, min: 2, value: 5 });
  assert.equal(g._props.max, 100, "a gauge's max is a prop");
  assert.equal(g._props.min, 2, "a gauge's min is a prop");
  assert.equal(g._layout.max_w, undefined, "a number max is not a layout bound");
  assert.equal(cairn.Gauge({ vertical: true })._props.orientation, "vertical", "vertical sends orientation");
  assert.equal(cairn.Gauge({ vertical: true })._props.orient, undefined, "orient is never sent");
  assert.equal(cairn.Gauge({ orientation: "horizontal" })._props.orientation, "horizontal");
  assert.equal(cairn.Bar({ value: 3 })._props.orientation, "horizontal", "a bar is horizontal");
  assert.equal(cairn.Bar({ value: 3 })._props.max, 100, "a bar's max is a prop");
  assert.throws(() => cairn.Gauge({ orientation: "diagonal" }), (e) => e.code === "UNKNOWN_ORIENTATION", "an unknown orientation is refused");
  assert.equal(cairn.Label({ size: { w: 10 } })._layout.w, "10c", "a table min or max is still a layout bound");
  assert.equal(cairn.Label({ max: { w: 5 } })._layout.max_w, "5c");
}

// --- L6: a textport cannot be hidden
assert.throws(() => cairn.Textport({ visible: false }), (e) => e.code === "TEXTPORT_ALWAYS_VISIBLE", "a textport with visible false is refused");
{
  const tp = cairn.Textport();
  assert.throws(() => { tp.visible = false; }, (e) => e.code === "TEXTPORT_ALWAYS_VISIBLE", "setting a textport hidden is refused");
  tp.visible = true;
  assert.equal(tp.visible, true, "a textport is visible");
  assert.equal(cairn.Textport({ visible: true }).visible, true);
}

// --- Workspace.elements holds the elements of the panes; Screen.dispose clears the frame
{
  const lbl2 = cairn.Label({ text: "pane" });
  const ws = cairn.workspace({ title: "t", panes: { id: "p1", element: lbl2 } });
  assert.deepEqual(ws.elements, [lbl2], "a workspace's elements are its panes' elements");
  const scr = new cairn.Screen("main");
  scr.dispose();
  assert.equal(scr.frame, null, "dispose clears the frame");
}

// --- Problem 1: each window's root node has its own id, so two windows' roots differ
{
  const rootIds = [];
  overrides["raw.wm.window"] = (spec, node) => { rootIds.push(node.id); return { id: "win" + rootIds.length, tree: "tree" + rootIds.length }; };
  cairn.wm.window({ id: "alpha" }, cairn.Label({ text: "a" }));
  cairn.wm.window({ id: "beta" }, cairn.Label({ text: "b" }));
  cairn.wm.window({}, cairn.Label({ text: "c" }));
  cairn.wm.window({}, cairn.Label({ text: "d" }));
  assert.notEqual(rootIds[0], rootIds[1], "two windows with ids get different root ids");
  assert.notEqual(rootIds[2], rootIds[3], "two windows without ids get different root ids");
  assert.equal(new Set(rootIds).size, 4, "every window's root id is unique");
  assert.ok(rootIds[0].includes("alpha") && rootIds[1].includes("beta"), "a root id is derived from the window's id");
  delete overrides["raw.wm.window"];
}

// --- Problem 2: prompt and confirm settle when the host returns nothing, and work when it calls back
{
  overrides["raw.workspace.open"] = () => "ws-tree";
  const wsp = cairn.workspace({ title: "t", panes: { id: "p9", element: cairn.Label({ text: "p" }) } });
  overrides["raw.workspace.call"] = () => undefined;
  assert.equal(await wsp.prompt("name?", "x"), null, "a prompt the host returns nothing for settles with null");
  assert.equal(await wsp.confirm("sure?"), false, "a confirm the host returns nothing for settles with false");
  overrides["raw.workspace.call"] = (tree, op, ...args) => { args[args.length - 1](args.length === 3 ? "typed" : true, true); return "shown"; };
  assert.equal(await wsp.prompt("name?", "x"), "typed", "a host that calls the prompt callback settles with the value");
  assert.equal(await wsp.confirm("sure?"), true, "a host that calls the confirm callback settles with its answer");
  delete overrides["raw.workspace.call"];
  delete overrides["raw.workspace.open"];
}

console.log("cairn wpmu behaviour: ok");
