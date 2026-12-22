// SPDX-License-Identifier: GPL-3.0-or-later
// layout: Builds complete GMCP+ layouts from the compiled form, and the builder calls they are made of:
// local data, palettes, art with parts and hit regions, package-drawn widgets, slots and actions. The art
// element itself is in mudart.ts.

import { Frame, Grid, Stack, Tabs } from "./containers";
import { Handler, UIEvent, dispatchEvent } from "./core";
import { Computed, data as dataApi } from "./data";
import { Container, Element, nextSeq } from "./element";
import { CairnError } from "./errors";
import { ArtDoc, ArtElement, ArtRead, compiledArt, nativeArt } from "./mudart";
import { abi } from "./host";
import { note, reportDegraded } from "./report";
import { EFFECTS } from "./anim";
import {
  Band, Bar, Button, Console, Editor, Elbow, Gauge, Graph, Image, Input, Joystick, Label, Lights, List, Log, Radar, Scene, Slider, Table, Textport, Toggle, Tree, Viewscreen,
} from "./widgets";
import { batch, flush } from "./core";
import { fnv1a, fromDOM, parseCatalogueXML, parseGmcpXML, parseWidgetDefsXML, parseXML, parseXMLChunked } from "./layoutxml";
import { parse as parseDOM } from "./xml";
import { BASE_FUNCTIONS, filtered, isTemplate, nativeExpr, render, valueText } from "./template";

declare function queueMicrotask(fn: () => void): void;

// ---------------------------------------------------------------------------------------------
// The compiled form (CLayout), as the layout compiler writes it. See docs/layout.md.

/**
 * A value in the compiled form. A plain string is a fixed value. An object is one of `{bind:{pkg,path}}`,
 * `{fn:name}`, `{token:name}`, `{event:path}` (inside actions), or, inside a widget definition,
 * `{prop:name}` and `{row:field}`.
 */
export type CValue = string | { bind?: { pkg: string; path: string }; filters?: string[]; tpl?: (string | { bind: { pkg: string; path: string }; filters?: string[] })[]; fn?: string; token?: string; event?: string; prop?: string; row?: string };

/** An action of the compiled form: what an element does when it raises an event (GMCP+ 3.2.6). */
export interface CAction {
  event: string;
  cmd?: string;
  args?: any;
  set?: string;
  to?: CValue;
  show?: CValue;
  emit?: string;
  sound?: string;
}

/** A node of a compiled screen. `w` is the widget name; `props` hold fixed and bound values. */
export interface CNode {
  w: string;
  id?: string;
  anchor?: string;
  props?: Record<string, CValue>;
  columns?: { key: string; title: string }[];
  on?: CAction[];
  children?: CNode[];
}

/** A clickable group of the art (amendment A4). */
export interface CHit {
  ref: string;
  key?: string;
  value?: string;
  hoverFill?: CValue;
  downScale?: string;
  name?: string;
  on?: CAction[];
}

/** A compiled layout. */
export interface CLayout {
  format: number;
  kind: "layout";
  id: string;
  version?: string;
  source?: string;
  /** The FNV-1a (32 bit, UTF-8 bytes, 8 lower-case hex digits) of the XML this was compiled from. */
  sourceFnv?: string;
  art?: string;
  /** Packages that are local to the client (`UI`, `Nav`, and what scripts publish); the rest are wire data. */
  local?: string[];
  tokens?: Record<string, string>;
  palettes?: { by: { pkg: string; path: string } | null; default: string; sets: Record<string, Record<string, string>>; edge?: string[] };
  parts?: { ref: string; fill?: CValue; stroke?: CValue }[];
  hits?: CHit[];
  animate?: { ref: string; effect: string; when?: CValue; whenIn?: string[]; period?: number; on?: string; for?: number }[];
  transitions?: { ref: string; id?: string; after?: string; on?: string; to?: Record<string, string | number>; from?: Record<string, string | number>; ms?: number; ease?: string; delay?: number; loop?: number; yoyo?: boolean; onFinish?: string }[];
  states?: { ref: string; on: string; set: Record<string, string | number>; ms?: number; ease?: string; delay?: number }[];
  artStates?: { name: string; when: CValue; whenIn?: string[] }[];
  plays?: { animation: string; when: CValue; whenIn?: string[] }[];
  screens: { id: string; title?: string; textport?: string; root: CNode[] }[];
}

/** A package-drawn widget (amendment A5), as the compiler writes it. */
export interface WidgetDef {
  id: string;
  fallback?: string | string[];
  art: string;
  props?: { name: string; default?: string }[];
  parts?: { ref: string; attrs: Record<string, CValue> }[];
  repeats?: { ref: string; rows: CValue; stepX?: number; stepY?: number; parts?: { ref?: string; attrs: Record<string, CValue> }[]; on?: CAction[] }[];
  hits?: CHit[];
}

// ---------------------------------------------------------------------------------------------
// Small helpers.

const isObj = (v: unknown): v is Record<string, any> => v !== null && typeof v === "object" && !Array.isArray(v);
const isBound = (v: unknown): v is Record<string, any> => isObj(v);
const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Reads a dotted path ("warp.factor", "pools.0.name") from a document. @internal */
export function lookup(doc: any, path: string): any {
  if (path === "" || path === undefined) return doc;
  let cur = doc;
  for (const part of String(path).split(".")) {
    if (cur === null || cur === undefined) return undefined;
    if (Array.isArray(cur)) {
      const i = Number(part);
      if (!Number.isInteger(i)) return undefined;
      cur = cur[i];
    } else if (isObj(cur)) cur = cur[part];
    else return undefined;
  }
  return cur;
}

function assign(doc: Record<string, any>, path: string, v: unknown): void {
  const parts = String(path).split(".");
  let cur = doc;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!isObj(cur[parts[i]])) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = v;
}

const truthy = (v: unknown): boolean => v === true || (typeof v === "number" && v !== 0) || (typeof v === "string" && v !== "" && v !== "false" && v !== "0");

/** Rows of an array or an object keyed by id, as {key, value}; an array's key is a row's `name`, else its index. @internal */
export function rowList(v: unknown): { key: string; value: any }[] {
  if (Array.isArray(v)) {
    return v.map((r, i) => ({ key: isObj(r) && typeof r.name === "string" && r.name !== "" ? r.name : String(i), value: r }));
  }
  if (isObj(v)) {
    const keys = Object.keys(v).sort((a, b) => {
      const x = Number(a);
      const y = Number(b);
      if (!Number.isNaN(x) && !Number.isNaN(y)) return x - y;
      return a < b ? -1 : a > b ? 1 : 0;
    });
    return keys.map((k) => ({ key: k, value: v[k] }));
  }
  return [];
}

// ---------------------------------------------------------------------------------------------
// Client-local data (amendment A1): `UI`, `Nav`, and the packages a script publishes.

const localDocs: Record<string, any> = {};
const live = new Set<Layout>();
let refreshQueued = false;

function scheduleRefreshAll(): void {
  if (refreshQueued) return;
  refreshQueued = true;
  queueMicrotask(() => {
    refreshQueued = false;
    for (const l of [...live]) l.refresh();
  });
}

/**
 * Publishes a client-local data package (amendment A1): the document is readable by every layout's
 * bindings as `{bind:{pkg, path}}` and by functions in their `data` snapshot. It is never sent to the game.
 * Every live layout recomputes once, after the current turn.
 *
 * @param pkg The package name. It must not be a package the script subscribes to.
 * @param doc The whole document; it replaces the previous one.
 *
 * @example
 * cairn.layout.publish("View", { hullText: "HULL 92%" });
 */
export function publish(pkg: string, doc: unknown): void {
  const copy = clone(doc);
  localDocs[pkg] = copy;
  dataApi.set(pkg, copy);
  for (const l of live) l._local.add(pkg);
  scheduleRefreshAll();
}

/**
 * The client's UI state, the local package `UI` (amendment A1). `set` is what the `set` action of a
 * layout does.
 */
export const ui = {
  /**
   * Sets a value of the `UI` package and republishes it.
   * @param path A dotted path, such as `cid` or `tab.command`.
   * @param value The value.
   */
  set(path: string, value: unknown): void {
    const doc = isObj(localDocs.UI) ? localDocs.UI : {};
    assign(doc, path, value);
    publish("UI", doc);
  },
  /**
   * Reads a value of the `UI` package.
   * @param path A dotted path.
   * @returns The value, or undefined.
   */
  get(path: string): unknown {
    return lookup(localDocs.UI, path);
  },
  /** Clears the UI state. */
  reset(): void {
    publish("UI", {});
  },
};

// ---------------------------------------------------------------------------------------------
// Palettes (amendment A7).

/**
 * The token sets of a layout, chosen by a bound value, and the colours resolved from them. Static tokens
 * apply under every palette; a palette overrides only the tokens it names. `recolour` is the player's
 * `alert_recolour`: `full` applies the whole set, `edge` only the tokens marked as edge tokens, `off` none.
 */
