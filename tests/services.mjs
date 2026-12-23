// Tests for the host services (client, fs, store, game, command, overlay, scope, ...) against a fake wpmu.
// Run: node tests/services.mjs   (after: go run ./tools/build wpmu)
import assert from "node:assert/strict";

const calls = [];
const rec = (name, result) => (...a) => { calls.push([name, ...a]); return typeof result === "function" ? result(...a) : result; };
let seq = 0;
const files = new Map();
const kv = new Map();
const trig = new Map();
const bus = new Map();
const raw = {
  wm: {
    window: (spec) => { calls.push(["wm.window", spec.id]); return { id: spec.id, tree: "t" + spec.id }; },
    op: rec("wm.op"), patch: rec("wm.patch"), info: () => ({ windows: [], console: null, heads: [], current: "main" }),
    on: () => undefined, focus: () => undefined, frame: () => undefined, screen: () => undefined, tile: () => undefined, show: () => undefined,
    data: {}, theme: {},
  },
  callback: () => "cb", catalogue: () => ({}), workspace: {},
};
const logs = [];
globalThis.wpmu = {
  front: "gui", version: "9.9.9",
  ui: { _raw: raw, bar: { set: rec("bar.set"), remove: rec("bar.remove", true) }, menu: { section: { set: rec("menu.section.set"), remove: rec("menu.section.remove", true) } },
    commands: { set: rec("commands.set"), remove: rec("commands.remove", true) }, chrome: { info: () => ({ platform: "windows", titleBar: "integrated", menuStyle: "menubar", widthClass: "wide", launcher: true }) },
    arrangement: { get: rec("arrangement.get", { a: 1 }), set: rec("arrangement.set"), legacy: rec("arrangement.legacy", {}), capabilities: rec("arrangement.capabilities", {}) },
    target: rec("target", (a) => ({ address: a })) },
  log: { error: (t) => logs.push(["error", t]), warn: (t) => logs.push(["warn", t]), info: (t) => logs.push(["info", t]) },
  timer: { after: rec("timer.after", () => ++seq), every: rec("timer.every", () => ++seq), cancel: rec("timer.cancel") },
  fs: { read: async (p) => files.get(p), write: async (p, d) => { files.set(p, d); }, remove: async (p) => { files.delete(p); }, list: async () => [...files.keys()] },
  store: { kv: { get: async (k) => kv.get(k), set: async (k, v) => { kv.set(k, v); }, delete: async (k) => { kv.delete(k); }, keys: async () => [...kv.keys()] } },
  triggers: {
    add: (spec) => { const h = ++seq; trig.set(h, spec); calls.push(["triggers.add", spec.kind ?? "line", spec.pattern]); return h; },
    remove: (h) => { trig.delete(h); calls.push(["triggers.remove", h]); },
    enable: rec("triggers.enable"),
  },
  line: { text: () => "a line", gag: rec("line.gag") },
  send: rec("send"),
  session: { gameType: () => ({ type: "mush" }), character: () => "Ann", capture: async (c) => ["r:" + c], feed: rec("feed"), latency: () => 7 },
  gmcp: { on: rec("gmcp.on", () => ++seq), get: (p) => ({ p }), tree: () => ({}), replayed: () => false, send: rec("gmcp.send"), supports: { add: rec("supports.add"), remove: rec("supports.remove") } },
  events: { on: (n, fn) => { const h = ++seq; bus.set(h, [n, fn]); return h; }, off: (h) => bus.delete(h) },
  perm: { has: (c) => c === "ok", request: async (c) => c === "ok" },
  worlds: { list: () => [{ name: "w" }], get: (n) => ({ name: n }), getField: () => "f", setField: rec("setField"), fields: { register: rec("fields.register"), unregister: rec("fields.unregister") } },
  world: { gplus: (w) => ({ active: false, w }) },
  screen: { available: () => true, register: rec("screen.register"), show: async () => {}, post: rec("screen.post"), unregister: rec("screen.unregister") },
  exec: { run: async (s) => ({ ok: s.path }) },
  dialog: { available: () => true, readFile: async (p) => ({ p }), form: Object.assign(async (s) => ({ button: "ok", values: { t: s.title }, cancelled: false }), { update: rec("form.update"), close: rec("form.close") }) },
  pkg: { settings: Object.assign(() => ({}), { open: rec("pkg.settings.open", () => true) }) },
  msdp: { on: rec("msdp.on", () => ++seq), off: rec("msdp.off"), get: (n) => ({ n }), send: rec("msdp.send") },
};
const cairn = await import(new URL("../dist/cairn.wpmu.js", import.meta.url));
const code = async (fn) => { try { await fn(); } catch (e) { return e.code; } return null; };

