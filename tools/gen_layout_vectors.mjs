// Generates tests/vectors/layout/*.json: each vector's layout is written as XML here, compiled with
// cairn.layout.parseXML (checked against the Go reference by tests/xml.mjs), and the expected host-call log is
// recorded by running the harness. Review the diff when it changes: the log IS the specification a port must meet.
//   node tools/gen_layout_vectors.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { runVector } from "../tests/layout_harness.mjs";

const rec = (p) => new Proxy(() => undefined, { get: (_, k) => rec(p + "." + String(k)), apply: () => ({ windows: [], console: null, heads: [], current: "main" }) });
globalThis.wpmu = { ui: { _raw: rec("raw") }, log: { error() {}, warn() {}, info() {} } };
const parser = await import("../dist/cairn.wpmu.js");
const H = (id, body, attrs = "") => `<layout format="1" id="${id}" version="1.0.0"${attrs}>${body}</layout>`;
const compile = (xml) => { const c = parser.layout.parseXML(xml); delete c.source; return c; };

const STATUS = { "Space.Ship.Status": { name: "SS Booty King", alert: "green", hull: { cur: 80, max: 100 } } };
const defs = [{
  id: "fspace.scope", fallback: "list", art: "art/widgets/scope.mudart",
  props: [{ name: "contacts" }],
  parts: [{ ref: "caption", attrs: { text: { prop: "label" } } }],
  repeats: [{
    ref: "dot", rows: { prop: "contacts" },
    parts: [{ attrs: { x: { fn: "dotX" }, y: { fn: "dotY" } } }, { ref: "dot-name", attrs: { text: { row: "name" }, fill: { token: "color.dim" } } }],
    on: [{ event: "click", emit: "select" }],
  }],
  hits: [{ ref: "frame", value: "frame", on: [{ event: "click", emit: "select" }] }],
}];
const dotFns = { dotX: { arg: "row.x" }, dotY: { arg: "row.y" } };
const contacts = { "Space.Contacts": { contacts: { "11": { name: "AST5716", x: 10, y: 20 }, "15": { name: "UFPTRukh", x: 30, y: 40 } } } };

const V = [];
const add = (name, xml, rest) => V.push({ name, layout: compile(xml), ...rest });

add("simple-bound", H("simple", `<screen id="s"><vbox id="root" gap="6" pad="4">
  <label id="name" text="{@Space.Ship.Status:name}" weight="1" style="title"/>
  <bar id="hull" label="Hull" value="{@Space.Ship.Status:hull.cur}" max="{@Space.Ship.Status:hull.max}" tone="ok"/>
  <hbox id="buttons" gap="4" size="30"><button id="go" text="GO" size="80"><on event="click" cmd="go.now"/></button><label text="fixed" show-if="true"/><label id="hidden" text="no" show-if="false"/></hbox>
</vbox></screen>`),
  { data: STATUS, steps: [{ data: { "Space.Ship.Status": { name: "Other", hull: { cur: 10, max: 100 } } } }, { event: { node: "simple:go", name: "click" } }] });

add("table-select-placeholders", H("tbl", `<screen id="s"><vbox id="root">
  <table id="mounts" rows="{@Space.Weapons:mounts}" selectable="true" weight="1">
    <column key="type" title="TYPE"/><column key="state" title="STATE"/>
    <on event="select" set="UI:cid" to="{$event.key}"/>
    <on event="select" cmd="target.pick" args='{"cid":"{$event.key}","row":"{$event.value.state}"}'/>
  </table>
  <button id="lock" text="LOCK"><on event="click" cmd="target.lock" args='{"cid":"{@UI:cid}","mode":"hard","n":2}'/><on event="click" cmd="target.lock2" args="{fn:lockArgs}"/></button>
</vbox></screen>`),
  { data: { "Space.Weapons": { mounts: { Fore_Phaser_1: { type: "phaser", state: "ready" } } } },
    fns: { lockArgs: { obj: { cid: { get: "UI:cid" }, by: { arg: "key" } } } },
    steps: [{ event: { node: "tbl:mounts", name: "select", value: { key: "Fore_Phaser_1", state: "ready" } } }, { event: { node: "tbl:lock", name: "click" } }] });

