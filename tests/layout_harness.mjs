// The harness shared by tests/layout.mjs and tools/gen_layout_vectors.mjs: runs one layout vector against a
// recording host and returns the normalised log of every host call. A port (Lua) implements the same harness
// and must produce the same log.
//
// A vector: { name, layout: <CLayout>, host?: {art, anim, expr: [function names of the host's expression language;
//   absent = the base set min max round floor ceil abs pct str upper lower len], strict: a host that refuses what a widget lacks}, data?: {pkg: doc}, fns?: {name: rule}, defs?: [WidgetDef],
//   views?: {name: {layout, fns?}}, recolour?, steps: [...], expect: [...] }
// Steps: {data:{pkg:doc}} (wire data changes, then refresh) | {ui:{path:value}} | {publish:{pkg:doc}} |
//   {event:{node,name,value}} (a host event to a node id) | {hit:{node,ref,x?,y?,key?,repeat?,value?}} |
//   {show:"view"} | {refresh:true}
// Rules (stand in for script functions): {const:v} {get:"Pkg:path"} {arg:"path"} {eq:[a,b]} {concat:[..]}
//   {upper:x} {obj:{k:x}} {not:x}; an operand that is an object with a rule key is evaluated, anything else is a literal.
import { readFileSync } from "node:fs";

const canon = (v) => {
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v).sort()) if (v[k] !== undefined) o[k] = canon(v[k]);
    return o;
  }
  return v;
};

const lookup = (doc, path) => {
  if (path === "" || path === undefined) return doc;
  let cur = doc;
  for (const part of String(path).split(".")) {
    if (cur === null || cur === undefined) return undefined;
    cur = Array.isArray(cur) ? cur[Number(part)] : typeof cur === "object" ? cur[part] : undefined;
  }
  return cur;
};

