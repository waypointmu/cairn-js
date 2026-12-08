// SPDX-License-Identifier: GPL-3.0-or-later
// layoutxml: Layer 2 of the layout loader: converts the neutral XML DOM (xml.ts) to the compiled form, and
// parses the binding syntax. The output is identical to the reference compiler's (waypointmu-studio
// internal/preview/compile.go); the shared vectors in tests/vectors/xml check it. Written without regular
// expressions so it ports to any language.

import { CairnError } from "./errors";
import type { CLayout, CValue } from "./layout";
import { XNode, parse as parseDOM, XmlScanner } from "./xml";

/** An element as the conversion reads it: its local name, its attributes in order, its child elements. */
interface XElement {
  name: string;
  attrs: [string, string][];
  children: XElement[];
}

// The reference reader keeps only the local part of a prefixed name (`a:b` is `b`); a name with more than
// one colon, or an empty side, is kept whole.
function local(name: string): string {
  const c = name.indexOf(":");
  if (c === -1 || c === 0 || c === name.length - 1 || name.indexOf(":", c + 1) !== -1) return name;
  return name.slice(c + 1);
}

/** Reads the DOM as elements: text nodes are dropped, names reduced to their local part. */
function view(d: XNode): XElement {
  const el: XElement = { name: local(d.name), attrs: [], children: [] };
  for (const k of d.attrOrder) el.attrs.push([local(k), d.attrs[k]]);
  for (const c of d.children) if ((c as XNode).name !== undefined) el.children.push(view(c as XNode));
  return el;
}

// ---------------------------------------------------------------------------------------------
// FNV-1a over the UTF-8 bytes, 32 bits, 8 lower-case hex digits (the compiler's `sourceFnv`).

/**
 * The 32-bit FNV-1a of the UTF-8 bytes of a text, as 8 lower-case hex digits. The staleness check of
 * `loadSource`: it compares a compiled layout with the XML it is meant to come from.
 *
 * @param text The text.
 * @returns The hash.
 */
export function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  const mix = (b: number) => {
    h = (h ^ b) >>> 0;
    // h * 16777619 mod 2^32, without 64-bit integers
    h = (((h * 0x01000193) & 0xffffffff) >>> 0) === 0 ? 0 : ((h + (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0);
  };
  for (let i = 0; i < text.length; i++) {
    let c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
      const d = text.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
        i++;
      }
    }
    if (c < 0x80) mix(c);
    else if (c < 0x800) {
      mix(0xc0 | (c >> 6));
      mix(0x80 | (c & 63));
    } else if (c < 0x10000) {
      mix(0xe0 | (c >> 12));
      mix(0x80 | ((c >> 6) & 63));
      mix(0x80 | (c & 63));
    } else {
      mix(0xf0 | (c >> 18));
      mix(0x80 | ((c >> 12) & 63));
      mix(0x80 | ((c >> 6) & 63));
      mix(0x80 | (c & 63));
    }
  }
  return ("00000000" + h.toString(16)).slice(-8);
}

// ---------------------------------------------------------------------------------------------
// Values: the binding syntax, parsed exactly as the reference compiler's ParseValue / ParseDefValue.