add("show-if-published-view", H("sif", `<screen id="s"><vbox id="root">
  <label id="a" text="{@View:titleA}" show-if="{@View:showA}"/>
  <label id="b" text="B" show-if="{@UI:tab}"/>
</vbox></screen>`),
  { steps: [{ publish: { View: { titleA: "Tactical", showA: true } } }, { ui: { tab: "ops" } }, { publish: { View: { titleA: "Tactical", showA: false } } }] });

add("fn-binding", H("fnb", `<screen id="s"><vbox id="root">
  <label id="shout" text="{fn:shout}"/>
  <label id="plain" text="{fn:count}"/>
</vbox></screen>`),
  { data: STATUS, fns: { shout: { upper: { get: "Space.Ship.Status:name" } }, count: { const: 3 } },
    steps: [{ data: STATUS }, { data: { "Space.Ship.Status": { name: "changed", alert: "green" } } }] });

const palXML = H("pal", `
  <art src="art/frame.mudart"/>
  <tokens><token name="radius" value="22"/></tokens>
  <palettes by="{@Space.Ship.Status:alert}" default="green">
    <palette for="green"><token name="color.accent" value="#ff9900"/><token name="color.alert" value="#ff2a1f" edge="true"/></palette>
    <palette for="red"><token name="color.accent" value="#ff2a1f"/><token name="color.alert" value="#ff0000" edge="true"/></palette>
  </palettes>
  <screen id="s">
    <svg-part ref="chrome_a" fill="@color.accent"/>
    <svg-part ref="alert_edge" stroke="@color.alert"/>
    <svg-part ref="fixed" fill="#123456"/>
    <label id="t" anchor="t1" text="TITLE" color="@color.accent"/>
  </screen>`);
const palSteps = [{ data: { "Space.Ship.Status": { alert: "red" } } }, { data: { "Space.Ship.Status": { alert: "red" } } }, { data: { "Space.Ship.Status": { alert: "green" } } }];
add("palette-native-art", palXML, { host: { art: true }, data: { "Space.Ship.Status": { alert: "green" } }, steps: palSteps });
add("palette-degraded-art", palXML, { host: { art: false }, data: { "Space.Ship.Status": { alert: "green" } }, steps: palSteps });
add("palette-edge-mode", palXML, { host: { art: true }, recolour: "edge", data: { "Space.Ship.Status": { alert: "green" } }, steps: [{ data: { "Space.Ship.Status": { alert: "red" } } }] });
add("palette-theme-state", palXML, { host: { art: true }, themeState: true, data: { "Space.Ship.Status": { alert: "green" } }, steps: [{ data: { "Space.Ship.Status": { alert: "red" } } }] });

const hitXML = H("hits", `<art src="art/frame.mudart"/>
  <screen id="s">
    <svg-part ref="plain" fill="#ff0000"/>
    <hit ref="alert_pill" accessible-name="Alert level"><on event="click" cmd="alert.cycle"/></hit>
    <hit ref="log_btn" key="l" value="log" hover-fill="#ffffff" down-scale="0.97"><on event="click" set="UI:log" to="true"/><on event="click" cmd="log.open" args='{"x":"{$event.x}","y":"{$event.y}","k":"{$event.key}"}'/></hit>
    <label anchor="t1" text="x"/>
  </screen>`);
const hitSteps = [{ hit: { node: "hits", ref: "alert_pill" } }, { hit: { node: "hits", ref: "log_btn", x: 12.5, y: 7 } }];
add("hit-part-native", hitXML, { host: { art: true }, steps: hitSteps });
add("hit-part-degraded", hitXML, { host: { art: false }, steps: hitSteps });