export class Palette {
  private _key: string;
  private _regs: { apply: (value: string) => void; token: string }[] = [];
  /** The player's `alert_recolour`: `full` applies the whole palette, `edge` only the edge tokens, `off` none. */
  recolour: "full" | "edge" | "off" = "full";

  /**
   * @param spec The compiled `palettes` entry.
   * @param tokens The layout's static tokens.
   */
  constructor(readonly spec: NonNullable<CLayout["palettes"]>, readonly tokens: Record<string, string> = {}) {
    this._key = spec.default;
  }

  /** The name of the palette in force. */
  get key(): string {
    return this._key;
  }

  /** The palettes' names. */
  keys(): string[] {
    return Object.keys(this.spec.sets);
  }

  /**
   * Chooses a palette by name; an unknown name chooses the default.
   * @param key The palette name, such as `red`.
   * @returns True if the colours changed.
   */
  use(key: string): boolean {
    const next = this.spec.sets[key] ? key : this.spec.default;
    if (next === this._key) return false;
    this._key = next;
    return true;
  }

  /** Every token with its colour now. */
  resolved(): Record<string, string> {
    const out: Record<string, string> = { ...this.tokens, ...(this.spec.sets[this.spec.default] || {}) };
    const set = this.spec.sets[this._key] || {};
    if (this.recolour === "full") Object.assign(out, set);
    else if (this.recolour === "edge") for (const t of this.spec.edge || []) if (t in set) out[t] = set[t];
    return out;
  }

  /**
   * The colour of one token now.
   * @param name A token name, such as `color.accent`.
   * @returns The colour, or undefined.
   */
  token(name: string): string | undefined {
    return this.resolved()[name];
  }

  /**
   * Registers something that follows a token: `apply` is called now and whenever the colour changes.
   * @param token The token name.
   * @param apply Called with the colour.
   */
  follow(token: string, apply: (value: string) => void): void {
    this._regs.push({ token, apply });
    const v = this.token(token);
    if (v !== undefined) apply(v);
  }

  /** Re-applies every registration; called after the palette or the mode changes. @internal */
  _apply(): void {
    const r = this.resolved();
    for (const reg of this._regs) if (r[reg.token] !== undefined) reg.apply(r[reg.token]);
  }
}

/**
 * Makes a palette from the compiled `palettes` entry.
 * @param spec `{by, default, sets, edge}`.
 * @param tokens The layout's static tokens.
 * @returns The palette.
 */
export function palette(spec: NonNullable<CLayout["palettes"]>, tokens: Record<string, string> = {}): Palette {
  return new Palette(spec, tokens);
}

// ---------------------------------------------------------------------------------------------
// Art, parts and hit regions (amendments A4, A5, A7).

export { ArtElement };

/** The attributes a part takes (version 1). */
export const PART_ATTRS = ["fill", "stroke", "opacity", "text", "x", "y", "rotate", "scale", "scaleX", "scaleY", "skewX", "skewY",
  "visible", "width", "height"];

/**
 * Makes an art element.
 * @param props `src`, `alt`, and layout hints.
 * @returns The element.
 */
export function art(props: Record<string, any> = {}): ArtElement {
  return new ArtElement(props);
}

/**
 * Makes a hit region on an art element: sugar for `artElement.hit`.
 * @param a The art element.
 * @param ref The group's id.
 * @param opts See {@link ArtElement.hit}.
 * @param handler Called on a hit.
 * @returns A function that removes the region.
 */
export function hit(a: ArtElement, ref: string, opts: { hoverFill?: string; downScale?: string; name?: string; key?: string; value?: string } = {}, handler: Handler = () => undefined): () => void {
  return a.hit(ref, opts, handler);
}

// ---------------------------------------------------------------------------------------------
// Slots and regions (amendment A6).

/**
 * A place in a chrome layout where another layout is drawn (`<slot region>`). `fill` puts a layout's root
 * inside; `clear` empties it.
 */
export class Slot extends Container {
  /** The region this slot shows (`main` unless the layout says otherwise). */
  readonly region: string;
  private _filled: Layout | null = null;

  /**
   * @param props `region` and layout hints.
   */
  constructor(props: Record<string, any> = {}) {
    const { region, ...rest } = props;
    super("slot", "stack", rest);
    this.region = region ? String(region) : "main";
    (this as any)._layout.dir = "col";
  }

  /** The layout drawn in the slot now, or null. */
  get content(): Layout | null {
    return this._filled;
  }

  /**
   * Draws a layout inside the slot, replacing what was there.
   * @param l The layout, or null to empty the slot.
   * @returns This slot.
   */
  fill(l: Layout | null): this {
    this.clear();
    this._filled = l;
    if (l) this.add(l.root);
    return this;
  }
}

/**
 * Makes a slot.
 * @param props `region` and layout hints.
 * @returns The slot.
 */
export function slot(props: Record<string, any> = {}): Slot {
  return new Slot(props);
}

// ---------------------------------------------------------------------------------------------
// Package-drawn widgets (amendment A5).

const defs = new Map<string, WidgetDef>();

/**
 * Registers a package-drawn widget: SVG art with named parts driven by the instance's props, by rows and by
 * functions. A layout node whose widget name is `def.id` is then drawn from it; on a host without art it is
 * drawn as the first of `def.fallback` that cairn can draw.
 *
 * @param def The definition (see docs/layout.md for its fields).
 */
export function defineWidget(def: WidgetDef): void {
  if (!def || typeof def.id !== "string" || def.id === "") throw new CairnError("BAD_WIDGET_DEF", "a widget definition needs an id");
  defs.set(def.id, def);
}

/**
 * The registered widget definitions' ids.
 * @returns The ids, in registration order.
 */
export function widgetDefs(): string[] {
  return [...defs.keys()];
}

// ---------------------------------------------------------------------------------------------
// Building elements from compiled nodes.

type Maker = (p: Record<string, any>, kids: Element[]) => Element;

const NUMBER_PROPS = new Set(["gap", "pad", "size", "weight", "min", "max", "step", "samples", "value", "cols", "range", "scale", "period"]);
const BOOL_PROPS = new Set(["selectable", "enabled", "readonly", "vertical", "follow", "wrap", "visible"]);

const MAKERS: Record<string, Maker> = {
  vbox: (p, k) => Stack({ ...p, dir: "col" }, ...k),
  hbox: (p, k) => Stack({ ...p, dir: "row" }, ...k),
  stack: (p, k) => Stack(p, ...k),
  grid: (p, k) => Grid(p, ...k),
  tabs: (p, k) => Tabs(p, ...k),
  frame: (p, k) => Frame(p, ...k),
  slot: (p) => slot(p),
  label: (p) => Label(p),
  button: (p) => Button(p),
  bar: (p) => Bar(p),
  gauge: (p) => Gauge(p),
  graph: (p) => Graph(p),
  table: (p) => Table(p),
  list: (p) => List(p),
  log: (p) => Log(p),
  slider: (p) => Slider(p) as unknown as Element,
  toggle: (p) => Toggle(p),
  joystick: (p) => Joystick(p) as unknown as Element,
  lights: (p) => Lights(p) as unknown as Element,
  radar: (p) => Radar(p),
  viewscreen: (p) => Viewscreen(p),
  textport: (p) => Textport(p),
  console: (p) => Console(p),
  input: (p) => Input(p),
  tree: (p) => Tree(p),
  editor: (p) => Editor(p),
  elbow: (p) => Elbow(p),
  band: (p) => Band(p),
  image: (p) => Image({ alt: p.id || "image", ...p }),
  scene: (p) => Scene(p),
};