// the names exist
for (const n of ["client", "fs", "store", "game", "command", "overlay", "scope", "native", "svg", "triggers", "line", "session", "sessions", "gmcp", "events", "perm", "worlds", "screens", "bar", "menu", "arrangement", "exec", "dialog", "target", "raw", "msdp", "pkg", "log", "timer"]) {
  assert.ok(cairn[n] !== undefined, `cairn.${n} exists`);
}

// client
const info = cairn.client.info();
assert.equal(info.name, "waypointmu-client");
assert.equal(info.version, "9.9.9");
assert.equal(info.abilities.files, true);
assert.equal(info.abilities.contain, false);
assert.equal(cairn.client.can("timers"), true);
assert.equal(cairn.client.can("nonsense"), false);
assert.equal(cairn.client.accepts("world"), true);
assert.equal(cairn.client.accepts("doc", "client-help"), true);
assert.equal(cairn.client.accepts("reference"), false);
assert.equal(cairn.client.capability("gmcp-plus"), true);
assert.equal(cairn.client.capability("nope"), undefined);
assert.equal(cairn.client.runs("mpackage"), false);
assert.equal(await code(() => cairn.client.on("drop", () => {})), "UNSUPPORTED");
assert.equal(await code(() => cairn.client.on("bogus", () => {})), "UNKNOWN_EVENT");

// fs and store: promises of the host's results
await cairn.fs.write("a.json", "{}");
assert.equal(await cairn.fs.read("a.json"), "{}");
assert.deepEqual(await cairn.fs.list(""), ["a.json"]);
await cairn.fs.remove("a.json");
assert.equal(await cairn.fs.read("a.json"), undefined);
await cairn.store.set("k", { a: 1 });
assert.deepEqual(await cairn.store.get("k"), { a: 1 });
assert.deepEqual(await cairn.store.keys(), ["k"]);
await cairn.store.delete("k");
assert.equal(await cairn.store.get("k"), undefined);

// timers and log
const t = cairn.timer.after(10, () => {});
cairn.timer.cancel(t);
assert.deepEqual(calls.filter((c) => c[0] === "timer.cancel").pop(), ["timer.cancel", t]);
cairn.log("warning", "careful");
assert.deepEqual(logs.pop(), ["warn", "careful"]);

// triggers, line, send
const h = cairn.triggers.add({ pattern: "x", fn: () => {} });
cairn.triggers.enable(h, false);
cairn.triggers.remove(h);
assert.equal(trig.has(h), false);
assert.equal(cairn.line.text(), "a line");
cairn.line.gag();
cairn.game.send("look");
assert.deepEqual(calls.filter((c) => c[0] === "send").pop(), ["send", "look"]);
cairn.game.feed("hello");
assert.deepEqual(calls.filter((c) => c[0] === "feed").pop(), ["feed", "hello\r\n"]);