const defXML = H("defs", `<screen id="s"><vbox id="root">
  <fspace.scope id="sc" contacts="{@Space.Contacts:contacts}" rows="{@Space.Contacts:contacts}" label="Scope" fallback="list" weight="1">
    <column key="name" title="NAME"/>
    <on event="select" set="UI:cid" to="{$event.key}"/>
    <on event="select" cmd="target.select" args='{"cid":"{$event.key}"}'/>
  </fspace.scope>
</vbox></screen>`);
const defSteps = [{ data: contacts }, { hit: { node: "defs:sc", ref: "dot-11", repeat: "dot", key: "11", value: { name: "AST5716" } } }, { event: { node: "defs:sc", name: "select", value: "15" } }, { hit: { node: "defs:sc", ref: "frame" } }];
add("widgetdef-native", defXML, { host: { art: true }, defs, fns: dotFns, data: contacts, steps: defSteps });
add("widgetdef-degraded", defXML, { host: { art: false }, defs, fns: dotFns, data: contacts, steps: defSteps.slice(0, 1).concat(defSteps.slice(2, 3)) });

const chrome = compile(H("chrome", `<screen id="chrome"><slot region="main" anchor="main"/><textport id="text" anchor="text"/></screen>`));
const view = (id, text) => compile(H(id, `<screen id="s"><vbox id="root"><label id="t" text="${text}"/><button id="act" text="DO"><on event="click" cmd="${id}.act"/></button></vbox></screen>`));
V.push({ name: "slot-show", layout: chrome, views: { tactical: { layout: view("tactical", "TACTICAL") }, flight: { layout: view("flight", "FLIGHT") } }, steps: [{ show: "tactical" }, { event: { node: "tactical:act", name: "click" } }, { show: "flight" }, { show: "tactical" }] });
add("slot-nav-action", H("nav", `<screen id="s"><slot region="main"/><button id="go" text="GO"><on event="click" show="flight"/></button><button id="go2" text="GO2"><on event="select" show="{$event.key}"/></button></screen>`),
  { views: { tactical: { layout: view("tactical", "T") }, flight: { layout: view("flight", "F") } }, steps: [{ event: { node: "nav:go", name: "click" } }, { event: { node: "nav:go2", name: "select", value: "tactical" } }] });
V[V.length - 1].views = { tactical: { layout: view("tactical", "T") }, flight: { layout: view("flight", "F") } };

add("animate-when", H("anim", `<animate ref="pulse_me" effect="pulse" when="{fn:onRed}" period="1000"/><screen id="s"><vbox id="root"><label id="pulse_me" text="ALERT"/></vbox></screen>`),
  { host: { anim: true }, data: STATUS, fns: { onRed: { eq: [{ get: "Space.Ship.Status:alert" }, "red"] } },
    steps: [{ data: { "Space.Ship.Status": { alert: "red" } } }, { data: { "Space.Ship.Status": { alert: "red" } } }, { data: { "Space.Ship.Status": { alert: "green" } } }] });
add("animate-art-group", H("anima", `<art src="art/frame.mudart"/><animate ref="alert_edge" effect="pulse" when="{fn:onRed}" period="1000"/><screen id="s"><label anchor="t1" text="x"/></screen>`),
  { host: { art: true }, data: STATUS, fns: { onRed: { eq: [{ get: "Space.Ship.Status:alert" }, "red"] } }, steps: [{ data: { "Space.Ship.Status": { alert: "red" } } }, { data: { "Space.Ship.Status": { alert: "green" } } }] });

add("fallback-widgets", H("fb", `<screen id="s"><vbox id="root">
  <hologram id="h" fallback="nothing viewscreen label" text="x"/>
  <mystery id="m" label="Hi"/>
  <radar id="r"/>
  <joystick id="j" label="HELM" weight="1"/>
</vbox></screen>`), { steps: [] });