const isIdStart = (c: number): boolean => (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c === 36;
const isIdChar = (c: number): boolean => isIdStart(c) || (c >= 48 && c <= 57);
const isWord = (c: number): boolean => (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || (c >= 48 && c <= 57);

// Go's strings.TrimSpace trims Unicode white space.
function trim(s: string): string {
  return s.trim();
}

// --- amendment A11: filters and text templates (the reference is authoring/template.go) ---

const FILTER_DEC = /^%\.[0-6]f$/;
const FILTER_SI = /^si:[A-Za-z/]{1,8}$/;

/**
 * True when a filter is in the closed list of version 1: `upper`, `lower`, `%d`, `%.Nf` (N 0 to 6),
 * `si:UNIT`, `default:TEXT`, `map:KEY=VALUE,...,*=VALUE`.
 * @param f The filter text.
 * @returns Whether it is a known filter.
 */
export function validFilter(f: string): boolean {
  if (f.startsWith("map:")) return f.slice(4).split(",").every((p) => /^[^=|{}]*=[^=|{}]*$/.test(p));
  return f === "upper" || f === "lower" || f === "%d" || FILTER_DEC.test(f) || FILTER_SI.test(f) || f.startsWith("default:");
}

type Seg = { lit: string } | { pkg: string; path: string; filters: string[] };

// The reference's ParseTemplate: only `{@pkg:path|filter...}` forms are looked at, any other braces stay
// literal, and an unknown filter fails the whole string (returns null).
function parseTemplate(s: string): Seg[] | null {
  const segs: Seg[] = [];
  while (s.length > 0) {
    const i = s.indexOf("{@");
    if (i < 0) {
      segs.push({ lit: s });
      break;
    }
    const j = s.slice(i).indexOf("}");
    if (j < 0) {
      segs.push({ lit: s });
      break;
    }
    if (i > 0) segs.push({ lit: s.slice(0, i) });
    const body = s.slice(i + 2, i + j);
    s = s.slice(i + j + 1);
    const parts = body.split("|");
    const colon = parts[0].indexOf(":");
    const pkg = colon < 0 ? "" : parts[0].slice(0, colon);
    if (colon < 0 || pkg === "") {
      segs.push({ lit: "{@" + body + "}" });
      continue;
    }
    const filters: string[] = [];
    for (const f of parts.slice(1)) {
      if (!validFilter(f)) return null;
      filters.push(f);
    }
    segs.push({ pkg, path: parts[0].slice(colon + 1), filters });
  }
  return segs;
}

const bindOf = (g: { pkg: string; path: string; filters: string[] }): any => {
  const v: any = { bind: { pkg: g.pkg, path: g.path } };
  if (g.filters.length) v.filters = g.filters;
  return v;
};

/**
 * Parses the text of an attribute into a value: `{@pkg:path}`, a filtered binding `{@pkg:path|upper}`, a
 * template that mixes text with bindings (`{tpl:[...]}`), `{fn:name}`, `{$event.a.b}`, `@color.x`, or a
 * fixed string (returned as written, not trimmed). An unknown filter is not an error: the text stays fixed.
 *
 * @param s The attribute text.
 * @returns A string or a value object.
 */
export function parseValue(s: string): CValue {
  const t = trim(s);
  const n = t.length;
  if (n >= 4 && t.charCodeAt(0) === 123 && t.charCodeAt(n - 1) === 125) {
    const inner = t.slice(1, n - 1);
    if (inner.charCodeAt(0) === 64) {
      // {@pkg:path}: pkg is one or more characters other than ':', '}' and '|', then ':', then the path (no '}' or '|')
      const colon = inner.indexOf(":");
      if (colon > 1 && inner.indexOf("}") === -1 && inner.indexOf("|") === -1) return { bind: { pkg: inner.slice(1, colon), path: inner.slice(colon + 1) } };
    } else if (inner.startsWith("fn:")) {
      const id = inner.slice(3);
      let ok = id.length > 0 && isIdStart(id.charCodeAt(0));
      for (let k = 1; ok && k < id.length; k++) if (!isIdChar(id.charCodeAt(k))) ok = false;
      if (ok) return { fn: id };
    }
  }
  if (t.indexOf("{@") >= 0) {
    const segs = parseTemplate(t);
    if (segs) {
      if (segs.length === 1 && "pkg" in segs[0]) return bindOf(segs[0]);
      return { tpl: segs.map((g) => ("pkg" in g ? bindOf(g) : g.lit)) };
    }
  }
  if (n >= 4 && t.charCodeAt(0) === 123 && t.charCodeAt(n - 1) === 125) {
    const inner = t.slice(1, n - 1);
    if (inner.startsWith("$event.")) {
      const path = inner.slice(7);
      let ok = path.length > 0;
      for (let k = 0; ok && k < path.length; k++) {
        const c = path.charCodeAt(k);
        if (!isWord(c) && c !== 46) ok = false;
      }
      if (ok) return { event: path };
    }
  }
  if (n > 1 && t.charCodeAt(0) === 64) {
    if (t.startsWith("@color.")) return { token: t.slice(1) };
    let plain = true;
    for (let k = 0; k < n; k++) {
      const c = t.charCodeAt(k);
      if (c === 32 || c === 123 || c === 125 || c === 58) {
        plain = false;
        break;
      }
    }
    if (plain) return { token: t.slice(1) };
  }
  return s;
}

/**
 * `parseValue` for the attributes of a widget definition, which also read `{@prop:x}` and `{@row:x}`.
 * @param s The attribute text.
 * @returns A string or a value object.
 */
export function parseDefValue(s: string): CValue {
  const t = trim(s);
  const n = t.length;
  if (n > 7 && t.charCodeAt(0) === 123 && t.charCodeAt(n - 1) === 125) {
    const inner = t.slice(1, n - 1);
    const kind = inner.startsWith("@prop:") ? "prop" : inner.startsWith("@row:") ? "row" : "";
    if (kind && inner.indexOf("}") === -1 && inner.indexOf("{") === -1) {
      const [field, ...filters] = inner.slice(kind.length + 2).split("|");
      if (!filters.every(validFilter)) return s; // an unknown filter: literal text
      const out: any = { [kind]: field };
      if (filters.length) out.filters = filters;
      if (field !== "") return out;
    }
  }
  const v: any = parseValue(s);
  // `row` and `prop` are not data packages: inside a longer text they stay literal.
  const own = (x: any) => !!x && typeof x === "object" && !!x.bind && (x.bind.pkg === "row" || x.bind.pkg === "prop");
  if (typeof v === "object" && (own(v) || (v.tpl || []).some(own))) return s;
  return v;
}

// A value of an action. `{@row:}` is not defined there (the row arrives as `$event.value`): it stays text.
function actionValue(s: string): CValue {
  const p: any = parseValue(s);
  const row = (x: any) => !!x && typeof x === "object" && !!x.bind && x.bind.pkg === "row";
  if (typeof p === "object" && (row(p) || (p.tpl || []).some(row))) return s;
  return p;
}

function isValueObject(v: unknown): boolean {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function walkArgs(v: any): any {
  if (typeof v === "string") {
    const p = actionValue(v);
    return typeof p === "string" ? v : p;
  }
  if (Array.isArray(v)) return v.map(walkArgs);
  if (isValueObject(v)) {
    const out: Record<string, any> = {};
    for (const k of Object.keys(v)) out[k] = walkArgs(v[k]);
    return out;
  }
  return v;
}

function compileArgs(raw: string): any {
  const t = trim(raw);
  if (t === "") return undefined;
  const whole: any = actionValue(t);
  // only a lone {fn:x} or plain {@p:x} makes the whole argument object computed (a filtered one is not JSON either)
  if (typeof whole !== "string" && (whole.fn !== undefined || (whole.bind && !whole.filters))) return whole;
  let j: any;
  try {
    j = JSON.parse(t);
  } catch {
    return { error: "args are not valid JSON", raw: t };
  }
  return walkArgs(j);
}

// ---------------------------------------------------------------------------------------------
// Elements to the compiled form.

function attr(e: XElement, name: string): string {
  for (const a of e.attrs) if (a[0] === name) return a[1];
  return "";
}

function intAttr(e: XElement, name: string): number {
  const v = attr(e, name);
  if (v === "") return 0;
  let i = 0;
  if (v.charCodeAt(0) === 43 || v.charCodeAt(0) === 45) i = 1;
  if (i >= v.length) return 0;
  for (let k = i; k < v.length; k++) {
    const c = v.charCodeAt(k);
    if (c < 48 || c > 57) return 0;
  }
  const n = Number(v);
  return Number.isSafeInteger(n) ? n : 0;
}

// strings.Fields: split on Unicode white space
function fields(s: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    const sp = (c >= 9 && c <= 13) || c === 32 || c === 0x85 || c === 0xa0 || c === 0x1680 || (c >= 0x2000 && c <= 0x200a) || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000;
    if (sp) {
      if (cur !== "") out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur !== "") out.push(cur);
  return out;
}

function val(s: string): CValue | undefined {
  return s === "" ? undefined : parseValue(s);
}

function action(e: XElement): any {
  const a: any = { event: attr(e, "event") };
  const cmd = attr(e, "cmd");
  if (cmd !== "") a.cmd = cmd;
  const args = compileArgs(attr(e, "args"));
  if (args !== undefined) a.args = args;
  const set = attr(e, "set");
  if (set !== "") a.set = set;
  const to = attr(e, "to");
  if (to !== "") a.to = actionValue(to);
  const show = attr(e, "show");
  if (show !== "") a.show = actionValue(show);
  const emit = attr(e, "emit");
  if (emit !== "") a.emit = emit;
  const sound = attr(e, "sound");
  if (sound !== "") a.sound = sound;
  return a;
}

const has = (e: XElement, name: string): boolean => e.attrs.some((a) => a[0] === name);
const plainNumber = (s: string): string | number => (/^-?\d+$/.test(s) || /^-?\d*\.\d+$/.test(s) ? Number(s) : s);

// "opacity:0,y:14" as an object, property to value.
function propList(s: string): Record<string, string | number> | undefined {
  const out: Record<string, string | number> = {};
  for (const item of s.split(",")) {
    const c = item.indexOf(":");
    const k = c < 0 ? "" : item.slice(0, c).trim();
    if (k !== "") out[k] = plainNumber(item.slice(c + 1).trim());
  }
  return Object.keys(out).length ? out : undefined;
}

function condition(a: XElement, into: any): any {
  const when = val(attr(a, "when"));
  if (when !== undefined) into.when = when;
  const whenIn = fields(attr(a, "when-in"));
  if (whenIn.length) into.whenIn = whenIn;
  return into;
}

function hit(e: XElement): any {
  const h: any = { ref: attr(e, "ref") };
  const value = attr(e, "value");
  if (value !== "") h.value = value;
  const key = attr(e, "key");
  if (key !== "") h.key = key;
  const hover = val(attr(e, "hover-fill"));
  if (hover !== undefined) h.hoverFill = hover;
  const down = attr(e, "down-scale");
  if (down !== "") h.downScale = down;
  const name = attr(e, "accessible-name");
  if (name !== "") h.name = name;
  const on: any[] = [];
  for (const ch of e.children) if (ch.name === "on") on.push(action(ch));
  if (on.length) h.on = on;
  return h;
}

const STATE_OWN = new Set(["ref", "on", "ms", "ease", "delay", "xmlns"]);

// The elements a layout collects wherever the XML puts them (GMCP+ 3.2.22): element name to list and converter.
const COLLECT: Record<string, [string, (e: XElement) => any]> = {
  hit: ["hits", hit],
  "svg-part": ["parts", (n) => {
    const p: any = { ref: attr(n, "ref") };
    const fill = val(attr(n, "fill"));
    if (fill !== undefined) p.fill = fill;
    const stroke = val(attr(n, "stroke"));
    if (stroke !== undefined) p.stroke = stroke;
    return p;
  }],
  animate: ["animate", (a) => {
    const an = condition(a, { ref: attr(a, "ref"), effect: attr(a, "effect") });
    const period = intAttr(a, "period");
    if (period !== 0) an.period = period;
    const on = attr(a, "on");
    if (on !== "") an.on = on;
    const dur = intAttr(a, "for");
    if (dur !== 0) an.for = dur;
    return an;
  }],
  transition: ["transitions", (e) => {
    const t: any = { ref: attr(e, "ref") };
    for (const k of ["id", "after", "on", "ease"]) if (attr(e, k) !== "") t[k] = attr(e, k);
    const to = propList(attr(e, "to"));
    if (to) t.to = to;
    const from = propList(attr(e, "from"));
    if (from) t.from = from;
    for (const k of ["ms", "delay", "loop"]) if (has(e, k)) t[k] = intAttr(e, k);
    if (has(e, "yoyo")) t.yoyo = attr(e, "yoyo") === "true" || attr(e, "yoyo") === "1";
    if (attr(e, "on-finish") !== "") t.onFinish = attr(e, "on-finish");
    return t;
  }],
  state: ["states", (e) => {
    const t: any = { ref: attr(e, "ref"), on: attr(e, "on"), set: {} };
    for (const a of e.attrs) if (!STATE_OWN.has(a[0])) t.set[a[0]] = plainNumber(a[1]);
    if (attr(e, "ease") !== "") t.ease = attr(e, "ease");
    for (const k of ["ms", "delay"]) if (has(e, k)) t[k] = intAttr(e, k);
    return t;
  }],
  "art-state": ["artStates", (e) => condition(e, { name: attr(e, "name") })],
  play: ["plays", (e) => condition(e, { animation: attr(e, "animation") })],
};
const COLLECTED = ["parts", "hits", "animate", "transitions", "states", "artStates", "plays"];

const SKIP = new Set(["on", "tokens", "token", "panels", "panel", "art", "column"]);

type Lists = Record<string, any[]>;
const newLists = (): Lists => Object.fromEntries(COLLECTED.map((k) => [k, [] as any[]]));
const isCollected = (name: string): boolean => Object.prototype.hasOwnProperty.call(COLLECT, name);

function collect(e: XElement, lists: Lists): boolean {
  if (!isCollected(e.name)) return false;
  const [list, make] = COLLECT[e.name];
  lists[list].push(make(e));
  return true;
}

function node(e: XElement, lists: Lists): any | null {
  if (collect(e, lists)) return null;
  if (SKIP.has(e.name)) {
    // An <art> inside a node still carries its parts and animations.
    if (e.name === "art") for (const ch of e.children) collect(ch, lists);
    return null;
  }
  const c: any = { w: e.name };
  const id = attr(e, "id");
  if (id !== "") c.id = id;
  const anchor = attr(e, "anchor");
  if (anchor !== "") c.anchor = anchor;
  const raw: Record<string, string> = {};
  let nraw = 0;
  for (const a of e.attrs) {
    if (a[0] === "id" || a[0] === "anchor" || a[0] === "xmlns") continue;
    if (!(a[0] in raw)) nraw++;
    raw[a[0]] = a[1];
  }
  if (nraw > 0) {
    const props: Record<string, any> = {};
    for (const k of Object.keys(raw)) props[k] = parseValue(raw[k]);
    c.props = props;
  }
  const cols: any[] = [];
  const on: any[] = [];
  const kids: any[] = [];
  for (const ch of e.children) {
    if (ch.name === "column") cols.push({ key: attr(ch, "key"), title: attr(ch, "title") });
    else if (ch.name === "on") on.push(action(ch));
    else {
      const k = node(ch, lists);
      if (k) kids.push(k);
    }
  }
  if (cols.length) c.columns = cols;
  if (on.length) c.on = on;
  if (kids.length) c.children = kids;
  return c;
}

/**
 * Converts the root element of a layout to the compiled form.
 * @internal
 */
function compileLayoutXML(root: XElement, source = "", fnv = ""): CLayout {
  if (root.name !== "layout") throw new CairnError("BAD_LAYOUT", `${source || "layout"}: root is not <layout>`);
  const out: any = { format: 1, kind: "layout", id: attr(root, "id"), version: attr(root, "version"), source };
  if (fnv !== "") out.sourceFnv = fnv;
  let art = "";
  let tokens: Record<string, string> | null = null;
  let palettes: any = null;
  const lists = newLists();
  const screens: any[] = [];
  for (const c of root.children) {
    if (c.name === "art") {
      art = attr(c, "src");
      for (const ch of c.children) collect(ch, lists);
    } else if (c.name === "palettes") {
      const sets: Record<string, Record<string, string>> = {};
      const edge = new Set<string>();
      for (const ps of c.children) {
        if (ps.name !== "palette") continue;
        const set: Record<string, string> = {};
        for (const t of ps.children) {
          if (t.name !== "token") continue;
          set[attr(t, "name")] = attr(t, "value");
          if (attr(t, "edge") === "true") edge.add(attr(t, "name"));
        }
        sets[attr(ps, "for")] = set;
      }
      const by = parseValue(attr(c, "by"));
      palettes = { by: typeof by !== "string" && by.bind ? by.bind : null, default: attr(c, "default"), sets };
      if (edge.size) palettes.edge = [...edge].sort();
    } else if (c.name === "tokens") {
      if (!tokens) tokens = {};
      for (const t of c.children) if (t.name === "token") tokens[attr(t, "name")] = attr(t, "value");
    } else if (c.name === "screen") {
      const s: any = { id: attr(c, "id") };
      const title = attr(c, "title");
      if (title !== "") s.title = title;
      if (attr(c, "textport") === "none") s.textport = "none";
      const rootNodes: any[] = [];
      for (const n of c.children) {
        const k = node(n, lists);
        if (k) rootNodes.push(k);
      }
      s.root = rootNodes;
      screens.push(s);
    } else collect(c, lists);
  }
  if (art !== "") out.art = art;
  if (tokens && Object.keys(tokens).length) out.tokens = tokens;
  if (palettes) out.palettes = palettes;
  for (const k of COLLECTED) if (lists[k].length) out[k] = lists[k];
  out.screens = screens;
  return out as CLayout;
}

/**
 * Parses a layout's XML into the compiled form. The result equals what the reference compiler writes for the
 * same file (`sourceFnv` included, `source` taken from `opts.source`).
 *
 * @param text The layout XML.
 * @param opts `source`: the file path to record.
 * @returns The compiled layout.
 * @throws {CairnError} `BAD_LAYOUT` for malformed XML (with line and column) or a root that is not `<layout>`.
 *
 * @example
 * const spec = cairn.layout.parseXML(xmlText);
 * cairn.layout.load(spec, opts);
 */
export function parseXML(text: string, opts: { source?: string } = {}): CLayout {
  return fromDOM(parseDOM(text), opts.source || "", fnv1a(text));
}

/**
 * Converts an XML DOM (layer 1, `cairn.xml.parse`, or any parser that makes the same shape) to the compiled
 * form, as the reference compiler does.
 *
 * @param dom The root element.
 * @param source The file path to record, if known.
 * @param fnv The FNV-1a of the XML, if known.
 * @returns The compiled layout.
 * @throws {CairnError} `BAD_LAYOUT` for a root that is not `<layout>`.
 */
export function fromDOM(dom: XNode, source = "", fnv = ""): CLayout {
  return compileLayoutXML(view(dom), source, fnv);
}

/** A parse that can be resumed: each `step` reads for at most the budget. */
export interface ChunkedParse {
  /** True when the result is ready. */
  readonly done: boolean;
  /** Reads for up to the budget (default: the one given at the start); returns `done`. */
  step(budgetMs?: number): boolean;
  /** The compiled layout; throws until `done`. */
  result(): CLayout;
}

/**
 * Parses a layout's XML in slices, for a script that must stay under its callback budget (50 ms,
 * GMCP+ 3.3.12 rule 5). Call `step` from a timer until `done`; the conversion runs in the last step.
 *
 * @param text The layout XML.
 * @param budgetMs The time one `step` may take.
 * @param opts `source`: the file path to record.
 * @returns A handle to resume.
 */
export function parseXMLChunked(text: string, budgetMs = 10, opts: { source?: string } = {}): ChunkedParse {
  const reader = new XmlScanner(text);
  let compiled: CLayout | null = null;
  const handle: ChunkedParse = {
    get done() {
      return compiled !== null;
    },
    step(ms?: number): boolean {
      if (compiled) return true;
      if (reader.run(ms || budgetMs)) compiled = fromDOM(reader.result(), opts.source || "", fnv1a(text));
      return compiled !== null;
    },
    result(): CLayout {
      if (!compiled) throw new CairnError("BAD_LAYOUT", "the parse has not finished");
      return compiled;
    },
  };
  return handle;
}

// ---------------------------------------------------------------------------------------------
// Widget definitions (amendment A5).

function defPart(e: XElement): any {
  const attrs: Record<string, any> = {};
  let ref = "";
  for (const a of e.attrs) {
    if (a[0] === "ref") ref = a[1];
    else attrs[a[0]] = parseDefValue(a[1]);
  }
  const p: any = { attrs };
  if (ref !== "") p.ref = ref;
  // the reference compiler reads `ref` with attr() (the first one) and every other attribute
  return p;
}

/**
 * Parses a widget-definitions file into the compiled form, as the reference compiler does: definitions sorted
 * by id, art paths and fallbacks kept as written.
 *
 * @param text The `<widget-defs>` XML.
 * @param opts `source`: the file path to record.
 * @returns `{format, kind: "widget-defs", source, defs}`.
 * @throws {CairnError} `BAD_LAYOUT` for malformed XML or a root that is not `<widget-defs>`.
 */
export function parseWidgetDefsXML(text: string, opts: { source?: string } = {}): any {
  const root = view(parseDOM(text));
  if (root.name !== "widget-defs") throw new CairnError("BAD_LAYOUT", "root is not <widget-defs>");
  const byId = new Map<string, any>();
  for (const d of root.children) {
    if (d.name !== "widget-def") continue;
    const def: any = { id: attr(d, "id") };
    const fb = attr(d, "fallback");
    if (fb !== "") def.fallback = fb;
    let artSrc = "";
    for (const c of d.children) if (c.name === "art") {
      artSrc = attr(c, "src");
      break;
    }
    def.art = artSrc;
    const props: any[] = [];
    const parts: any[] = [];
    const hits: any[] = [];
    const repeats: any[] = [];
    for (const c of d.children) {
      if (c.name === "prop") {
        const p: any = { name: attr(c, "name") };
        const dv = attr(c, "default");
        if (dv !== "") p.default = dv;
        props.push(p);
      } else if (c.name === "part") parts.push(defPart(c));
      else if (c.name === "hit") hits.push(hit(c));
      else if (c.name === "repeat") {
        const r: any = { ref: attr(c, "ref"), rows: parseDefValue(attr(c, "rows")) };
        for (const [from, to] of [["step-x", "stepX"], ["step-y", "stepY"]]) {
          const n = Number(attr(c, from));
          if (attr(c, from) !== "" && Number.isFinite(n)) r[to] = n;
        }
        const rp: any[] = [];
        const on: any[] = [];
        for (const rc of c.children) {
          if (rc.name === "part") rp.push(defPart(rc));
          else if (rc.name === "on") on.push(action(rc));
        }
        if (rp.length) r.parts = rp;
        if (on.length) r.on = on;
        repeats.push(r);
      }
    }
    if (props.length) def.props = props;
    if (parts.length) def.parts = parts;
    if (repeats.length) def.repeats = repeats;
    if (hits.length) def.hits = hits;
    byId.set(def.id, def);
  }
  const ids = [...byId.keys()].sort();
  return { format: 1, kind: "widget-defs", source: opts.source || "", defs: ids.map((id) => byId.get(id)) };
}

// ---------------------------------------------------------------------------------------------
// The widget catalogue (GMCP+ 3.2.15) and gmcp.xml (3.3.3).

/**
 * Parses a widget catalogue into the compiled form. A widget written without `<style>` has one style with the
 * id `default`.
 *
 * @param text The `<widgets>` XML.
 * @param opts `source`: the file path to record.
 * @returns `{format, kind: "widget-catalogue", source, widgets}`.
 * @throws {CairnError} `BAD_LAYOUT` for malformed XML or a root that is not `<widgets>`.
 */
export function parseCatalogueXML(text: string, opts: { source?: string } = {}): any {
  const root = view(parseDOM(text));
  if (root.name !== "widgets") throw new CairnError("BAD_LAYOUT", "root is not <widgets>");
  const widgets: any[] = [];
  const only = (e: XElement): any => {
    for (const c of e.children) {
      const n = node(c, newLists());
      if (n) return n;
    }
    return null;
  };
  for (const w of root.children) {
    if (w.name !== "widget") continue;
    const out: any = { id: attr(w, "id"), name: attr(w, "name") };
    if (attr(w, "group") !== "") out.group = attr(w, "group");
    if (has(w, "default")) out.default = attr(w, "default") === "true" || attr(w, "default") === "1";
    const places = fields(attr(w, "places"));
    if (places.length) out.places = places;
    if (attr(w, "zone") !== "") out.zone = attr(w, "zone");
    const styles: any[] = [];
    for (const st of w.children) {
      if (st.name !== "style") continue;
      const n = only(st);
      const one: any = { id: attr(st, "id"), root: [n] };
      if (attr(st, "name") !== "") one.name = attr(st, "name");
      const requires = fields(attr(st, "requires"));
      if (requires.length) one.requires = requires;
      if (n) styles.push(one);
    }
    if (!styles.length) {
      const n = only(w);
      if (n) styles.push({ id: "default", root: [n] });
    }
    out.styles = styles;
    if (styles.length) widgets.push(out);
  }
  return { format: 1, kind: "widget-catalogue", source: opts.source || "", widgets };
}

/**
 * Parses a package's `gmcp.xml` into the compiled form of `gmcp.json`.
 *
 * @param text The `<gmcp>` XML.
 * @param opts `compiledNames`: write file names ending `.json`, as a packing tool does. Without it the names
 * are kept, for a client reading a package that has only the XML (3.3.3, the transition).
 * @returns The compiled form.
 * @throws {CairnError} `BAD_LAYOUT` for malformed XML or a root that is not `<gmcp>`.
 */
export function parseGmcpXML(text: string, opts: { compiledNames?: boolean } = {}): any {
  const root = view(parseDOM(text));
  if (root.name !== "gmcp") throw new CairnError("BAD_LAYOUT", "root is not <gmcp>");
  const file = (path: string): string => (opts.compiledNames ? path.replace(/\.xml$/, ".json") : path);
  const out: any = { format: 1, kind: "gmcp" };
  const subscribe: string[] = [];
  const listen: string[] = [];
  const views: any[] = [];
  const panels: any[] = [];
  const routes: any[] = [];
  for (const c of root.children) {
    if (c.name === "subscribe") subscribe.push(attr(c, "pkg"));
    else if (c.name === "listen") listen.push(attr(c, "name"));
    else if (c.name === "look") {
      out.look = { id: attr(c, "id") };
      if (attr(c, "title") !== "") out.look.title = attr(c, "title");
    } else if (c.name === "widgets") out.widgets = file(attr(c, "file"));
    else if (c.name === "widget-defs") out.widgetDefs = file(attr(c, "file"));
    else if (c.name === "panels") {
      for (const p of c.children) if (p.name === "panel") panels.push({ id: attr(p, "id"), title: attr(p, "title"), bind: attr(p, "bind") });
    } else if (c.name === "routes") {
      for (const r of c.children) {
        if (r.name !== "route") continue;
        const one: any = { kind: attr(r, "kind"), view: attr(r, "view") };
        if (attr(r, "id") !== "") one.id = attr(r, "id");
        if (attr(r, "region") !== "") one.region = attr(r, "region");
        if (has(r, "priority")) one.priority = intAttr(r, "priority");
        routes.push(one);
      }
    } else if (c.name === "views") {
      for (const v of c.children) {
        if (v.name !== "view") continue;
        const one: any = { name: attr(v, "name"), layouts: [] as any[] };
        const reads = fields(attr(v, "reads"));
        if (reads.length) one.reads = reads;
        for (const l of v.children) {
          if (l.name !== "layout") continue;
          const alt: any = { requires: fields(attr(l, "requires")) };
          if (attr(l, "file") !== "") alt.file = file(attr(l, "file"));
          else {
            alt.layout = compileLayoutXML({ name: "layout", attrs: l.attrs, children: l.children });
            delete alt.layout.source;
          }
          for (const k of ["kind", "audience", "for"]) if (attr(l, k) !== "") alt[k] = attr(l, k);
          one.layouts.push(alt);
        }
        views.push(one);
      }
    }
  }
  if (subscribe.length) out.subscribe = subscribe;
  if (listen.length) out.listen = listen;
  if (views.length) out.views = views;
  if (panels.length) out.panels = panels;
  if (routes.length) out.routes = routes;
  return out;
}