// game.on: one host trigger per event, listeners in order, last off removes it
{
  const before = trig.size;
  const seen = [];
  const a = cairn.game.on("line", (x) => seen.push("a:" + x));
  const b = cairn.game.on("line", (x) => seen.push("b:" + x));
  assert.equal(trig.size, before + 1, "one subscription for two listeners");
  const spec = [...trig.values()].pop();
  spec.fn({ line: "orc" });
  assert.deepEqual(seen, ["a:orc", "b:orc"]);
  assert.equal(cairn.game.off(a), true);
  assert.equal(cairn.game.off(a), false);
  spec.fn({ line: "elf" });
  assert.deepEqual(seen, ["a:orc", "b:orc", "b:elf"]);
  cairn.game.off(b);
  assert.equal(trig.size, before, "the last off removes the host subscription");
  // input rewrites through the alias
  cairn.game.on("input", (x) => (x === "n" ? "north" : undefined));
  const alias = [...trig.values()].pop();
  assert.equal(alias.kind, "alias");
  assert.equal(alias.fn({ line: "n" }), "north");
  assert.equal(alias.fn({ line: "s" }), undefined);
  // a handler that throws is logged, not raised
  cairn.game.on("prompt", () => { throw new Error("boom"); });
  [...trig.values()].pop().fn({ line: "p" });
  assert.equal(logs.pop()[0], "error");
  // connect comes from the event bus
  let up = 0;
  cairn.game.on("connect", () => { up++; });
  for (const [n, fn] of bus.values()) if (n === "world.connected") fn({});
  assert.equal(up, 1);
  assert.equal(await code(() => cairn.game.on("bogus", () => {})), "UNKNOWN_EVENT");
}

// command: an alias that gives the rest of the line
{
  let rest = null;
  const c = cairn.command.add("hello", (r) => { rest = r; });
  const spec = [...trig.values()].pop();
  assert.equal(spec.kind, "alias");
  spec.fn({ line: "hello a b", groups: ["hello a b", "a b"] });
  assert.equal(rest, "a b");
  spec.fn({ line: "hello", groups: ["hello", undefined] });
  assert.equal(rest, "");
  assert.equal(await code(() => cairn.command.add("hello", () => {})), "NAME_TAKEN");
  assert.equal(await code(() => cairn.command.add("9bad", () => {})), "BAD_ARGUMENT");
  assert.equal(cairn.command.remove(c), true);
  assert.equal(cairn.command.remove(c), false);
}

// session, gmcp, events, perm, worlds, screens, ui shell, exec, dialog, target, raw
assert.deepEqual(cairn.session.gameType(), { type: "mush" });
assert.equal(cairn.session.character(), "Ann");
assert.deepEqual(await cairn.session.capture("look"), ["r:look"]);
cairn.gmcp.on("Char.Vitals", () => {});
assert.deepEqual(cairn.gmcp.get("Ship.Status"), { p: "Ship.Status" });
cairn.gmcp.supports.add("Comm.Channel 1");
cairn.gmcp.send("Comm.Channel.Redirect", { channel: "x" });
assert.deepEqual(calls.filter((c) => c[0] === "gmcp.send").pop(), ["gmcp.send", "Comm.Channel.Redirect", { channel: "x" }]);
assert.deepEqual(calls.filter((c) => c[0] === "supports.add").pop(), ["supports.add", "Comm.Channel 1"]);
assert.equal(cairn.perm.has("ok"), true);
assert.equal(await cairn.perm.request("ok", "why"), true);
assert.equal(await cairn.perm.request("no", "why"), false);
assert.deepEqual(cairn.worlds.list(), [{ name: "w" }]);
assert.deepEqual(cairn.worlds.gplus("w"), { active: false, w: "w" });
cairn.worlds.fields.register({ id: "layout" });
assert.equal(cairn.screens.available(), true);
cairn.screens.post("layouts", { a: 1 }, "w");
assert.deepEqual(calls.filter((c) => c[0] === "screen.post").pop(), ["screen.post", "layouts", { a: 1 }, "w"]);
cairn.bar.set("room", { items: [] });
assert.equal(cairn.bar.remove("room"), true);
cairn.menu.section.set({ id: "s", title: "S", order: 5, group: "G", icon: "layout" });
assert.equal(cairn.menu.section.remove("s"), true);
cairn.chrome.commands.set({ id: "c", items: [] });
assert.equal(cairn.chrome.commands.remove("c"), true);
assert.equal(cairn.chrome.info().menuStyle, "menubar");
assert.deepEqual(calls.filter((c) => c[0] === "commands.set").pop(), ["commands.set", { id: "c", items: [] }]);
assert.deepEqual(cairn.arrangement.get({ world: "w" }), { a: 1 });
assert.deepEqual(await cairn.exec.run({ path: "/bin/x" }), { ok: "/bin/x" });
assert.equal(cairn.dialog.available(), true);
assert.deepEqual(await cairn.dialog.readFile("f"), { p: "f" });
assert.deepEqual(cairn.target("client/shell:menu"), { address: "client/shell:menu" });
assert.ok(cairn.raw());
assert.deepEqual(await cairn.dialog.form({ title: "T" }), { button: "ok", values: { t: "T" }, cancelled: false });
cairn.dialog.updateForm("f", { message: "m" });
cairn.dialog.closeForm("f");
assert.deepEqual(calls.filter((c) => c[0] === "form.update").pop(), ["form.update", "f", { message: "m" }]);
assert.ok(calls.some((c) => c[0] === "form.close"));
assert.deepEqual(cairn.msdp.get("X"), { n: "X" });
cairn.msdp.send("A", 1);
assert.equal(cairn.pkg.settings.open("quickbar"), true);
assert.deepEqual(calls.filter((c) => c[0] === "pkg.settings.open").pop(), ["pkg.settings.open", "quickbar"]);
assert.deepEqual(calls.filter((c) => c[0] === "msdp.send").pop(), ["msdp.send", "A", 1]);
for (const a of ["store", "triggers", "gmcp", "msdp", "events", "session", "perm", "worlds", "screens", "bar", "menu", "arrangement", "exec", "dialog", "target"]) {
  assert.equal(cairn.client.can(a), true, "can " + a);
}