function coerce(prop: string, v: string): any {
  if (NUMBER_PROPS.has(prop) && /^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (BOOL_PROPS.has(prop) && (v === "true" || v === "false")) return v === "true";
  return v;
}

// A widget standing in for another is given what it can use. These are the props each maker takes and, where
// that differs, those that can be bound on what it makes. A host with `abi.strictProps` refuses a whole window
// for one prop a widget lacks, so there nothing else is passed on. A widget not listed gets everything.
// The same tables as cairn-lua's layout.lua.
const names = (s: string): Set<string> => new Set(s.split(" ").filter(Boolean));
const LABEL = "text image align hover click";
const GAUGE = "value max text orientation vertical gradient fill";
const ROWS = "rows items columns selectable sort";
const CONSOLE = "lines wrap max font follow scrollback rows kinds";
const TAKES: Record<string, Set<string>> = {
  label: names(LABEL), button: names("text enabled hold_ms key state"), gauge: names(GAUGE), bar: names(GAUGE + " min"),
  list: names(ROWS), table: names(ROWS), tree: names("nodes items expanded"), input: names("value placeholder secret"),
  console: names(CONSOLE), log: names(CONSOLE), textport: names(CONSOLE), editor: names("value lang language readonly wrap tabsize"),
  image: names("src alt fit animate"), vbox: names(""), hbox: names(""), stack: names(""), grid: names(""), tabs: names("selected"),
  graph: names("samples min max"), slider: names("value min max step"), toggle: names("text value enabled"),
  joystick: names(""), lights: names("names"),
};
const BINDABLE: Record<string, Set<string>> = {
  graph: names("value"), joystick: names(LABEL), lights: names(LABEL), slider: names("value"), toggle: names("text value enabled"),
};
const ANY = names("label tone tip live a11y visible");
const KEPT = names("id layout role");

// Widgets cairn makes of other widgets: what they cannot take is reported here, since it never reaches the host.
const COMPOSITE = names("graph slider joystick lights toggle");
const CONTAINERS = names("vbox hbox stack grid tabs frame");

/**
 * Fits the props, bindings and followed tokens of node `n` to the widget `w` that stands in for it. `def` gives
 * the defaults of a package-drawn widget's props. Changes `props`; returns the bindings and tokens to wire.
 */
function standIn(n: CNode, def: WidgetDef | undefined, w: string, props: Record<string, any>, binds: [string, CValue][], follows: [string, string][]): [[string, CValue][], [string, string][]] {
  const raw: Record<string, any> = n.props || {};
  const defaults = new Set<string>();
  for (const p of def?.props || []) {
    if (p.default !== undefined && raw[p.name] === undefined) {
      defaults.add(p.name);
      props[p.name] = coerce(p.name, String(p.default));
    }
  }
  // A label or a button shows text: without one of its own it shows the value, else the label.
  if ((w === "label" || w === "button") && raw.text === undefined) {
    let from: string | undefined;
    if (raw.value !== undefined) from = "value";
    else if (raw.label !== undefined) from = "label";
    else if (!defaults.has("text")) from = defaults.has("value") ? "value" : defaults.has("label") ? "label" : undefined;
    if (from) {
      if (props[from] !== undefined) props.text = props[from];
      if (from === "value") delete props.value;
      for (const list of [binds, follows] as [string, any][][]) {
        for (let i = list.length - 1; i >= 0; i--) {
          if (list[i][0] !== from) continue;
          if (from === "value") list[i] = ["text", list[i][1]];
          else list.push(["text", list[i][1]]);
        }
      }
    }
  }
  const takes = TAKES[w];
  if (!takes || !(abi as any).strictProps) return [binds, follows];
  const gone = new Set<string>();
  for (const k of Object.keys(props).sort()) {
    if (KEPT.has(k) || ANY.has(k) || takes.has(k)) continue;
    delete props[k];
    if (!defaults.has(k)) gone.add(k);
  }
  const bindable = BINDABLE[w] || takes;
  const fit = <T>(list: [string, T][]): [string, T][] => list.filter(([k]) => {
    if (ANY.has(k) || bindable.has(k)) return true;
    gone.add(k);
    return false;
  });
  const kept: [[string, CValue][], [string, string][]] = [fit(binds), fit(follows)];
  for (const k of [...gone].sort()) note("PROP_DROPPED", `${n.w}.${k}`);
  return kept;
}

/**
 * What a layout needs from the script that loads it.
 *
 * - `data(pkg)`: the current document of a wire package (default: `gnext.data`).
 * - `fns`: the functions the layout names, `fn(data, arg)`.
 * - `send(verb, args)`: sends a command (default: `gnext.send`).
 * - `views`: the other layouts a `show` action or `Layout.show` can draw into a slot, by view name.
 * - `onShow(view)`: called when a view is shown.
 * - `themeState`: when true, a palette change also sets the host theme's named state of that name.
 * - `read(path)`: reads the layout's art files (default: the host reads them by path).
 */
export interface LayoutOptions {
  data?: (pkg: string) => any;
  fns?: Record<string, (data: any, arg?: any) => any>;
  send?: (verb: string, args: any) => void;
  views?: Record<string, CLayout | { layout: CLayout; fns?: LayoutOptions["fns"] }>;
  /** Plays the cue of a `sound` action; without it the action does nothing. */
  sound?: (cue: string) => void;
  onShow?: (view: string) => void;
  /** Packages the layout's functions read that no binding names; `watch` refreshes the layout when they change. */
  reads?: string[];
  themeState?: boolean;
  recolour?: "full" | "edge" | "off";
  /** Reads a file of the package, for compiled art; by default the host reads it by its path. */
  read?: ArtRead;
  /** @internal */
  _inSlot?: boolean;
}

function defaultSend(verb: string, args: any): void {
  const g = (globalThis as any).gnext;
  if (g && typeof g.send === "function") g.send(verb, args);
  else abi.log("warn", `cairn.layout: no sender for command ${verb}`);
}

/**
 * A loaded layout: the element tree built from a compiled layout, with its bindings, actions, palette, art
 * and widgets live. Call `refresh` after data changes (or let `watch` do it).
 */
export class Layout {
  /** The layout's id. */
  readonly id: string;
  /** The root element; add it to a window or a slot with `mount`. */
  readonly root: Container;
  /** The packages the layout reads. */
  readonly reads: string[];
  /** Where the compiled layout came from: the host's parser, a compiled file, or script parsing of the XML. */
  source: "native" | "compiled" | "parsed" = "compiled";
  /** @internal */
  _local = new Set<string>();
  private _spec: CLayout;
  private _opts: LayoutOptions;
  private _byId = new Map<string, Element>();
  private _fnNodes = new Set<string>();
  private _fnLast = new Map<string, string>();
  private _tplNodes = new Map<string, any>();
  private _ids = new Set<string>();
  private _palette: Palette | null = null;
  private _artEl: ArtElement | null = null;
  private _instances: DefInstance[] = [];
  private _shows: { el: Element; when: CValue; last?: boolean }[] = [];
  private _artDocs = new Map<string, ArtDoc | undefined>();
  private _anims = new Map<string, { when: CValue; on?: string; whenIn?: string[]; effect: string; period?: number; target: string; stop: (() => void) | null }>();
  private _slots: Slot[] = [];
  private _parent: Layout | null = null;
  private _artOn = new Map<string, boolean>();
  private _children = new Map<string, Layout>();
  private _shown: string | null = null;
  private _hitTokens: { ref: string; hit: CHit }[] = [];
  private _partTokens: { ref: string; attr: string; token: string }[] = [];
  private _partsLast = new Map<string, string>();
  private _mounted = false;
  private _dead = false;
  private _paletteApplied = false;

  /** @internal Use `layout.load`. */
  constructor(spec: CLayout, opts: LayoutOptions) {
    if (!spec || spec.kind !== "layout" || !Array.isArray(spec.screens)) {
      throw new CairnError("BAD_LAYOUT", "cairn.layout.load needs a compiled layout");
    }
    this._spec = spec;
    this._opts = opts;
    this.id = spec.id || `layout${nextSeq()}`;
    if (!spec.id) note("LAYOUT_NO_ID", "layout");
    for (const p of spec.local || []) this._local.add(p);
    this._local.add("UI");
    this._local.add("Nav");
    for (const p of Object.keys(localDocs)) this._local.add(p);
    const reads = new Set<string>();
    scan(spec, reads);
    this.reads = [...reads];
    if (spec.palettes) {
      this._palette = new Palette(spec.palettes, spec.tokens || {});
      if (opts.recolour) this._palette.recolour = opts.recolour;
    }
    const screen = spec.screens[0] || { id: "", root: [] };
    if (!spec.screens[0]) note("LAYOUT_NO_SCREEN", this.id);
    screen.root = screen.root || []; // older compiled forms wrote an empty root as null
    const rootId = this.id;
    this._ids.add(rootId);
    if (spec.art) {
      const a = new ArtElement({ id: rootId, src: spec.art, alt: this.id, read: opts.read });
      this._artEl = a;
      this.root = a;
      for (let i = 0; i < screen.root.length; i++) {
        const el = this._build(screen.root[i], String(i), "col", true);
        if (el) a.add(el);
      }
    } else {
      const root = Stack({ id: rootId, dir: "col" });
      this.root = root;
      for (let i = 0; i < screen.root.length; i++) {
        const el = this._build(screen.root[i], String(i), "col", false);
        if (el) root.add(el);
      }
    }
    this._byId.set(rootId, this.root);
    // WaypointMU draws a tone in the colour of its theme: the layout's own colours for the tones are given to
    // its subtree, so that a toned button is the colour the design names.
    if ((abi as any).strictProps) {
      const tones: Record<string, string> = {};
      for (const name of ["color.accent", "color.ok", "color.warn", "color.alert"]) {
        const v = (spec.tokens as any)?.[name];
        if (typeof v === "string") tones[name] = v;
      }
      if (Object.keys(tones).length) this.root.set({ style: tones });
    }
    this._wireArt();
    live.add(this);
    this.refresh();
  }

  // --- reading values ---

  /** The document of a package: local ones from this module, the rest from the host. */
  private _doc(pkg: string): any {
    if (this._local.has(pkg) || pkg in localDocs) return localDocs[pkg];
    if (this._opts.data) return this._opts.data(pkg);
    const g = (globalThis as any).gnext;
    // The engine throws here when the world has no GNext: there is then no data, and the layout still loads.
    try {
      return g && typeof g.data === "function" ? g.data(pkg) : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * The snapshot a function receives: `data[pkg]` is the current document of any package, local or wire. The
   * packages the layout names are listed up front; any other package is read when the function asks for it.
   */
  snapshot(): Record<string, any> {
    const known: Record<string, any> = {};
    for (const p of this.reads) known[p] = this._doc(p);
    for (const p of Object.keys(localDocs)) known[p] = localDocs[p];
    for (const p of this._opts.reads || []) known[p] = this._doc(p);
    return new Proxy(known, { get: (t, k) => (typeof k === "string" ? (k in t ? t[k] : this._doc(k)) : undefined) });
  }

  /**
   * Resolves a compiled value now.
   * @param v The value.
   * @param ctx `{event, prop, row, key, index}`; the event of an action, or a widget part's context.
   * @returns The value.
   */
  resolve(v: CValue | undefined, ctx: { event?: any; prop?: any; row?: any; key?: any; index?: number; ref?: string } = {}): any {
    if (!isBound(v)) return v;
    if (isTemplate(v)) return render(v, (pkg, path) => lookup(this._doc(pkg), path));
    if (v.bind) return lookup(this._doc(v.bind.pkg), v.bind.path);
    if (v.fn !== undefined) {
      const fn = this._opts.fns?.[v.fn];
      if (!fn) return undefined;
      return fn(this.snapshot(), ctx.event !== undefined ? ctx.event : ctx);
    }
    if (v.token !== undefined) return this._palette?.token(v.token);
    if (v.event !== undefined) return lookup(ctx.event, v.event);
    let raw: any;
    if (v.prop !== undefined) raw = lookup(ctx.prop, v.prop);
    else if (v.row !== undefined) raw = v.row === "$key" ? ctx.key : lookup(ctx.row, v.row);
    if (v.filters && (v.prop !== undefined || v.row !== undefined)) return filtered(raw, v.filters);
    return raw;
  }

  private _resolveArgs(args: any, event: any): any {
    if (isBound(args) && (args.fn !== undefined || args.bind || args.tpl || args.event !== undefined || args.token !== undefined)) return this.resolve(args, { event });
    if (Array.isArray(args)) return args.map((a) => this._resolveArgs(a, event));
    if (isObj(args)) {
      const out: Record<string, any> = {};
      for (const k of Object.keys(args)) out[k] = this._resolveArgs(args[k], event);
      return out;
    }
    return args;
  }

  // --- building ---

  /** The id of a node: its own id inside this layout, or its path. */
  private _nid(n: CNode, path: string): string {
    return `${this.id}:${n.id !== undefined && n.id !== "" ? n.id : path}`;
  }

  private _build(n: CNode, path: string, parentDir: "row" | "col", onArt: boolean): Element | null {
    let id = this._nid(n, path);
    if (this._ids.has(id)) {
      note("DUPLICATE_ID", id);
      id = `${id}~${path}`;
    }
    this._ids.add(id);
    let props: Record<string, any> = { id };
    const layout: Record<string, any> = {};
    let binds: [string, CValue][] = [];
    let follows: [string, string][] = [];
    const raw = n.props || {};
    let fallback: string[] = [];
    for (const k of Object.keys(raw)) {
      const v = raw[k];
      if (k === "fallback") {
        if (typeof v === "string") fallback = v.split(/\s+/).filter(Boolean);
        continue;
      }
      if (isBound(v)) {
        if (v.bind || v.tpl || v.fn !== undefined) binds.push([k, v]);
        else if (v.token !== undefined) follows.push([k, v.token]);
        continue;
      }
      const val = coerce(k, String(v));
      switch (k) {
        case "weight":
          layout.grow = val;
          break;
        case "size":
          layout.size = parentDir === "row" ? { w: unit(val) } : { h: unit(val) };
          break;
        case "gap":
        case "pad":
          layout[k] = unit(val);
          break;
        case "style":
          props.role = val;
          break;
        case "show-if":
          binds.push(["visible", val as any]);
          break;
        default:
          props[k] = val;
      }
    }
    // `show-if` with a fixed value hides or shows the node outright.
    if (typeof raw["show-if"] === "string") {
      const idx = binds.findIndex(([k]) => k === "visible");
      if (idx >= 0) binds.splice(idx, 1);
      if (!truthy(raw["show-if"])) props.visible = false;
    }
    if (isBound(raw["show-if"])) {
      const v = raw["show-if"] as any;
      if (v.bind || v.tpl || v.fn !== undefined) binds.push(["visible", v]);
    }
    // WaypointMU has no property a bound `show-if` could bind: there `refresh` shows and hides the node.
    let shows: CValue | undefined;
    if ((abi as any).strictProps) {
      if (isBound(raw["show-if"])) {
        shows = raw["show-if"];
        binds = binds.filter(([k]) => k !== "show-if" && k !== "visible");
      }
      for (const list of [binds, follows] as [string, any][][]) for (const b of list) if (b[0] === "style") b[0] = "role";
    }
    if (n.anchor) layout.anchor = n.anchor;
    if (Object.keys(layout).length) props.layout = layout;
    if (n.columns) props.columns = n.columns.map((c) => ({ ...c }));

    const dir: "row" | "col" = n.w === "hbox" ? "row" : "col";
    const def = defs.get(n.w);
    let el: Element | null = null;
    let kids: Element[] = [];
    let doc: ArtDoc | undefined;
    if (def && !nativeArt()) {
      if (!this._artDocs.has(def.art)) this._artDocs.set(def.art, compiledArt(def.art, this._opts.read));
      doc = this._artDocs.get(def.art);
    }
    let art: Element | null = null;
    let own = id;
    if (def && (nativeArt() || doc)) {
      // A package-drawn widget is an art element; its props are read by the layout (DefInstance), not sent to the host.
      art = this._buildDefInstance(def, n, { id, ...(props.layout ? { layout: props.layout } : {}), ...(props.visible === false ? { visible: false } : {}) }, doc);
    }
    // In a terminal the fallback widget is made too, inside the drawing: the host draws it when no grid fits.
    const both = art !== null && doc !== undefined && !(abi as any).canvas;
    if (art && !both) {
      el = art;
      for (let i = binds.length - 1; i >= 0; i--) if (binds[i][0] !== "visible") binds.splice(i, 1);
      follows.length = 0;
    } else {
      if (both) {
        own = `${id}:fallback`;
        props.id = own;
        delete props.layout;
      }
      const names = def ? fallbackNames(def.fallback) : [n.w, ...fallback];
      if (def && !both) reportDegraded("widget", def.id, "unsupported_widget");
      let w = names.find((x) => MAKERS[x]);
      const children = n.children || [];
      // An unknown widget that holds others is a column of them, where the host would refuse them in a label.
      const box = !w && Boolean((abi as any).strictProps) && children.length > 0;
      if (box) {
        reportDegraded("widget", n.w, "unsupported_widget");
        w = "vbox";
        props = { id, ...(props.layout ? { layout: props.layout } : {}), ...(props.visible === false ? { visible: false } : {}) };
        binds = [];
        follows = [];
      }
      if ((abi as any).strictProps && children.length > 0 && !(w && CONTAINERS.has(w))) note("CHILDREN_DROPPED", n.w);
      if (!w) {
        reportDegraded("widget", n.w, "unsupported_widget");
        const lp: Record<string, any> = { id: own };
        for (const p of def?.props || []) if ((p.name === "text" || p.name === "label") && p.default !== undefined) lp.text ??= p.default;
        if (typeof raw.label === "string") lp.text = raw.label;
        else if (typeof raw.text === "string") lp.text = raw.text;
        [binds, follows] = standIn(n, undefined, "label", lp, binds, follows);
        lp.text ??= n.w;
        el = MAKERS.label(lp, []);
      } else {
        if (w !== n.w && !def && !box) reportDegraded("widget", n.w, "unsupported_widget");
        if (CONTAINERS.has(w)) {
          const d = w === "hbox" ? "row" : "col";
          kids = (n.children || []).map((c, i) => this._build(c, `${path}.${i}`, d, onArt)).filter(Boolean) as Element[];
        }
        if (!box && (def || w !== n.w || ((abi as any).strictProps && COMPOSITE.has(w)))) [binds, follows] = standIn(n, def, w, props, binds, follows);
        el = this._make(n, w, props, kids, binds);
        if (w === "slot") this._slots.push(el as Slot);
      }
      // children of a node that is not a container are dropped (the compiler only nests containers).
    }
    if (both) {
      if (el) {
        if ((abi as any).strictProps) el._as = n.w;
        // what is bound feeds the fallback; only whether it shows is the drawing's. Its events reach the drawing.
        for (const [k, v] of binds) if (k !== "visible") this._bindProp(el, own, k, v);
        for (const [k, t] of follows) this._followToken(el, k, t);
        (art as ArtElement).add(el);
        binds = binds.filter(([k]) => k === "visible");
        follows = [];
      }
      el = art;
    }
    if (!el) return null;
    if ((abi as any).strictProps) el._as = n.w;
    if (shows !== undefined) this._shows.push({ el, when: shows });
    this._byId.set(id, el);
    for (const [k, v] of binds) this._bindProp(el, id, k, v);
    for (const [k, t] of follows) this._followToken(el, k, t);
    if (n.on && n.on.length) this._wireActions(el, n.on);
    return el;
  }

  /**
   * Makes the widget `w` for node `n`. On a strict host what cairn itself would refuse is left out, and a widget
   * that still cannot be made is a label.
   */
  private _make(n: CNode, w: string, props: Record<string, any>, kids: Element[], binds: [string, CValue][]): Element {
    if (!(abi as any).strictProps) {
      try {
        return MAKERS[w](props, kids);
      } catch (e) {
        note("NODE_FAILED", n.w);
        abi.log("error", `cairn.layout: ${n.w}: ${String((e as any)?.message ?? e)}`);
        return Label({ id: props.id, layout: props.layout, text: n.w });
      }
    }
    if ((w === "gauge" || w === "bar") && props.orientation !== undefined && props.orientation !== "horizontal" && props.orientation !== "vertical") {
      note("VALUE_DROPPED", `${n.w}.orientation`);
      delete props.orientation;
    }
    // GMCP+ 3.2.4 gives a log its rows; the host has a widget for that, and its console has none.
    if ((w === "log" || w === "console") && (props.rows !== undefined || binds.some(([k]) => k === "rows"))) {
      const el = new Element("log", "log", { id: props.id });
      el._as = n.w;
      const { id: _id, ...rest } = props;
      return el.set(rest);
    }
    try {
      return MAKERS[w](props, kids);
    } catch (e) {
      note("NODE_FAILED", n.w);
      abi.log("error", `cairn.layout: ${n.w}: ${String((e as any)?.message ?? e)}`);
      return Label({ id: props.id, layout: props.layout, text: n.w });
    }
  }

  private _bindProp(el: Element, id: string, prop: string, v: CValue): void {
    if (!isBound(v)) return;
    if (isTemplate(v)) {
      this._bindTemplate(el, id, prop, v);
    } else if (v.bind) {
      el.bind(prop, this._source(v.bind.pkg, v.bind.path));
    } else if (v.fn !== undefined) {
      this._fnNodes.add(v.fn);
      el.bind(prop, `data:${fnPath(this.id, v.fn)}`);
    }
  }

  /**
   * A filtered binding or a template (amendment A11). Native when the host's expression language has what it
   * needs: one `computed` expression over the bound sources, evaluated by the host with no script. Otherwise it
   * degrades: the value is computed in script on every refresh, like a `{fn}`, and reported once.
   */
  private _bindTemplate(el: Element, id: string, prop: string, v: any): void {
    const native = nativeExpr(v, abi.expr ? abi.expr.functions : BASE_FUNCTIONS, (pkg, path) => this._source(pkg, path));
    if (native) {
      el.bind(prop, new Computed(native.expr, native.vars));
      return;
    }
    // `map` is not part of any host's expression language: computing it here is not a degradation.
    const mapped = (v.tpl || [v]).some((p: any) => typeof p === "object" && (p.filters || []).some((f: string) => f.startsWith("map:")));
    if (!mapped) reportDegraded("feature", "template", "not_implemented");
    const name = `_t${this._tplNodes.size}`;
    this._tplNodes.set(name, v);
    el.bind(prop, `data:${fnPath(this.id, name)}`);
    void id;
  }

  private _source(pkg: string, path: string): string {
    const local = this._local.has(pkg) || pkg in localDocs;
    return `${local ? "data" : "gmcp"}:${pkg}${path ? "." + path : ""}`;
  }

  private _followToken(el: Element, prop: string, token: string): void {
    if (!this._palette) return;
    this._palette.follow(token, (value) => el.set({ [prop]: value }));
  }

  // --- art: parts, hits and animations ---

  private _wireArt(): void {
    const a = this._artEl;
    const spec = this._spec;
    if (!a) {
      if (spec.parts?.length || spec.hits?.length || spec.animate?.length) {
        reportDegraded("feature", "art", "not_implemented");
      }
      this._wireAnimations(null);
      return;
    }
    for (const p of spec.parts || []) {
      for (const attr of ["fill", "stroke"] as const) {
        const v = p[attr];
        if (v === undefined) continue;
        if (isBound(v) && v.token !== undefined) this._partTokens.push({ ref: p.ref, attr, token: v.token });
        else if (isBound(v)) this._partTokens.push({ ref: p.ref, attr, token: "" }), this._partsLast.delete(p.ref);
        else a.part(p.ref, { [attr]: v });
      }
    }
    for (const h of spec.hits || []) {
      this._hitTokens.push({ ref: h.ref, hit: h });
      this._registerHit(a, h);
    }
    this._wireAnimations(a);
  }

  private _registerHit(a: ArtElement, h: CHit): void {
    const opts: any = {};
    const hover = isBound(h.hoverFill) ? this.resolve(h.hoverFill) : h.hoverFill;
    if (hover !== undefined) opts.hoverFill = hover;
    if (h.downScale !== undefined) opts.downScale = h.downScale;
    if (h.name !== undefined) opts.name = h.name;
    if (h.key !== undefined) opts.key = h.key;
    if (h.value !== undefined) opts.value = h.value;
    a.hit(h.ref, opts, (e: UIEvent) => {
      const v = (e.value || {}) as any;
      const ev = { key: v.key ?? h.value ?? h.ref, id: h.ref, value: v.value, x: v.x, y: v.y };
      this._runActions(h.on || [], ev, null);
    });
  }

  private _wireAnimations(a: ArtElement | null): void {
    for (const an of this._spec.animate || []) {
      const key = `${an.ref}|${an.effect}`;
      const nodeId = `${this.id}:${an.ref}`;
      this._anims.set(key, { when: an.when as CValue, on: an.on, whenIn: an.whenIn, effect: an.effect, period: an.period, target: this._byId.has(nodeId) ? nodeId : "", stop: null });
    }
    void a;
  }

  // --- widget definitions ---

  private _buildDefInstance(def: WidgetDef, n: CNode, props: Record<string, any>, doc?: ArtDoc): Element {
    const { src: _s, ...rest } = props;
    void _s;
    const el = new ArtElement({ ...rest, src: def.art, alt: def.id, doc });
    const inst = new DefInstance(this, def, n, el);
    this._instances.push(inst);
    for (const h of def.hits || []) {
      const opts: any = { hoverFill: isBound(h.hoverFill) ? this.resolve(h.hoverFill) : h.hoverFill, downScale: h.downScale, key: h.key, name: h.name, value: h.value };
      for (const k of Object.keys(opts)) if (opts[k] === undefined) delete opts[k];
      el.hit(h.ref, opts, (e: UIEvent) => {
        const v = (e.value || {}) as any;
        const ev = { key: v.key ?? h.value ?? h.ref, id: h.ref, value: v.value, x: v.x, y: v.y };
        for (const a of h.on || []) {
          if (a.emit) this._emitOn(el, a.emit, ev);
          else this._runActions([a], ev, el);
        }
      });
    }
    return el;
  }

  /** Raises an event on an element, as the host would; its actions and listeners run. @internal */
  _emitOn(el: Element, name: string, ev: { key?: any; value?: any; id?: string; x?: number; y?: number }): void {
    const evt: any = { type: name, target: el, value: ev.value, key: ev.key, item: ev.value, x: ev.x, y: ev.y, stopPropagation() {} };
    dispatchEvent(el, evt);
  }

  // --- actions (3.2.6, amendments A2 and A3) ---

  private _wireActions(el: Element, actions: CAction[]): void {
    const byEvent = new Map<string, CAction[]>();
    for (const a of actions) {
      const l = byEvent.get(a.event) || [];
      l.push(a);
      byEvent.set(a.event, l);
    }
    for (const [event, list] of byEvent) {
      el.on(event, (e: UIEvent) => {
        if (e.target !== el && (e as any).key === undefined && event !== "click") return;
        this._runActions(list, eventOf(e, el), el);
      });
    }
  }

  private _runActions(list: CAction[], ev: any, use: Element | null): void {
    for (const a of list) {
      if (a.emit !== undefined) {
        if (use) this._emitOn(use, a.emit, ev);
        continue;
      }
      if (a.sound !== undefined) {
        if (this._opts.sound) this._opts.sound(a.sound);
        else reportDegraded("feature", "sound", "not_implemented");
        continue;
      }
      if (a.show !== undefined) {
        this.show(String(this.resolve(a.show, { event: ev })));
        continue;
      }
      if (a.set !== undefined) {
        const path = a.set.includes(":") ? a.set.slice(a.set.indexOf(":") + 1) : a.set.replace(/^ui\./, "");
        ui.set(path, this.resolve(a.to, { event: ev }));
        continue;
      }
      if (a.cmd !== undefined) {
        const args = a.args === undefined ? {} : this._resolveArgs(a.args, ev);
        (this._opts.send || defaultSend)(a.cmd, args);
      }
    }
  }

  /**
   * Runs an element's event programmatically: the same path a host event takes. For scripts, tests, and a
   * keyboard fallback on a host without hit regions.
   *
   * @param node The node's id as written in the layout (`hull`), or its path (`0.1`).
   * @param name The event name.
   * @param payload `{key, value, x, y}`.
   */
  event(node: string, name: string, payload: { key?: any; value?: any; x?: number; y?: number } = {}): void {
    const el = this._byId.get(`${this.id}:${node}`) || this._byId.get(node);
    if (!el) return;
    this._emitOn(el, name, { ...payload, id: el.id });
  }

  /**
   * Finds an element of the layout by the id written in the layout.
   * @param id The node id.
   * @returns The element, or undefined.
   */
  element(id: string): Element | undefined {
    return this._byId.get(`${this.id}:${id}`) || this._byId.get(id);
  }

  // --- the recompute ---

  /**
   * Recomputes everything that depends on data: the palette, colours that follow tokens, the values of
   * `{fn}` bindings, package-drawn widgets and effects. It runs once per call; script data changes should call it
   * once per turn (`watch` does). Values are written only when they changed.
   *
   * @returns This layout.
   */
  refresh(): this {
    if (this._dead) return this;
    const snap = this.snapshot();
    // 1. the palette
    const pal = this._palette;
    if (pal) {
      const by = this._spec.palettes?.by;
      const key = by ? lookup(this._doc(by.pkg), by.path) : undefined;
      const changed = pal.use(key === undefined || key === null ? pal.spec.default : String(key));
      if (changed || !this._paletteApplied) {
        this._paletteApplied = true;
        pal._apply();
        this._applyPartTokens();
        if (this._opts.themeState && abi.wm.theme.state) {
          try {
            abi.wm.theme.state(pal.key);
          } catch {
            note("THEME_STATE_DROPPED", pal.key);
          }
        }
        const a = this._artEl;
        if (a) for (const h of this._hitTokens) if (isBound(h.hit.hoverFill)) this._registerHit(a, h.hit);
      }
    }
    // 2. derived values of {fn} bindings
    for (const name of this._fnNodes) {
      const fn = this._opts.fns?.[name];
      if (!fn) continue;
      let v: any;
      try {
        v = fn(snap);
      } catch (e) {
        abi.log("error", `cairn.layout: ${name}: ${String(e)}`);
        continue;
      }
      const j = JSON.stringify(v === undefined ? null : v);
      if (this._fnLast.get(name) !== j) {
        this._fnLast.set(name, j);
        dataApi.set(fnPath(this.id, name), v === undefined ? null : v);
      }
    }
    // 2b. templates the host cannot evaluate natively (A11 degrade path)
    for (const [name, tv] of this._tplNodes) {
      let text = render(tv, (pkg, path) => lookup(this._doc(pkg), path));
      if (text.startsWith("@color.") && this._palette) text = String(this._palette.token(text.slice(1)) ?? text);
      if (this._fnLast.get(name) !== text) {
        this._fnLast.set(name, text);
        dataApi.set(fnPath(this.id, name), text);
      }
    }
    // 2c. bound show-if on a host that cannot bind visibility
    for (const sh of this._shows) {
      const on = truthy(this.resolve(sh.when));
      if (sh.last === on) continue;
      sh.last = on;
      sh.el.set({ visible: on });
    }
    // 3. package-drawn widgets
    for (const inst of this._instances) inst.update();
    // 4. effects, and the drawing's states and animations
    this._runAnimations();
    this._runArt();
    // 5. slots keep their content current
    for (const c of this._children.values()) c.refresh();
    return this;
  }

  private _applyPartTokens(): void {
    const a = this._artEl;
    if (!a || !this._palette) return;
    for (const pt of this._partTokens) {
      if (pt.token === "") continue;
      const value = this._palette.token(pt.token);
      if (value === undefined) continue;
      const k = `${pt.ref}|${pt.attr}`;
      if (this._partsLast.get(k) === value) continue;
      this._partsLast.set(k, value);
      a.part(pt.ref, { [pt.attr]: value });
    }
  }

  private _runAnimations(): void {
    const a = this._artEl;
    for (const [key, an] of this._anims) {
      // one with a trigger and no condition is a one-shot, not run here
      const on = an.when === undefined ? an.on === undefined : holds(this.resolve(an.when), an.whenIn);
      // An element not yet on screen is not there for the host to animate: `mount` runs this again.
      const waits = !!an.target && abi.anim.available && !this._byId.get(an.target)!._tree;
      if (on && an.stop === null && !waits) {
        const ref = key.split("|")[0];
        if (!(EFFECTS as readonly string[]).includes(an.effect)) {
          note("EFFECT_UNKNOWN", String(an.effect));
          an.stop = () => undefined;
        } else if (an.target) {
          const el = this._byId.get(an.target)!;
          const h = el.effect(an.effect, { period: an.period });
          an.stop = () => h.stop?.();
        } else if (a) {
          an.stop = a.groupEffect(ref, an.effect, { period: an.period });
        } else {
          note("EFFECT_NO_TARGET", ref);
          an.stop = () => undefined;
        }
      } else if (!on && an.stop !== null) {
        an.stop();
        an.stop = null;
      }
    }
  }

  /**
   * Subscribes the layout to a script's data events: every package the layout reads, and every local one,
   * refreshes it. Returns a function that removes the subscriptions.
   *
   * @param g The script's `gnext` object (`gnext.on("data", pkg, fn)`, `gnext.off`).
   * @returns Stops watching.
   */
  watch(g: { on: (kind: string, pkg: string, fn: (...a: any[]) => void) => any; off?: (h: any) => void }): () => void {
    const handles: any[] = [];
    let queued = false;
    const kick = () => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        this.refresh();
      });
    };
    const all = new Set([...this.reads, ...(this._opts.reads || [])]);
    for (const p of all) {
      if (this._local.has(p)) continue;
      try {
        handles.push(g.on("data", p, kick));
      } catch {
        // the world has no GNext: nothing to watch
      }
    }
    return () => handles.forEach((h) => g.off && g.off(h));
  }

  // <art-state> and <play> (A13): the drawing's own state is set, and its animation runs, while the condition holds.
  private _runArt(): void {
    const spec = this._spec;
    const a: any = this._artEl;
    if (!spec.artStates && !spec.plays) return;
    if (!a || !a.compiled) {
      reportDegraded("feature", "art states", "not_implemented");
      return;
    }
    const turn = (key: string, on: boolean, set: (on: boolean) => void): void => {
      if (on === (this._artOn.get(key) || false)) return;
      this._artOn.set(key, on);
      set(on);
    };
    for (const st of spec.artStates || []) turn("s" + st.name, holds(this.resolve(st.when), st.whenIn), (on) => a.setState(st.name, on));
    for (const p of spec.plays || []) turn("p" + p.animation, holds(this.resolve(p.when), p.whenIn), (on) => (on ? a.play(p.animation) : a.stop(p.animation)));
  }

  /**
   * Transitions on `show` run when the layout is mounted. Other triggers and `<state>` are not run: the node
   * keeps the look it has, and each is reported once (3.2.17, a client that does not claim `animation`).
   */
  private _runTransitions(): void {
    const spec = this._spec;
    const a: any = this._artEl;
    if (spec.states) reportDegraded("feature", "state", "not_implemented");
    for (const t of spec.transitions || []) {
      const el: any = this._byId.get(`${this.id}:${t.ref}`);
      let ok = (t.on || "show").split("|").includes("show") && !!(el || (a && a.compiled));
      if (ok) {
        const slot = (k: string): string => (el ? k : TWEEN_SLOT[k] || k);
        const to: Record<string, any> = {};
        const from: Record<string, any> = {};
        for (const [k, v] of Object.entries(t.to || {})) to[slot(k)] = v;
        for (const [k, v] of Object.entries(t.from || {})) {
          from[slot(k)] = v;
          // with no `to`, it ends where the drawing has it
          if (to[slot(k)] === undefined && !el && RESTING[slot(k)] !== undefined) to[slot(k)] = RESTING[slot(k)];
        }
        const opts = { ms: t.ms ?? 200, ease: t.ease || "outCubic", delay: t.delay || 0, loop: t.loop || 0, yoyo: t.yoyo };
        try {
          if (Object.keys(from).length) el ? el.set(from) : a.part(t.ref, from);
          if (Object.keys(to).length) el ? el.animate(to, opts) : a.target(t.ref).animate(to, opts);
        } catch {
          ok = false;
        }
      }
      if (!ok) reportDegraded("feature", `transition ${t.on || "show"}`, "not_implemented");
    }
  }

  // --- views and slots (A6) ---

  /**
   * Shows another view (3.2.6): in the region of this layout's slot when it has one (`main` if one of its slots
   * is for `main`, else its first slot's region); else, for a layout drawn in a slot, in that slot's region;
   * else `onShow` alone is told, and the host of the layout replaces what it shows. The view is a layout of
   * `opts.views`; it is loaded once and kept. `Nav:views` is republished with the view marked active.
   *
   * @param view The view's name.
   * @returns This layout.
   */
  show(view: string): this {
    if (!this._slots.length && this._parent) {
      this._parent.show(view);
      return this;
    }
    const entry = this._opts.views?.[view];
    this._shown = view;
    if (entry && this._slots.length) {
      const region = this._slots.some((s) => s.region === "main") ? "main" : this._slots[0].region;
      let child = this._children.get(view);
      if (!child) {
        const spec = "layout" in entry && (entry as any).layout ? (entry as any).layout : (entry as CLayout);
        const fns = "layout" in entry && (entry as any).layout ? (entry as any).fns : undefined;
        child = new Layout(spec, { ...this._opts, fns: fns || this._opts.fns, _inSlot: true });
        child._parent = this;
        this._children.set(view, child);
      }
      for (const s of this._slots) if (s.region === region) s.fill(child);
      child.refresh();
      child._runTransitions();
    }
    if (this._opts.views) {
      // A view's title is the title of its screen, or its name.
      const title = (name: string): string => {
        const e: any = this._opts.views![name];
        return (e && (e.layout || e).screens?.[0]?.title) || name.charAt(0).toUpperCase() + name.slice(1);
      };
      const nav: Record<string, any> = { views: Object.keys(this._opts.views).map((name) => ({ name, title: title(name), active: name === view })) };
      if (view in this._opts.views) nav.active = { name: view, title: title(view) };
      publish("Nav", nav);
    }
    if (this._opts.onShow) this._opts.onShow(view);
    return this;
  }

  /** The view shown in the slot now, or null. */
  get shown(): string | null {
    return this._shown;
  }

  /**
   * The name of the palette in force, or null if the layout has none.
   * @returns The palette's name.
   */
  palette(): string | null {
    return this._palette ? this._palette.key : null;
  }

  /** The layout's palette object, or null. */
  get palettes(): Palette | null {
    return this._palette;
  }

  /**
   * Adds the layout's root to a container (a window or a slot).
   * @param target The container.
   * @returns This layout.
   *
   * A layout whose screen says `textport="none"` that is not in a slot is mounted all the same and
   * `TEXTPORT_NONE` is reported: a screen is never refused, and the client supplies the player's text pane.
   */
  mount(target: Container): this {
    if (this._spec.screens[0]?.textport === "none" && !this._opts._inSlot && !(target instanceof Slot)) note("TEXTPORT_NONE", this.id);
    target.add(this.root);
    this._mounted = true;
    flush();
    this._runAnimations();
    this._runTransitions();
    return this;
  }

  /**
   * Removes the layout's root from its container.
   * @returns This layout.
   */
  unmount(): this {
    if (this.root.parent) this.root.parent.remove(this.root);
    this._mounted = false;
    return this;
  }

  /** Stops effects, removes the root and forgets the layout. */
  destroy(): void {
    this._dead = true;
    for (const an of this._anims.values()) if (an.stop) an.stop();
    for (const c of this._children.values()) c.destroy();
    this.root.dispose();
    live.delete(this);
  }
}

