// Generates tests/vectors/widget/*.json: the steps of each vector are written here and the expected host-call log is
// recorded by running the harness (tests/widget_harness.mjs). Review the diff when it changes: the log IS the
// specification the Lua port (cairn-lua tests/widget.lua) must meet. templates.json is copied from layout-core by hand
// (tests/golden/widget-templates.json there).
//   node tools/gen_widget_vectors.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { runWidgetVector } from "../tests/widget_harness.mjs";


// The three examples of the docs (docs/widget.md), exactly as written there; tests/widget.mjs checks the page holds them.
export const EXAMPLES = {
  "example-ship-alerts": {
    js: 'cairn.widget.log({ id: "ship-alerts", title: "Ship Alerts", dock: "right",\n                  match: ["alert", "battle stations", "condition green"] });',
    lua: 'cairn.widget.log{ id = "ship-alerts", title = "Ship Alerts", dock = "right",\n                  match = {"alert", "battle stations", "condition green"} }',
  },
  "example-ooc": {
    js: 'cairn.widget.log({ id: "ooc", title: "OOC", dock: "right", match: /^\\[OOC\\]/i });',
    lua: 'cairn.widget.log{ id = "ooc", title = "OOC", dock = "right", match = "^%[OOC%]" }',
  },
  "example-vitals": {
    js: 'const hp = cairn.widget.bars({ id: "my-vitals", title: "Vitals", dock: "left",\n                               bars: [ {id: "hp", label: "HP"}, {id: "mana", label: "Mana"} ] });\ncairn.gmcp.on("Char.Vitals", (v) => { hp.set("hp", v.hp, v.maxhp); hp.set("mana", v.mana, v.maxmana); });',
    lua: 'local hp = cairn.widget.bars{ id = "my-vitals", title = "Vitals", dock = "left",\n                              bars = { {id = "hp", label = "HP"}, {id = "mana", label = "Mana"} } }\ncairn.gmcp.on("Char.Vitals", function(v) hp:set("hp", v.hp, v.maxhp); hp:set("mana", v.mana, v.maxmana) end)',
  },
};

const V = [];
const add = (name, rest) => V.push({ name, ...rest });

add("log-ship-alerts", { registrar: true, steps: [
  { make: ["log", { id: "ship-alerts", title: "Ship Alerts", dock: "right", match: { words: ["alert", "battle stations", "condition green"] } }], as: "a" },
  { line: "Red ALERT on deck two" }, { line: "just talk" }, { line: "Battle Stations!" }, { info: true }, { all: true },
  { call: ["close"] }, { line: "alert after close" }, { all: true }] });
add("log-ooc-pattern", { steps: [
  { make: ["log", { id: "ooc", title: "OOC", dock: "right", max: 2, time: "fixed", match: { pattern: { js: "^\\[OOC\\]", lua: "^%[OOC%]" } } }] },
  { line: "[OOC] hello" }, { line: "[ic] no" }, { line: "[ooc] again" }, { line: "[OOC] third" }, { call: ["clear"] }, { line: "[OOC] after clear" }] });
add("log-function-who", { steps: [
  { make: ["log", { id: "says", title: "Says", dock: "bottom", match: { fn: "who" } }] },
  { line: "Ann says: hi" }, { line: "plain" }, { line: "Bob says: yo" }, { make: ["log", { id: "marks", title: "Marks", dock: "left", match: { fn: "contains", arg: "orc" } }] }, { line: "an orc" }] });
add("log-gmcp-and-store", { store: { chatlog: ["old line"] }, steps: [
  { make: ["log", { id: "comm", title: "Comms", dock: "float", gmcp: { name: "Comm.Channel.Text", format: "lines" }, store: "chatlog" }] },
  { gmcp: { name: "Comm.Channel.Text", value: { names: ["a", "b"] } } }, { call: ["add", "by hand"] }] });
add("text-gmcp", { steps: [
  { make: ["text", { id: "hpline", title: "HP line", dock: "top", text: "waiting", gmcp: { name: "Char.Vitals", format: "hpline" } }] },
  { gmcp: { name: "Char.Vitals", value: { hp: 5, maxhp: 9 } } }, { call: ["set", "manual"] }, { info: true }] });
add("bars-vitals", { registrar: true, steps: [
  { make: ["bars", { id: "my-vitals", title: "Vitals", dock: "left", gmcp: "Char.Vitals", bars: [{ id: "hp", label: "HP", value: "hp", max: "maxhp" }, { id: "mana", label: "Mana", colour: "mana", value: "mana", max: "maxmana" }] }] },
  { gmcp: { name: "Char.Vitals", value: { hp: 420, maxhp: 500, mana: 30, maxmana: 80 } } }, { call: ["set", "hp", 400, 500] }, { call: ["set", "mana", 10] }, { call: ["set", "nope", 1] }] });
