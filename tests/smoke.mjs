// Smoke test: load the built bundle against a recording stand-in for the WaypointMU host and
// check that install() publishes the API and that library calls reach the host ABI.
// Run: node tests/smoke.mjs   (after: go run ./tools/build wpmu)
import assert from "node:assert/strict";

const calls = [];
const recorder = (path) => new Proxy(() => undefined, {
  get: (_, k) => recorder(path + "." + String(k)),
  apply: (_, __, args) => { calls.push([path, args]); return { windows: [], console: null, heads: [] }; },
});
globalThis.wpmu = { ui: { _raw: recorder("raw") }, log: { error: () => {}, warn: () => {}, info: () => {} } };

const lib = await import(new URL("../dist/cairn.wpmu.js", import.meta.url));
assert.equal(typeof lib.Label, "function");
assert.equal(typeof lib.wm, "object");

// install() publishes the public API on the host global
assert.equal(typeof globalThis.wpmu.ui.Label, "function");
assert.equal(typeof globalThis.wpmu.ui.wm, "object");

// a library call reaches the host through the ABI with its arguments
calls.length = 0;
void lib.wm.heads;
assert.ok(calls.some(([p]) => p === "raw.wm.info"), "wm.heads reached the host ABI through abi.wm.info");

console.log("cairn wpmu smoke: ok (" + Object.keys(lib).length + " exports)");
