// Behaviour tests for the cairn library, against the built wpmu bundle and a recording host.
// Run: node tests/behaviour.mjs   (after: go run ./tools/build wpmu)
import assert from "node:assert/strict";

const recorder = (path) => new Proxy(() => undefined, {
  get: (_, k) => recorder(path + "." + String(k)),
  apply: () => ({ windows: [], console: null, heads: [], current: "main" }),
});
globalThis.wpmu = { ui: { _raw: recorder("raw") }, log: { error() {}, warn() {}, info() {} } };
const cairn = await import(new URL("../dist/cairn.wpmu.js", import.meta.url));
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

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
const h = cairn.anim.tween(lbl, { text: "b" }, { ms: 300, ease: "outBack" });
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

// --- the spec's core and optional widgets all exist
for (const n of ["Textport", "Label", "Bar", "Gauge", "Graph", "List", "Table", "Button", "Toggle", "Slider", "Log", "Joystick", "Lights", "Viewscreen", "Radar"]) {
  assert.equal(typeof cairn[n], "function", `${n} exists`);
}

// --- the new widgets behave
const g = cairn.Graph({ samples: 4, min: 0, max: 4 });
g.push(0); g.push(4); g.push(2);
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

// --- the ABI's timer and attention entries forward to the host (hosts/cairn.wpmu.js): a fresh
// copy of the ABI is loaded against a recording host, so these calls do not depend on the rest.
{
  const hostCalls = [];
  const rec = (path) => new Proxy(() => undefined, {
    get: (_, k) => rec(path + "." + String(k)),
    apply: (_, __, args) => { hostCalls.push([path, args]); return path === "timer.after" ? 7 : path === "timer.every" ? 8 : undefined; },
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

console.log("cairn wpmu behaviour: ok");