add("bars-bad-colour", { steps: [
  { make: ["bars", { id: "b", bars: [{ id: "hp", colour: "#ff0000" }] }] }, { all: true }] });
add("bad-options", { steps: [
  { make: ["log", { title: "no id" }] }, { make: ["log", { id: "x", dock: "middle" }] }, { make: ["text", { id: "y", timer: 1000 }] }, { all: true }] });
add("list-columns-click", { steps: [
  { make: ["list", { id: "who", title: "Who", dock: "right", columns: [{ key: "name", title: "Name" }, { key: "idle" }], send: "finger {text}" }] },
  { call: ["rows", [{ text: "Ann", name: "Ann", idle: "1m" }, "Bob"]] }, { call: ["rows", []] }] });
add("list-plain-gmcp", { steps: [
  { make: ["list", { id: "targets", title: "Targets", gmcp: { name: "Room.Players", format: "rowsOf" } }] },
  { gmcp: { name: "Room.Players", value: { names: ["x", "y"] } } }] });
add("buttons-send", { steps: [
  { make: ["buttons", { id: "quick", title: "Quick", dock: "bottom", items: [{ label: "Look", send: "look", tip: "Look around" }, { label: "Score", send: "score" }] }] },
  { click: "cw-quick:item-1" }, { click: "cw-quick:item-2" }, { make: ["buttons", { id: "side", dock: "left", items: [{ label: "N", send: "n" }] }] }] });
add("lifecycle-replace", { registrar: true, steps: [
  { make: ["log", { id: "a", title: "First", match: { words: ["x"] } }], as: "first" }, { line: "x one" },
  { make: ["log", { id: "a", title: "Second", match: { words: ["x"] } }], as: "second" }, { line: "x two" }, { all: true },
  { use: "first" }, { call: ["add", "ignored by a dead widget"] }] });
add("lifecycle-user-close-and-toggle", { registrar: true, steps: [
  { make: ["text", { id: "t", title: "T", text: "hi" }] }, { userClose: true }, { info: true }, { call: ["set", "while closed"] },
  { toggle: true }, { info: true }, { toggle: false }, { call: ["show"] }, { call: ["hide"] }, { call: ["hide"] }] });
add("lifecycle-reload-takes-window", { preTaken: ["widget.rl"], steps: [
  { make: ["text", { id: "rl", title: "Reloaded", text: "back" }] }, { all: true }] });
add("lifecycle-show-false-timer", { steps: [
  { make: ["text", { id: "clock", title: "Clock", show: false, timer: 1000, tick: "count" }] }, { timer: true }, { timer: true }, { call: ["show"] }, { call: ["close"] }, { timer: true }] });
add("from-layout", { registrar: true, steps: [
  { make: ["fromLayout", { id: "mine", title: "Mine", dock: "right", xml: "<layout format=\"1\" id=\"mine\" version=\"1.0.0\"><screen id=\"s\"><vbox id=\"root\"><label id=\"name\" text=\"{@MyData:name}\"/></vbox></screen></layout>", bindings: { MyData: { name: "Ann" } } }] },
  { call: ["set", "MyData", { name: "Bob" }] }, { info: true }] });
add("info-and-header", { registrar: true, steps: [
  { make: ["log", { id: "h", title: "Hh", dock: "right", icon: "!", description: "Alerts", rules: { when: { kind: "game", values: ["mush"] } } }] },
  { info: true }, { header: true }, { call: ["setInfo", { title: "Renamed", description: "Other", icon: "?", rules: { never: { kind: "world", values: ["w1"] } } }] }, { info: true }, { header: true },
  { call: ["setInfo", { colour: "red" }] }] });

add("example-ship-alerts", { steps: [{ script: EXAMPLES["example-ship-alerts"] }, { line: "Red alert!" }, { line: "Condition GREEN" }, { line: "chatter" }, { all: true }] });
add("example-ooc", { steps: [{ script: EXAMPLES["example-ooc"] }, { line: "[OOC] hi" }, { line: "[ic] hi" }, { all: true }] });
add("example-vitals", { steps: [{ script: EXAMPLES["example-vitals"] }, { gmcp: { name: "Char.Vitals", value: { hp: 420, maxhp: 500, mana: 30, maxmana: 80 } } }, { all: true }] });

mkdirSync(new URL("../tests/vectors/widget/", import.meta.url), { recursive: true });
for (const v of V) {
  v.expect = await runWidgetVector(v, "../dist/cairn.wpmu.js");
  writeFileSync(new URL(`../tests/vectors/widget/${v.name}.json`, import.meta.url), JSON.stringify(v, null, 1) + "\n");
}
console.log(V.length + " widget vectors written");