/** A widget definition in use: it recomputes its parts and rows from the instance's props and data. */
class DefInstance {
  private _last = new Map<string, string>();
  constructor(private layout: Layout, private def: WidgetDef, private node: CNode, private el: ArtElement) {}

  private _props(): Record<string, any> {
    const out: Record<string, any> = {};
    for (const p of this.def.props || []) out[p.name] = p.default;
    const raw = this.node.props || {};
    for (const k of Object.keys(raw)) out[k] = this.layout.resolve(raw[k] as CValue);
    return out;
  }

  private _attrs(m: Record<string, CValue>, ctx: any): Record<string, any> {
    const out: Record<string, any> = {};
    for (const k of Object.keys(m)) {
      let v = this.layout.resolve(m[k], ctx);
      if (typeof v === "string" && v.startsWith("@")) v = this.layout.resolve({ token: v.slice(1) }) ?? v;
      if (v !== undefined && v !== null) out[k] = v;
    }
    return out;
  }

  update(): void {
    const prop = this._props();
    for (const p of this.def.parts || []) {
      const attrs = this._attrs(p.attrs, { prop, ref: p.ref });
      const k = `part|${p.ref}`;
      const j = JSON.stringify(attrs);
      if (this._last.get(k) !== j) {
        this._last.set(k, j);
        this.el.part(p.ref, attrs);
      }
    }
    for (const rep of this.def.repeats || []) {
      const rows = rowList(this.layout.resolve(rep.rows, { prop }));
      const out = rows.map((r, i) => {
        const ctx = { prop, row: r.value, key: r.key, index: i };
        const row: any = { key: r.key, value: r.value, clickable: (rep.on || []).length > 0 };
        const parts: { ref: string; attrs: Record<string, any> }[] = [];
        for (const p of rep.parts || []) {
          const attrs = this._attrs(p.attrs, { ...ctx, ref: p.ref || "" });
          if (p.ref) parts.push({ ref: p.ref, attrs });
          else row.self = { ...(row.self || {}), ...attrs };
        }
        if (parts.length) row.parts = parts;
        // step-x and step-y: the offset between copies, in art units (3.2.21).
        if (rep.stepX || rep.stepY) {
          const at: any = { ...(row.self || {}) };
          if (rep.stepX) at.x = (Number(at.x) || 0) + i * rep.stepX;
          if (rep.stepY) at.y = (Number(at.y) || 0) + i * rep.stepY;
          row.self = at;
        }
        return row;
      });
      const k = `rep|${rep.ref}`;
      const j = JSON.stringify(out);
      if (this._last.get(k) !== j) {
        this._last.set(k, j);
        this.el.repeat(rep.ref, out);
        this._wireRowHits(rep);
      }
    }
  }