add("layout-hints", H("hints", `<screen id="s"><vbox id="root" gap="6" pad="8" weight="2">
  <hbox id="row" gap="4" size="40"><label id="a" size="100" text="A" weight="1"/><label id="b" text="B" weight="2"/></hbox>
  <grid id="g" cols="3" gap="2"><label text="1"/><label text="2"/><label text="3"/></grid>
  <slider id="s1" label="Power" min="0" max="100" step="5" value="50"><on event="change" cmd="power.set" args='{"v":"{$event.value}"}'/></slider>
  <toggle id="tg" text="Shield" value="true"/>
  <textport id="text"/>
</vbox></screen>`), { steps: [{ event: { node: "hints:s1", name: "change", value: 75 } }] });

// ---- A11: filters, templates, when-in, Nav.active ----
const FULL = ["min", "max", "round", "floor", "ceil", "abs", "pct", "str", "upper", "lower", "len", "fmt", "si", "has", "coalesce", "get", "clamp"];
const POWER = { "Space.Power": { pools: { total_w: 6.4e9, aux_w: 150 } } };
const tplBody = `<screen id="s"><vbox id="root">
  <label id="shld" text="SHLD {@Space.Ship.Status:shields_pct|%d|default:-}%"/>
  <label id="pwr" text="{@Space.Power:pools.total_w|si:W}"/>
  <label id="view" text="{@Nav:active.title|upper} VIEW"/>
  <label id="name" text="{@Space.Ship.Status:name|upper}"/>
  <label id="hull" text="HULL {@Space.Ship.Status:hull.cur|%.1f}/{@Space.Ship.Status:hull.max|%d}"/>
  <label id="core" text="{@Space.Ship.Status:core|default:none}"/>
  <label id="plain" text="{@Space.Ship.Status:name}"/>
  <label id="two" text="{@Space.Ship.Status:name}{@Space.Ship.Status:alert}"/>
  <label id="quote" text="it's {@Space.Ship.Status:alert|default:a 'b' \\ c}!"/>
</vbox></screen>`;
const tplData = { ...STATUS, ...POWER };
const tplSteps = [
  { data: { "Space.Ship.Status": { name: "Other", shields_pct: 91.6, alert: "red", core: "hot", hull: { cur: 806.16, max: 875 } } } },
  { data: { "Space.Ship.Status": { name: "Other", shields_pct: 0, alert: "red", hull: { cur: 806.16, max: 875 } } } },
  { data: { "Space.Power": { pools: { total_w: 40000, aux_w: 150 } } } },
];
add("template-native", H("tpl", tplBody), { host: { expr: FULL }, data: tplData, steps: tplSteps });
add("template-base-host", H("tpl", tplBody), { data: tplData, steps: tplSteps });
add("template-degraded", H("tpl", tplBody), { host: { expr: [] }, data: tplData, steps: tplSteps });
add("template-actions", H("tact", `<screen id="s"><button id="b" text="go {@Nav:active.title|upper}">
  <on event="click" cmd="goto {x}" args='{"where":"{@Space.Ship.Status:name|lower}","label":"View {@Space.Ship.Status:name|upper}!","n":"{@Space.Ship.Status:hull.cur|%d}","list":["{@Space.Ship.Status:alert|upper}","plain"],"si":"{@Space.Power:pools.total_w|si:W}","gone":"{@Space.Ship.Status:nope|default:?}"}'/>
  <on event="click" set="UI:status" to="SHLD {@Space.Ship.Status:hull.cur|%d}%"/>
</button></screen>`), { host: { expr: FULL }, data: tplData, steps: [{ event: { node: "tact:b", name: "click" } }, { data: { "Space.Ship.Status": { name: "Kirk", alert: "red", hull: { cur: 12.5, max: 20 } } } }, { event: { node: "tact:b", name: "click" } }] });
add("animate-when-in", H("wi", `<animate ref="pulse_me" effect="pulse" when="{@Space.Ship.Status:alert}" when-in="yellow red" period="1000"/><screen id="s"><vbox id="root"><label id="pulse_me" text="ALERT"/></vbox></screen>`),
  { host: { anim: true }, data: STATUS, steps: [{ data: { "Space.Ship.Status": { alert: "Yellow" } } }, { data: { "Space.Ship.Status": { alert: "RED" } } }, { data: { "Space.Ship.Status": { alert: "green" } } }, { data: { "Space.Ship.Status": { alert: "red" } } }, { data: { "Space.Ship.Status": {} } }] });
