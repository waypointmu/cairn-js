// The harness shared by tests/widget.mjs and tools/gen_widget_vectors.mjs: runs one cairn.widget vector against a
// recording host and returns the normalised log of every host call and every WidgetInfo. The Lua twin
// (cairn-lua tests/widget.lua) runs the same vector files and must produce the same log.
//
// A vector: { name, preTaken?: [window ids a script of an earlier run still holds], store?: {key: value} (the store before the script runs), registrar?: true (a registration hook that
//   records and returns a handle), steps: [...], expect: [...] }
// Steps: {make: [kind, opts]} (make a widget, it becomes the current one; `as` names it) | {line: text} | {gmcp: {name, value}} |
//   {timer: true} | {call: [method, ...args]} (on the current widget) | {info: true} | {all: true} (cairn.widget.list()) |
//   {userClose: true} | {click: "item-1"} | {toggle: bool} (the manager switches the widget) | {use: name} | {reconnect: true}
// (A header is logged without its comment marker; the line listener is `line.listen`: JS makes it with a trigger, Lua with wpmu.on.)
// {script: {js, lua}} runs the script of the language with `cairn` (the documented examples are vectors).
// In opts: match is {words: [...]} | {pattern: {js, lua}} | {fn: "contains", arg}; time is "fixed"; format is a name of FORMATS.
import { readFileSync, readdirSync } from "node:fs";

export const canon = (v) => {
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v).sort()) if (v[k] !== undefined && v[k] !== null) o[k] = canon(v[k]);
    return o;
  }
  return v;
};

function normNode(n) {
  const o = { id: n.id, widget: n.widget };
  if (n.props && Object.keys(n.props).length) o.props = n.props;
  if (n.bind && Object.keys(n.bind).length) o.bind = n.bind;
  if (n.layout && Object.keys(n.layout).length) o.layout = n.layout;
  o.on = Object.keys(n.on || {}).sort();
  if (n.children && n.children.length) o.children = n.children.map(normNode);
  return canon(o);
}

const FORMATS = {
  hpline: (v) => "HP " + v.hp + "/" + v.maxhp,
  lines: (v) => v.names.map((n) => "seen " + n),
  rowsOf: (v) => v.names.map((n) => ({ text: n, kind: "name" })),
  barsOf: (v) => ({ hp: { value: v.hp, max: v.maxhp } }),
};

function convert(opts) {
  const o = { ...opts };
  if (o.match && typeof o.match === "object" && !Array.isArray(o.match)) {
    const m = o.match;
    if (m.words) o.match = m.words;
    else if (m.pattern) o.match = new RegExp(m.pattern.js, "i");
    else if (m.fn === "contains") o.match = (t) => (t.includes(m.arg) ? "* " + t : false);
    else if (m.fn === "who") o.match = (t) => { const r = /^(\w+) says: (.*)$/.exec(t); return r ? { who: r[1], text: r[2] } : false; };
  }
  if (o.time === "fixed") o.time = () => "12:00";
  if (typeof o.format === "string") o.format = FORMATS[o.format];
  if (o.gmcp && typeof o.gmcp === "object" && typeof o.gmcp.format === "string") o.gmcp = { ...o.gmcp, format: FORMATS[o.gmcp.format] };
  if (o.tick === "count") { let n = 0; o.tick = (w) => { n++; w.set("tick " + n); }; }
  return o;
}