  private _wired = new Set<string>();
  private _wireRowHits(rep: NonNullable<WidgetDef["repeats"]>[number]): void {
    if (this._wired.has(rep.ref) || !(rep.on && rep.on.length)) return;
    this._wired.add(rep.ref);
    this.el.on("hit", (e: UIEvent) => {
      const v = (e.value || {}) as any;
      if (v.repeat !== rep.ref) return;
      const ev = { key: v.key, id: this.node.id, value: v.value, x: v.x, y: v.y };
      for (const a of rep.on || []) {
        if (a.emit) this.layout._emitOn(this.el, a.emit, ev);
      }
    });
  }
}

// A condition of <animate>, <art-state> and <play> (3.2.17): true, or a number other than zero. With `whenIn`,
// the value's text is one of the words, ignoring case. Filtered values are text, so "true" and a non-zero number
// written as text hold too.
function holds(value: any, whenIn?: string[]): boolean {
  if (whenIn && whenIn.length) {
    if (value === undefined || value === null) return false;
    const text = valueText(value).toLowerCase();
    return whenIn.some((w) => w.toLowerCase() === text);
  }
  if (value === true || value === "true") return true;
  const n = typeof value === "number" || (typeof value === "string" && value.trim() !== "") ? Number(value) : 0;
  return Number.isFinite(n) && n !== 0;
}

