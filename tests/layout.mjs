// cairn.layout tests: the shared vectors (tests/vectors/layout/*.json) and the builder calls.
// Run: node tests/layout.mjs   (after: GOWORK=off go run ./tools/build wpmu)
// A vector is a compiled layout, a recording host, steps, and the exact normalised log of host calls that must
// result. Ports (cairn-lua) run the same files with the same harness shape (tests/layout_harness.mjs).
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { canon, runVector } from "./layout_harness.mjs";

const dir = new URL("./vectors/layout/", import.meta.url);
let n = 0;
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
  const v = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
  const got = await runVector(v, "../dist/cairn.wpmu.js");
  assert.deepStrictEqual(canon(got), canon(v.expect), `${v.name}: the host-call log differs`);
  n++;
}
console.log(`layout: ${n} vectors ok`);

// ---- the builder calls, on a fresh instance with a native-art host ----
const log = [];
const rec = (p) => new Proxy(() => undefined, { get: (_, k) => rec(p + "." + String(k)), apply: (_, __, a) => (p === "raw.callback" ? "cb" : p === "raw.catalogue" ? { art: ["hit"] } : p === "raw.wm.window" ? { id: "w", tree: "t" } : { windows: [], console: null, heads: [], current: "main" }) });
// like the vectors' host: no canvas query, so not the engine that refuses unknown props
const plain = new Proxy(rec("raw"), { get: (t, k) => (k === "canvas" || k === "mudart" ? undefined : t[k]) });
globalThis.wpmu = { ui: { _raw: plain, el: { set() {}, bind() {} }, art: { part: (...a) => log.push(["part", ...a]), repeat: (...a) => log.push(["repeat", ...a]), hit: (...a) => log.push(["hit", ...a]), effect: () => "e1", stop: () => {} } }, log: { error() {}, warn() {}, info() {} }, gmcp: { supportReport() {} } };
const c = await import(new URL("../dist/cairn.wpmu.js?builders", import.meta.url));
const L = c.layout;

// palettes: static tokens apply under every palette; edge and off modes
const pal = L.palette({ by: { pkg: "S", path: "alert" }, default: "green", sets: { green: { a: "1", b: "2" }, red: { a: "9", b: "8" } }, edge: ["b"] }, { static: "s" });
assert.equal(pal.key, "green");
assert.deepEqual(pal.resolved(), { static: "s", a: "1", b: "2" });
assert.equal(pal.use("red"), true);
assert.deepEqual(pal.resolved(), { static: "s", a: "9", b: "8" });
pal.recolour = "edge";
assert.deepEqual(pal.resolved(), { static: "s", a: "1", b: "8" });
pal.recolour = "off";
assert.deepEqual(pal.resolved(), { static: "s", a: "1", b: "2" });
assert.equal(pal.use("unknown"), true, "an unknown name chooses the default");
assert.equal(pal.key, "green");
const seen = [];
pal.follow("a", (v) => seen.push(v));
assert.deepEqual(seen, ["1"]);

// local data: publish and ui
L.publish("View", { a: { b: [1, 2] } });
assert.equal(L.lookup({ a: { b: [1, 2] } }, "a.b.1"), 2);
L.ui.set("tab.command", "ops");
assert.equal(L.ui.get("tab.command"), "ops");
assert.equal(L.ui.get("missing.path"), undefined);

// row lists: arrays key by name else index; objects sort numerically
assert.deepEqual(L.rowList([{ name: "a" }, { x: 1 }]).map((r) => r.key), ["a", "1"]);
assert.deepEqual(L.rowList({ 10: 1, 9: 2, b: 3 }).map((r) => r.key), ["9", "10", "b"]);

// art: parts are remembered and applied at mount; a hit can be fired; a second hit for a ref replaces the first
const art = L.art({ src: "x.svg", alt: "x" });
art.part("g", { fill: "#fff" }).part("g", { opacity: 0.5 });
assert.deepEqual(art.parts("g"), { fill: "#fff", opacity: 0.5 });
let hits = 0;
L.hit(art, "g", { name: "G" }, () => hits++);
L.hit(art, "g", { name: "G2" }, () => (hits += 10));
art.fire("g");
assert.equal(hits, 10);
c.wm.window({ id: "w1" }, art);
await Promise.resolve();
await Promise.resolve();
assert.ok(log.some((e) => e[0] === "part" && e[2] === "g" && e[3].fill === "#fff" && e[3].opacity === 0.5), "a part set before mount is applied at mount");
assert.ok(log.some((e) => e[0] === "hit" && e[3].name === "G2"), "the replaced hit is the one registered");

// slots: fill and clear
const slot = L.slot({ region: "main" });
assert.equal(slot.region, "main");
const lay = L.load({ format: 1, kind: "layout", id: "tiny", screens: [{ id: "s", root: [{ w: "label", props: { text: "x" } }] }] });
slot.fill(lay);
assert.equal(slot.content, lay);
assert.equal(slot.children.length, 1);
slot.fill(null);
assert.equal(slot.children.length, 0);

// errors
assert.throws(() => L.load({}), (e) => e.code === "BAD_LAYOUT");
assert.throws(() => L.load({ format: 1, kind: "layout", id: "x", screens: null }), (e) => e.code === "BAD_LAYOUT");
assert.throws(() => L.defineWidget({}), (e) => e.code === "BAD_WIDGET_DEF");
assert.deepEqual(L.defineWidgets({ defs: [{ id: "a.b", art: "x.svg" }] }), ["a.b"]);
assert.deepEqual(L.widgetDefs(), ["a.b"]);
assert.deepEqual(L.defineWidgets('<widget-defs format="1"><widget-def id="z.y" fallback="list"><art src="y.svg"/></widget-def></widget-defs>'), ["z.y"]);