const RULES = ["const", "get", "arg", "eq", "concat", "upper", "obj", "not"];
function evalRule(r, data, arg) {
  if (!r || typeof r !== "object" || Array.isArray(r)) return r;
  const k = RULES.find((x) => x in r);
  if (!k) return r;
  const ev = (x) => evalRule(x, data, arg);
  switch (k) {
    case "const": return r.const;
    case "get": { const i = r.get.indexOf(":"); return lookup(data[r.get.slice(0, i)], r.get.slice(i + 1)); }
    case "arg": return lookup(arg, r.arg);
    case "eq": return JSON.stringify(ev(r.eq[0])) === JSON.stringify(ev(r.eq[1]));
    case "concat": return r.concat.map((x) => { const v = ev(x); return v === undefined || v === null ? "" : String(v); }).join("");
    case "upper": return String(ev(r.upper) ?? "").toUpperCase();
    case "not": return !ev(r.not);
    case "obj": { const o = {}; for (const key of Object.keys(r.obj)) o[key] = ev(r.obj[key]); return o; }
  }
}
const toFns = (rules) => {
  const out = {};
  for (const name of Object.keys(rules || {})) out[name] = (data, arg) => evalRule(rules[name], data, arg);
  return out;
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
const normPatch = (p) => canon(p.sub ? { ...p, sub: normNode(p.sub) } : p);

export async function runVector(v, bundle) {
  const log = [];
  let dispatch = null;
  let anim = 0;
  const wire = JSON.parse(JSON.stringify(v.data || {}));
  const put = (op, rest = {}) => log.push(canon({ op, ...rest }));
  const rec = (path) => new Proxy(() => undefined, {
    get: (_, k) => rec(path + "." + String(k)),
    apply: (_, __, a) => {
      switch (path) {
        case "raw.callback": dispatch = a[0]; return "cb1";
        case "raw.catalogue": return { button: ["click"], list: ["select"], table: ["select"], console: ["select"], label: ["show", "hide", "change"], art: ["hit"], stack: [] };
        case "raw.wm.window": put("window", { node: normNode(a[1]) }); return { id: "w1", tree: "t1" };
        case "raw.wm.patch": put("patch", { patches: a[1].map(normPatch) }); return undefined;
        case "raw.wm.data.set": put("data.set", { path: a[0], value: a[1] }); return undefined;
        case "raw.wm.theme.state": put("theme.state", { name: a[0] }); return undefined;
        case "raw.wm.info": return { windows: [], console: null, heads: [], current: "main", reducedMotion: false };
        default: return undefined;
      }
    },
  });
  const rawBase = rec("raw");
  const rawAnim = {
    tween: () => "a0", pause() {}, resume() {}, done() {},
    effect: (target, name, opts) => { put("anim.effect", { target, name, opts }); return "a" + ++anim; },
    stop: (id) => put("anim.stop", { id }),
  };
  // a host without the canvas query and without a reader of compiled art
  const raw = new Proxy(rawBase, { get: (t, k) => (k === "canvas" ? (v.host?.strict ? () => false : undefined) : k === "mudart" ? undefined : k === "anim" && v.host?.anim ? rawAnim : k === "expr" && v.host?.expr ? { functions: v.host.expr } : t[k]) });
  const ui = { _raw: raw, el: { bind() {}, set: (name, props) => put("el.set", { name, props }) } };
  if (v.host?.art) {
    ui.art = {
      part: (id, ref, attrs) => put("art.part", { id, ref, attrs }),
      repeat: (id, ref, rows) => put("art.repeat", { id, ref, rows }),
      hit: (id, ref, opts) => put("art.hit", { id, ref, opts }),
      effect: (id, ref, name, opts) => { put("art.effect", { id, ref, name, opts }); return "e" + ++anim; },
      stop: (id) => put("art.stop", { id }),
    };
  }
  globalThis.wpmu = { ui, log: { error() {}, warn() {}, info() {} }, gmcp: { supportReport: (pkg, items) => put("report", { pkg, items }) } };
  const cairn = await import(new URL(bundle + "?" + v.name + Math.random(), import.meta.url));
  for (const d of v.defs || []) cairn.layout.defineWidget(d);
  const views = {};
  for (const k of Object.keys(v.views || {})) views[k] = { layout: v.views[k].layout, fns: toFns(v.views[k].fns) };
  const opts = {
    data: (pkg) => wire[pkg],
    fns: toFns(v.fns),
    send: (verb, args) => put("send", { verb, args }),
    onShow: (view) => put("show", { view }),
    views: Object.keys(views).length ? views : undefined,
    recolour: v.recolour,
    themeState: v.themeState,
  };
  const layout = cairn.layout.load(v.layout, opts);
  cairn.wm.window({ id: "main" }, layout.root);
  const settle = async () => { cairn.flush(); for (let i = 0; i < 6; i++) await Promise.resolve(); };
  await settle();
  let i = 0;
  for (const s of v.steps || []) {
    put("step", { n: ++i });
    if (s.data) { for (const k of Object.keys(s.data)) wire[k] = JSON.parse(JSON.stringify(s.data[k])); layout.refresh(); }
    if (s.ui) for (const k of Object.keys(s.ui)) cairn.layout.ui.set(k, s.ui[k]);
    if (s.publish) for (const k of Object.keys(s.publish)) cairn.layout.publish(k, s.publish[k]);
    if (s.event) dispatch({ tree: "t1", node: s.event.node, name: s.event.name, value: s.event.value });
    if (s.hit) {
      const h = s.hit;
      if (v.host?.art) dispatch({ tree: "t1", node: h.node, name: "hit", value: { ref: h.ref, key: h.key, x: h.x, y: h.y, repeat: h.repeat, value: h.value } });
      else layout.element(h.node.slice(h.node.indexOf(":") + 1)).fire(h.ref, { x: h.x, y: h.y });
    }
    if (s.show) layout.show(s.show);
    if (s.refresh) layout.refresh();
    await settle();
  }
  return log;
}

export function loadVectors(dir) {
  return readdirSyncSafe(dir).map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")));
}
import { readdirSync } from "node:fs";
function readdirSyncSafe(dir) { return readdirSync(dir).filter((f) => f.endsWith(".json")).sort(); }
export { canon };