const TWEEN_SLOT: Record<string, string> = { rotation: "rotate", w: "width", h: "height" };
const RESTING: Record<string, number> = { x: 0, y: 0, rotate: 0, scale: 1, scaleX: 1, scaleY: 1, opacity: 1 };

function unit(n: any): string {
  return typeof n === "number" ? `${n}u` : String(n);
}

function fnPath(layoutId: string, name: string): string {
  return `_fn.${layoutId}.${name}`;
}

function fallbackNames(f: WidgetDef["fallback"]): string[] {
  if (!f) return ["label"];
  return Array.isArray(f) ? f : String(f).split(/\s+/).filter(Boolean);
}

/** The event an action sees: `{key, value, id, x, y}`, from a cairn event. @internal */
export function eventOf(e: any, el?: Element): { key: any; value: any; id?: string; x?: number; y?: number } {
  const item = e.item !== undefined ? e.item : undefined;
  let key = e.key;
  if (key === undefined) {
    if (isObj(item)) key = item.key ?? item.id ?? item.name;
    else if (item !== undefined) key = item;
    else if (typeof e.value === "string" || typeof e.value === "number") key = e.value;
  }
  return { key, value: e.value !== undefined ? e.value : item, id: el ? el.id : undefined, x: e.x, y: e.y };
}