export async function runWidgetVector(v, bundle) {
  const log = [];
  const put = (op, rest = {}) => log.push(canon({ op, ...rest }));
  const taken = new Set(v.preTaken || []);
  let wmHandler = null;
  let seq = 0;
  const triggers = new Map();
  const gmcpSubs = new Map();
  const timers = new Map();
  const kv = new Map(Object.entries(v.store || {}));
  const raw = {
    wm: {
      window: (spec, node) => {
        if (taken.has(spec.id)) throw new Error(`wm: window id "${spec.id}" is taken`);
        taken.add(spec.id);
        put("window", { spec, node: normNode(node) });
        return { id: spec.id, tree: "t" + spec.id };
      },
      op: (id, name) => {
        put("wm.op", { id, name });
        if (name === "close") { taken.delete(id); if (wmHandler) wmHandler({ kind: "window", detail: "close", window: id }); }
      },
      patch: () => undefined,
      info: () => ({ windows: [], console: null, heads: [], current: "main", reducedMotion: false }),
      on: (fn) => { wmHandler = fn; },
      focus() {}, frame() {}, screen() {}, tile() {}, show() {},
      data: { set: (path, value) => put("data.set", { path, value }) },
      theme: { get: () => ({ current: "t" }), set() {}, state() {} },
    },
    callback: () => "cb",
    catalogue: () => ({ button: ["click"], list: ["select"], table: ["select"], log: [], label: ["show", "hide", "change"], stack: [] }),
    workspace: {},
    canvas: undefined,
  };
  const rawProxy = new Proxy(raw, { get: (t, k) => (k === "canvas" || k === "mudart" ? undefined : t[k]) });
  globalThis.wpmu = {
    version: "9.9.9",
    ui: { _raw: rawProxy, el: { bind() {}, set() {} } },
    log: { error: (t) => put("log", { level: "error", text: /^cairn\.widget/.test(t) ? t.replace(/:.*$/, "") : "?" }), warn: (t) => put("log", { level: "warn", text: /^cairn\.widget/.test(t) ? t.replace(/:.*$/, "") : "?" }), info() {} },
    gmcp: { supportReport() {}, on: (name, fn) => { const h = ++seq; gmcpSubs.set(h, { name, fn }); put("gmcp.on", { name }); return h; }, off: (h) => { gmcpSubs.delete(h); put("gmcp.off", {}); }, get() {}, tree: () => ({}), replayed: () => false, supports: {} },
    triggers: {
      add: (spec) => { const h = ++seq; triggers.set(h, spec); put("line.listen"); return h; },
      remove: (h) => { triggers.delete(h); put("line.unlisten"); },
    },
    line: { text: () => "", gag: () => put("gag") },
    send: (t) => put("send", { text: t }),
    timer: { after: () => ++seq, every: (ms, fn) => { const h = ++seq; timers.set(h, fn); put("timer.every", { ms }); return h; }, cancel: (h) => { timers.delete(h); put("timer.cancel", {}); } },
    store: { kv: { get: async (k) => { put("store.get", { key: k }); return kv.get(k); }, set: async (k, val) => { kv.set(k, JSON.parse(JSON.stringify(val))); put("store.set", { key: k, value: val }); } } },
    events: { on: () => ++seq, off() {} },
  };
  const cairn = await import(new URL(bundle + "?" + v.name + Math.random(), import.meta.url));
  const W = cairn.widget;
  const mine = {};
  let cur = null;
  const settle = async () => { cairn.flush(); for (let i = 0; i < 6; i++) await Promise.resolve(); };
  let handles = [];
  if (v.registrar) {
    W.setRegistrar((info) => {
      put("register", { info });
      const h = { onToggle: (f) => { h.f = f; }, update: (i) => put("update", { info: i }), remove: () => put("unregister", {}) };
      handles.push(h);
      return h;
    });
  }
  W.onChange((e) => put("change", { type: e.type, id: e.id, reason: e.reason }));
  let n = 0;
  for (const s of v.steps) {
    put("step", { n: ++n });
    if (s.make) {
      const [kind, opts] = s.make;
      try { cur = W[kind](convert(opts)); } catch (e) { put("error", { code: e.code }); cur = null; }
      if (s.as) mine[s.as] = cur;
    }
    if (s.use) cur = mine[s.use];
    if (s.script) new Function("cairn", s.script.js)(cairn);
    if (s.line !== undefined) for (const t of [...triggers.values()]) t.fn({ line: s.line });
    if (s.gmcp) for (const sub of [...gmcpSubs.values()]) if (sub.name === s.gmcp.name) sub.fn(s.gmcp.value);
    if (s.timer) for (const fn of [...timers.values()]) fn();
    if (s.call) {
      try { const r = cur[s.call[0]](...s.call.slice(1)); if (s.call[0] === "setInfo" || s.call[0] === "info") put("result", { value: r === cur ? "self" : r }); } catch (e) { put("error", { code: e.code }); }
    }
    if (s.info) put("info", { info: cur.info() });
    if (s.all) put("all", { list: W.list().map((i) => i.id) });
    if (s.header) put("header", { text: W.header(cur.info()).replace(/^\/\/ /, "") });
    if (s.userClose) { taken.delete("widget." + cur.id); wmHandler({ kind: "window", detail: "close", window: "widget." + cur.id }); }
    if (s.click) cur.layout().event(s.click, "click");
    if (s.toggle !== undefined) handles[handles.length - 1].f(s.toggle, "");
    await settle();
  }
  return log;
}

export function loadWidgetVectors(dir) {
  return readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "templates.json").sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")));
}