// native: this host has no installer a script can reach
assert.equal(await code(() => cairn.native.install("mpackage", "x")), "UNSUPPORTED");
assert.equal(await code(() => cairn.native.has("mpackage", "x")), "UNSUPPORTED");

// svg degrades to a labelled element without a canvas
const pic = cairn.svg({ svg: "<svg/>", alt: "a picture" });
assert.equal(pic.widget, "label");
assert.equal(typeof pic.update, "function");

// overlay: a floating window with the label first
{
  const p = cairn.overlay({ x: 10, y: 10, w: 100, h: 40, label: "owner", text: "hi" });
  assert.equal(typeof p.text, "function");
  assert.equal(p.close(), true);
  assert.equal(p.close(), false);
  assert.equal(await code(() => cairn.overlay({ x: 1 })), "BAD_ARGUMENT");
}

// scope: releases what it made; containing code is unsupported on this host
{
  assert.equal(await code(() => cairn.scope({ name: "g" })), "UNSUPPORTED");
  const s = cairn.scope({ name: "guest", contain: false });
  assert.equal(s.contained, false);
  const before = trig.size;
  const seen = [];
  s.on("line", (x) => seen.push(x));
  s.command("zap", () => {});
  s.after(100, () => {});
  const every = s.every(100, () => {});
  assert.equal(await code(() => s.after(10, () => {})), "BAD_ARGUMENT");
  assert.equal(s.off(every), true);
  assert.equal(s.off(every), false);
  assert.equal(trig.size, before + 2);
  const n = s.release();
  assert.equal(n, 3);
  assert.equal(trig.size, before, "everything it made is removed");
  assert.equal(await code(() => s.on("line", () => {})), "STOPPED");
  assert.equal(await code(() => s.load()), "UNSUPPORTED");
  // a callback that fails three times is turned off
  const s2 = cairn.scope({ name: "bad", contain: false, onError: () => {} });
  let runs = 0;
  const g = s2.guard(() => { runs++; throw new Error("x"); }, "cb");
  g(); g(); g(); g();
  assert.equal(runs, 3);
}

console.log("cairn js services: ok");