/** Collects the packages a compiled layout reads. */
function scan(v: any, out: Set<string>): void {
  if (Array.isArray(v)) {
    v.forEach((x) => scan(x, out));
  } else if (isObj(v)) {
    if (isObj(v.bind) && typeof v.bind.pkg === "string") out.add(v.bind.pkg);
    if (isObj(v.by) && typeof v.by.pkg === "string") out.add(v.by.pkg);
    for (const k of Object.keys(v)) scan(v[k], out);
  }
}

/**
 * Evaluates a filtered binding or a template (amendment A11) in script: the reference semantics, used for
 * action arguments and as the degrade path of a prop the host cannot evaluate natively.
 *
 * @param v A compiled value: `{bind, filters}` or `{tpl}`.
 * @param read Reads `(pkg, path)` from the data; undefined when missing.
 * @returns The text.
 *
 * @example
 * cairn.layout.renderTemplate({ tpl: ["SHLD ", { bind: { pkg: "S", path: "p" }, filters: ["%d"] }, "%"] }, (p, x) => doc[p][x]);
 */
export function renderTemplate(v: any, read: (pkg: string, path: string) => unknown): string {
  return render(v, read);
}

/**
 * The native expression of a filtered binding or a template, as `load` binds it: `{expr, vars}` for
 * `computed(expr, vars)`, or null when the host's expression language lacks a function the value needs.
 *
 * @param v A compiled value: `{bind, filters}` or `{tpl}`.
 * @param funcs The function names of the host's expression language (defaults to the base set).
 * @param source Maps `(pkg, path)` to a source string; defaults to `gmcp:` for every package.
 * @returns The expression and its vars, or null.
 *
 * @example
 * cairn.layout.templateExpr({ bind: { pkg: "Space.Power", path: "w" }, filters: ["si:W"] }, ["si"]);
 * // { expr: "si(v1, 'W')", vars: { v1: "gmcp:Space.Power.w" } }
 */