// textport="none" outside a slot is mounted all the same (a screen is never refused)
const none = { format: 1, kind: "layout", id: "none", screens: [{ id: "s", textport: "none", root: [{ w: "label", props: { text: "x" } }] }] };
const win = c.wm.window({ id: "w2" });
assert.doesNotThrow(() => L.load(none).mount(win));
assert.doesNotThrow(() => L.load({ format: 1, kind: "layout", id: "x", screens: [] }));
assert.doesNotThrow(() => L.slot().fill(L.load(none)));
const parsed = L.parseXML('<layout id="n"><screen id="s" textport="none"><label text="x"/></screen></layout>');
assert.equal(parsed.screens[0].textport, "none");
assert.deepEqual(L.parseXML('<layout id="e"/>').screens, []);
assert.deepEqual(L.parseXML('<layout id="e"><screen id="s"/></layout>').screens[0].root, []);

// the layout empty-screen case: the compiler writes `root: null`
assert.doesNotThrow(() => L.load({ format: 1, kind: "layout", id: "empty", screens: [{ id: "s", root: null }] }));

// ---- A11: the script evaluation of filters and templates (the reference's template_test.go cases) ----
const data = {
  "Space.Ship.Status": { name: "SS Booty King", shields_pct: 0, power_pct: 99.6, hull: { cur: 806.16, max: 875 } },
  "Space.Power": { pools: { total_w: 6.4e9, aux_w: 150 } },
};
const rd = (pkg, path) => L.lookup(data[pkg], path);
const T = (text) => L.parseXML(`<layout id="t"><screen id="s"><label text="${text}"/></screen></layout>`).screens[0].root[0].props.text;
const cases = {
  "{@Space.Ship.Status:name|upper}": "SS BOOTY KING",
  "{@Space.Ship.Status:name|lower}": "ss booty king",
  "SHLD {@Space.Ship.Status:shields_pct|%d}%": "SHLD 0%",
  "PWR {@Space.Ship.Status:power_pct|%d}%": "PWR 100%",
  "HULL {@Space.Ship.Status:hull.cur|%d}/{@Space.Ship.Status:hull.max|%d}": "HULL 806/875",
  "{@Space.Ship.Status:hull.cur|%.1f}": "806.2",
  "{@Space.Power:pools.total_w|si:W}": "6.4 GW",
  "{@Space.Power:pools.aux_w|si:W}": "150 W",
  "{@Space.Power:pools.aux_w|%.0f}": "150",
  "CORE {@Space.Ship.Status:core_pct|%d|default:-}%": "CORE -%",
  "{@Space.Ship.Status:missing|default:none}": "none",
  "{@Space.Ship.Status:missing|upper}x": "x",
  "{@Space.Ship.Status:name|%d}": "SS Booty King",
};
for (const [text, want] of Object.entries(cases)) assert.equal(L.renderTemplate(T(text), rd), want, text);
assert.equal(L.renderTemplate({ bind: { pkg: "A", path: "x" }, filters: ["%.0f"] }, () => 2.5), "2");
assert.equal(L.renderTemplate({ bind: { pkg: "A", path: "x" }, filters: ["%.0f"] }, () => -2.5), "-2");
assert.equal(L.renderTemplate({ bind: { pkg: "A", path: "x" }, filters: ["%.1f"] }, () => 0.25), "0.2");
assert.equal(L.renderTemplate({ bind: { pkg: "A", path: "x" }, filters: ["%d"] }, () => -2.5), "-3");
assert.equal(L.renderTemplate({ bind: { pkg: "A", path: "x" }, filters: ["si:m"] }, () => -1500), "-1.5 km");
assert.equal(L.renderTemplate({ bind: { pkg: "A", path: "x" }, filters: ["si:m"] }, () => 40), "40 m");
// an unknown filter is not an error of the converter: the text stays fixed
assert.equal(T("{@A:x|shout}"), "{@A:x|shout}");
// the native expressions
const src = (pkg, path) => (pkg === "Nav" ? "data:" : "gmcp:") + pkg + "." + path;
const FULLF = ["upper", "lower", "fmt", "si", "str", "round"];
assert.equal(L.templateExpr(T("SHLD {@Space.Ship.Status:shields_pct|%d|default:-}%"), FULLF, src).expr, "'SHLD ' + (fmt(v1, 0) == null || fmt(v1, 0) == '' ? '-' : fmt(v1, 0)) + '%'");
assert.equal(L.templateExpr(T("{@Space.Power:pools.total_w|si:W}"), FULLF, src).expr, "si(v1, 'W')");
assert.deepEqual(L.templateExpr(T("{@Nav:active.title|upper} VIEW"), FULLF, src), { expr: "'' + upper(v1) + ' VIEW'", vars: { v1: "data:Nav.active.title" } });
assert.equal(L.templateExpr(T("{@A:x|%d}"), ["str", "round"], src).expr, "str(round(v1))");
assert.equal(L.templateExpr(T("{@A:x|%.1f}"), ["str", "round"], src), null);
assert.equal(L.templateExpr(T("{@A:x|si:W}")), null);
assert.equal(L.templateExpr(T("a {@A:x} b {@A:x|upper}")).expr, "'a ' + v1 + ' b ' + upper(v1)");
console.log("layout: builder calls ok");