add("animate-when-in-art", H("wia", `<art src="art/frame.mudart"/><animate ref="alert_edge" effect="pulse" when="{@Space.Ship.Status:alert}" when-in="yellow red" period="1000"/><screen id="s"><label anchor="t1" text="x"/></screen>`),
  { host: { art: true }, data: STATUS, steps: [{ data: { "Space.Ship.Status": { alert: "red" } } }, { data: { "Space.Ship.Status": { alert: "green" } } }] });
const navChrome = compile(H("navc", `<screen id="s"><vbox id="root"><label id="ttl" text="{@Nav:active.title|upper} VIEW"/><label id="nm" text="{@Nav:active.name}"/><slot region="main"/></vbox></screen>`));
V.push({ name: "nav-active", layout: navChrome, host: { expr: FULL }, views: { tactical: { layout: view("tactical", "T") }, flight: { layout: view("flight", "F") } }, steps: [{ show: "tactical" }, { show: "flight" }, { show: "nowhere" }] });

// ---- the rules of ADR 0001: map, row filters, repeat steps, show in a slot's region ----
add("template-map", H("mapt", `<tokens><token name="color.ok" value="#00ff00"/><token name="color.alert" value="#ff0000"/></tokens><palettes by="{@Space.Ship.Status:none}" default="d"><palette for="d"/></palettes><screen id="s"><vbox id="root">
  <label id="word" text="{@Space.Ship.Status:alert|map:green=ALL CLEAR,red=STATIONS,*=?}"/>
  <label id="colour" text="{@Space.Ship.Status:alert|map:green=@color.ok,*=@color.alert}"/>
</vbox></screen>`), { host: { expr: FULL }, data: STATUS, steps: [{ data: { "Space.Ship.Status": { alert: "red" } } }, { data: { "Space.Ship.Status": { alert: "odd" } } }] });
const stepDefs = [{
  id: "ex.lamps", fallback: "list", art: "art/lamps.mudart", props: [{ name: "rows" }],
  repeats: [{ ref: "lamp", rows: { prop: "rows" }, stepY: 24, parts: [{ attrs: { fill: { row: "state", filters: ["map:ok=#0f0,*=#f80"] } } }, { ref: "lamp-name", attrs: { text: { row: "name", filters: ["upper"] } } }] }],
  hits: [{ ref: "frame", hoverFill: "#fff", downScale: "0.97" }],
}];
add("widgetdef-steps", H("steps", `<screen id="s"><ex.lamps id="l" rows="{@Room.Lamps:rows}"/></screen>`),
  { host: { art: true }, defs: stepDefs, data: { "Room.Lamps": { rows: [{ name: "a", state: "ok" }, { name: "b", state: "bad" }] } }, steps: [] });
V.push({ name: "slot-show-from-view", layout: compile(H("reg", `<screen id="s"><slot region="side"/></screen>`)),
  views: { one: { layout: compile(H("one", `<screen id="s"><button id="next" text="NEXT"><on event="click" show="two"/></button></screen>`)) }, two: { layout: view("two", "TWO") } },
  steps: [{ show: "one" }, { event: { node: "one:next", name: "click" } }] });

mkdirSync(new URL("../tests/vectors/layout/", import.meta.url), { recursive: true });
for (const v of V) {
  v.expect = await runVector(v, "../dist/cairn.wpmu.js");
  writeFileSync(new URL(`../tests/vectors/layout/${v.name}.json`, import.meta.url), JSON.stringify(v, null, 1) + "\n");
}
console.log("wrote", V.length, "layout vectors");