export function templateExpr(v: any, funcs: string[] = BASE_FUNCTIONS, source: (pkg: string, path: string) => string = (pkg, path) => `gmcp:${pkg}${path ? "." + path : ""}`): { expr: string; vars: Record<string, string> } | null {
  return nativeExpr(v, funcs, source);
}

/**
 * Builds a layout from its compiled form.
 *
 * The first screen becomes an element tree: containers (`vbox`, `hbox`, `grid`) become stacks and grids with
 * their weights, sizes, gaps and padding; widgets are made with cairn's own constructors; bound values are
 * bound natively (`gmcp:` for wire data, `data:` for local data) or, for `{fn}`, recomputed by `refresh` and
 * written to a derived `data:` path; actions become element listeners; a palette, art with parts and hit
 * regions, package-drawn widgets and slots are wired as described in docs/layout.md.
 *
 * @param compiled The compiled layout.
 * @param opts What the layout needs from the script: `data`, `fns`, `send`, `views`, `onShow`.
 * @returns The loaded layout.
 * @throws {CairnError} `BAD_LAYOUT` for something that is not a compiled layout.
 *
 * @example
 * const l = cairn.layout.load(JSON.parse(src), { fns: { onAlert }, views });
 * l.mount(win);
 * l.watch(gnext);
 */
export function load(compiled: CLayout, opts: LayoutOptions = {}): Layout {
  return new Layout(compiled, opts);
}

/** What `loadSource` is given: the layout's XML, its compiled form, or both. */
export interface LayoutSource {
  xml?: string;
  compiled?: CLayout | string;
}

/**
 * Loads a layout from whichever form the package has:
 *
 * 1. the compiled form, when there is one: the XML beside it is ignored (GMCP+ 3.3.3);
 * 2. else the XML, read by the host's own parser (`abi.layout.parse`) if it has one;
 * 3. else the XML parsed in script (`parseXML`).
 *
 * `Layout.source` says which path was taken.
 *
 * @param src `{xml?, compiled?}`; `compiled` may be the object or its JSON text.
 * @param opts As for `load`.
 * @returns The loaded layout.
 * @throws {CairnError} `BAD_LAYOUT` when neither form is given; `BAD_XML` for malformed XML.
 */
export function loadSource(src: LayoutSource, opts: LayoutOptions = {}): Layout {
  const compiled: CLayout | undefined = typeof src.compiled === "string" ? JSON.parse(src.compiled) : src.compiled;
  const xml = src.xml;
  if (xml === undefined && compiled === undefined) throw new CairnError("BAD_LAYOUT", "loadSource needs xml, compiled, or both");
  let spec: CLayout;
  let how: "native" | "compiled" | "parsed";
  const native = (abi as any).layout && typeof (abi as any).layout.parse === "function" ? (abi as any).layout : null;
  if (compiled !== undefined) {
    spec = compiled;
    how = "compiled";
  } else if (native) {
    const r = native.parse(xml);
    spec = typeof r === "string" ? JSON.parse(r) : r;
    how = "native";
  } else {
    spec = parseXML(xml as string);
    how = "parsed";
  }
  const l = new Layout(spec, opts);
  l.source = how;
  return l;
}

// ---------------------------------------------------------------------------------------------
// A script's own SVG.

function viewBoxOf(svg: string): number[] {
  const head = /<svg[^>]*>/.exec(svg)?.[0] ?? "";
  const box = /viewBox\s*=\s*["']([^"']+)/.exec(head)?.[1];
  if (box) {
    const v = (box.match(/[-\d.eE]+/g) ?? []).map(Number);
    if (v.length === 4 && v[2] > 0 && v[3] > 0) return v;
  }
  const w = Number(/\swidth\s*=\s*["'](\d+)/.exec(head)?.[1]);
  const h = Number(/\sheight\s*=\s*["'](\d+)/.exec(head)?.[1]);
  return [0, 0, w || 100, h || 100];
}

/** A script's own SVG on screen, made with `cairn.svg`. */
export class SvgElement extends Element {
  /** Shows other SVG text in place of the old. @param svg A whole SVG document. @returns This element. */
  update(svg: string): this {
    svg = String(svg);
    if (this.widget !== "canvas") return this;
    const box = viewBoxOf(svg);
    batch(() => {
      this._set("viewBox", box);
      this._set("layers", [{ key: "svg", svg, x: box[0], y: box[1], w: box[2], h: box[3] }]);
    });
    return this;
  }
}

/**
 * A picture made of SVG text the script has, kept in proportion.
 *
 * @param props The SVG, or `{ svg, alt, ... }` with layout hints.
 * @returns The element; `update(svg)` changes it.
 * @example
 * const pic = cairn.svg('<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>');
 * @degrades A label with the alternative text, on a host that cannot show SVG text.
 */
export function svg(props: string | Record<string, any>): SvgElement {
  const p: Record<string, any> = typeof props === "string" ? { svg: props } : { ...(props ?? {}) };
  const { svg: source, ...rest } = p;
  if (!(abi as any).canvas) {
    reportDegraded("widget", "svg", "unsupported_widget");
    rest.text = rest.alt ?? "[picture]";
    return new SvgElement("label", "label", rest);
  }
  const el = new SvgElement("svg", "canvas", rest);
  if (source) el.update(source);
  return el;
}

/**
 * Registers every definition of a widget-definitions file: its compiled form (`{kind: "widget-defs", defs}`) or
 * its XML (parsed in script).
 *
 * @param src The compiled object, its JSON text, or the XML text.
 * @returns The ids registered.
 */
export function defineWidgets(src: any): string[] {
  let doc = src;
  if (typeof src === "string") doc = src.trimStart().startsWith("{") ? JSON.parse(src) : parseWidgetDefsXML(src);
  const ids: string[] = [];
  for (const d of doc.defs || []) {
    defineWidget(d);
    ids.push(d.id);
  }
  return ids;
}

/** The layout module's public names, as installed on the cairn object. */
export const layout = {
  load, loadSource, parseXML, parseXMLChunked, fromDOM, parseWidgetDefsXML, parseCatalogueXML, parseGmcpXML, fnv1a, publish, ui, palette, art, hit, slot,
  defineWidget, defineWidgets, widgetDefs, Palette, Layout, ArtElement, Slot, svg, SvgElement, PART_ATTRS, rowList, lookup,
  renderTemplate, templateExpr,
};
void parseDOM;
