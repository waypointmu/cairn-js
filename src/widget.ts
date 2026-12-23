// SPDX-License-Identifier: GPL-3.0-or-later
// widget: cairn.widget, real widgets in a few lines (design: plans/cairn-widget-set-20261222.md). Each call builds the
// widget's layout from the layout-core templates (transcribed below: cairn cannot import layout-core, and
// tests/vectors/widget/templates.json, the golden file of layout-core, holds the two to the same bytes), opens a window
// for it with cairn.wm.window, feeds it from its sources (game lines, GMCP, the store, a timer) and owns its lifecycle.
// The Lua twin is cairn-lua src/widget.lua: same options, same methods, same WidgetInfo.
import { abi } from "./host";
import { CairnError } from "./errors";
import { client, game, gmcp, line as lineSvc, log, store, timer, triggers } from "./services";
import { loadSource, publish } from "./layout";
import { wm } from "./wm";

// ---------------------------------------------------------------------------------------------
// The templates (a transcription of layout-core src/widgets.ts).

const KINDS = ["log", "text", "bars", "list", "buttons"];
const SAFE = /^[A-Za-z0-9_-]+$/;
const safeId = (id: string): string => String(id).replace(/[^A-Za-z0-9_-]/g, "_");
const layoutId = (id: string): string => "cw-" + safeId(id);
const dataName = (id: string): string => "CW_" + safeId(id);
const windowId = (id: string): string => "widget." + safeId(id);
const esc = (s: string): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const bad = (m: string): CairnError => new CairnError("BAD_OPTION", m);

function roleOf(kind: string, s: any): string {
  const r = s.role === undefined || s.role === "" ? kind : String(s.role);
  if (!/^[a-z][a-z0-9-]*$/.test(r)) throw bad(`role "${r}" is not a style role name (lower-case letters, digits, -)`);
  return r;
}

/** @internal The layout XML of a widget of this kind. */
export function widgetXml(kind: string, s: any): string {
  const lid = layoutId(s.id);
  const dn = dataName(s.id);
  const title = s.title === undefined || s.title === "" ? s.id : s.title;
  const r = roleOf(kind, s);
  const lines: string[] = [`    <vbox id="body" weight="1" gap="6px" style="widget ${r}" label="${esc(title)}">`];
  if (kind === "log") lines.push(`      <log id="lines" weight="1" style="messages" label="${esc(title)}" rows="{@${dn}:rows}"/>`);
  else if (kind === "text") lines.push(`      <label id="text" weight="1" label="${esc(title)}" text="{@${dn}:text}"/>`);
  else if (kind === "bars") {
    lines.push('      <vbox id="bars" gap="4px" style="meters">');
    const seen = new Set<string>();
    for (const b of s.bars ?? []) {
      if (typeof b.id !== "string" || !SAFE.test(b.id)) throw bad(`bar id "${b.id}" must be letters, digits, _ or -`);
      if (seen.has(b.id)) throw bad(`bar id "${b.id}" is used twice`);
      seen.add(b.id);
      if (b.colour !== undefined && b.colour !== "" && !/^[a-z][a-z0-9 -]*$/.test(b.colour)) {
        throw bad(`colour "${b.colour}" must be the name of a style role such as "mana" or "danger", not a colour value`);
      }
      const style = b.colour ? ` style="${esc(b.colour)}"` : "";
      lines.push(`        <gauge id="bar-${b.id}" text="${esc(b.label ?? b.id)}"${style} value="{@${dn}:bars.${b.id}.value}" max="{@${dn}:bars.${b.id}.max}"/>`);
    }
    lines.push("      </vbox>");
  } else if (kind === "list") {
    const cols = s.columns ?? [];
    if (cols.length === 0) lines.push(`      <list id="rows" weight="1" style="members" label="${esc(title)}" rows="{@${dn}:rows}"/>`);
    else {
      lines.push(`      <table id="rows" weight="1" style="members" label="${esc(title)}" rows="{@${dn}:rows}" selectable="true">`);
      for (const c of cols) {
        if (typeof c.key !== "string" || !SAFE.test(c.key)) throw bad(`column key "${c.key}" must be letters, digits, _ or -`);
        lines.push(`        <column key="${c.key}" title="${esc(c.title ?? c.key)}"/>`);
      }
      lines.push("      </table>");
    }
  } else if (kind === "buttons") {
    const box = s.dock === "top" || s.dock === "bottom" || s.dock === "float" || s.dock === undefined || s.dock === "" ? "hbox" : "vbox";
    lines.push(`      <${box} id="items" gap="4px" style="actions">`);
    (s.items ?? []).forEach((it: any, i: number) => {
      if (typeof it.label !== "string" || it.label === "") throw bad(`button ${i + 1} needs a label`);
      const tip = it.tip ? ` tip="${esc(it.tip)}"` : "";
      lines.push(`        <button id="item-${i + 1}" text="${esc(it.label)}"${tip}/>`);
    });
    lines.push(`      </${box}>`);
  }
  lines.push("    </vbox>");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<layout xmlns="http://waypointmu.net/gmcp-plus/1" format="1" id="${lid}" version="1.0.0">\n  <screen id="${lid}" title="${esc(title)}">\n${lines.join("\n")}\n  </screen>\n</layout>\n`;
}

/** @internal The data document a widget starts with. */
export function widgetDoc(kind: string, s: any): any {
  if (kind === "log" || kind === "list") return { rows: [] };
  if (kind === "text") return { text: s.text ?? "" };
  if (kind === "bars") {
    const bars: Record<string, any> = {};
    for (const b of s.bars ?? []) bars[b.id] = { value: 0, max: typeof b.max === "number" ? b.max : 100 };
    return { bars };
  }
  return {};
}

/** @internal The template names, for tests. */
export const templates = { widgetXml, widgetDoc, layoutId, dataName, windowId };

// ---------------------------------------------------------------------------------------------
// WidgetInfo and the registration hook.

/** What the widget manager needs to know about a widget a script made. The field names are the engine's widget list's. */
export interface WidgetInfo {
  /** The widget's id (the `id` option). */
  id: string;
  /** The name the manager shows (the title). */
  name: string;
  /** The same as `name`. */
  title: string;
  /** One sentence for the manager, or "". */
  description: string;
  /** One character or short word, or "". */
  icon: string;
  /** `log`, `text`, `bars`, `list`, `buttons` or `layout`. */
  kind: string;
  /** `"script"`. */
  owner: string;
  /** The package that owns it: `""` for a script's widget. */
  package: string;
  /** `"script"`. */
  source: string;
  /** The world it belongs to; `""` is the script's own world. */
  world: string;
  /** The default dock edge, `left`, `right`, `top` or `bottom`; `""` for a floating widget. */
  region: string;
  /** The `dock` option as given (`float` is kept). */
  dock: string;
  /** The default size, `{w, h}` as lengths. */
  size: { w: string | number; h: string | number };
  /** The version of the widget's definition, or `""`. */
  version: string;
  /** `"you"`: the player made it. */
  createdBy: string;
  /** false: not a first-party widget. */
  builtIn: boolean;
  /** true: there is nothing to install. */
  installed: boolean;
  /** Whether the widget is shown now. */
  on: boolean;
  /** false: a script's widget is switched per world. */
  onAll: boolean;
  /** The suggestion trees (`when`, `never`) as `wpmu.widgets.rules.get` returns them; a missing tree is absent. */
  rules: { when?: unknown; never?: unknown };
  /** The names of the things the user can change, when the widget has any (absent otherwise). */
  settings?: string[];
}

/** What `registerUserWidget` returns: the manager's side of one widget. */
export interface WidgetHandle {
  /** The library gives the function it wants called when the manager switches the widget: `fn(on, world)`. */
  onToggle(fn: (on: boolean, world?: string) => void): void;
  /** The library tells the manager the widget's info changed. */
  update(info: WidgetInfo): void;
  /** The library tells the manager the widget is gone. */
  remove(): void;
  /** Drives the library's function (the default handle does this; the engine's handle calls it when the player switches the widget). */
  toggle(on: boolean, world?: string): void;
}

let registrar: ((info: WidgetInfo) => Partial<WidgetHandle> | void) | null = null;

/**
 * THE HOOK. Every widget a script makes is registered through this one function, with its WidgetInfo, so the widget
 * manager can list it, dock it and switch it on and off per world. It is a no-op until the engine fills it with
 * `setRegistrar`: it then returns a plain handle, whose `toggle` runs the function the library gave to `onToggle`.
 *
 * @param info The widget's info.
 * @returns The manager's handle for the widget.
 */
export function registerUserWidget(info: WidgetInfo): WidgetHandle {
  let fn: ((on: boolean, world?: string) => void) | null = null;
  const mine: Partial<WidgetHandle> | void = registrar ? registrar(info) : undefined;
  const h: WidgetHandle = {
    onToggle(f) { fn = f; if (mine && mine.onToggle) mine.onToggle(f); },
    update(i) { if (mine && mine.update) mine.update(i); },
    remove() { if (mine && mine.remove) mine.remove(); },
    toggle(on, world) { if (fn) fn(on, world); },
  };
  return h;
}

/**
 * Fills the registration hook (the engine does this). A function that takes the WidgetInfo and returns the manager's
 * handle (or nothing); null puts the no-op back.
 * @param fn The registrar, or null.
 */
export function setRegistrar(fn: ((info: WidgetInfo) => Partial<WidgetHandle> | void) | null): void {
  registrar = fn;
}

// ---------------------------------------------------------------------------------------------
// Helpers.

function stable(v: any): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
  return "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}";
}

/**
 * The `// @widget {json}` line to put at the top of a script so the widget manager takes its name, icon, dock and
 * suggestion rules from it (the manager's header route).
 * @param info A WidgetInfo, or the options of a widget (`title`, `icon`, `dock`, `rules`).
 * @returns The line, without a newline.
 */
export function header(info: any): string {
  const rules = info.rules ?? {};
  const region = info.region !== undefined ? info.region : info.dock === "float" ? "" : info.dock ?? "";
  const h: any = { name: info.name ?? info.title ?? "", icon: info.icon ?? "", region };
  if (rules.when) h.when = rules.when;
  if (rules.never) h.never = rules.never;
  for (const k of Object.keys(h)) if (h[k] === "") delete h[k];
  return "// @widget " + stable(h);
}

const DOCKS = ["left", "right", "top", "bottom", "float"];
const EVENTS = ["click", "close", "show", "hide"];
let depth = 0; // how deep inside a callback of ours the code is
const reg = new Map<string, Widget>();
const changeListeners: ((e: any) => void)[] = [];

function emitChange(type: string, w: Widget, reason?: string): void {
  const e: any = { type, id: w.id, world: w._world, info: w.info() };
  if (reason) e.reason = reason;
  for (const fn of [...changeListeners]) {
    try { fn(e); } catch (err) { log("error", `cairn.widget.onChange: ${String((err as any)?.message ?? err)}`); }
  }
}

function clock(): string {
  const d = new Date();
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}

function normRows(rows: any[]): any[] {
  return (rows ?? []).map((r) => {
    if (r === null || typeof r !== "object") return { text: String(r) };
    return r.text !== undefined ? r : { ...r, text: String(r.name ?? "") };
  });
}

// ---------------------------------------------------------------------------------------------
// The widget.

/**
 * A widget a script made. Make one with `cairn.widget.log`, `text`, `bars`, `list`, `buttons` or `fromLayout`.
 * The same id again replaces it.
 */
export class Widget {
  /** The id. */
  readonly id: string;
  /** `log`, `text`, `bars`, `list`, `buttons` or `layout`. */
  readonly kind: string;
  /** @internal */ _world: string;
  private _o: any;
  private _xml: string;
  private _doc: any;
  private _title: string;
  private _desc: string;
  private _icon: string;
  private _rules: any;
  private _settings: string[];
  private _handlers: Record<string, ((e: any) => void)[]> = {};
  private _offs: (() => void)[] = [];
  private _win: any = null;
  private _layout: any = null;
  private _on = false;
  private _closed = false;
  private _rebind = false;
  private _handle: WidgetHandle | null = null;
  private _warned = false;
  private _bindings: Record<string, any> = {};

  /** @internal Use `cairn.widget.<kind>`. */
  constructor(kind: string, o: any) {
    if (o === null || typeof o !== "object") throw bad(`cairn.widget.${kind} takes an options table`);
    if (typeof o.id !== "string" || o.id === "") throw bad(`cairn.widget.${kind}: id is required`);
    if (o.dock !== undefined && !DOCKS.includes(o.dock)) throw bad(`dock "${o.dock}" is not one of ${DOCKS.join(", ")}`);
    if (o.gag && !(typeof o.match !== "undefined")) throw bad("gag needs match");
    this.id = o.id;
    this.kind = kind;
    this._o = o;
    this._world = o.world ?? "";
    this._title = o.title ?? o.id;
    this._desc = o.description ?? "";
    this._icon = o.icon ?? "";
    this._rules = o.rules ?? {};
    this._settings = o.settings ?? [];
    if (kind === "layout") {
      if (typeof o.xml !== "string" && o.compiled === undefined) throw bad("cairn.widget.fromLayout: xml is required");
      this._xml = o.xml ?? "";
      this._doc = {};
      for (const k of Object.keys(o.bindings ?? {})) this._bindings[k] = o.bindings[k];
    } else {
      this._xml = widgetXml(kind, { ...o, title: this._title });
      this._doc = widgetDoc(kind, o);
    }
    if (o.timer !== undefined && typeof o.tick !== "function") throw bad("timer needs tick = function");
    if (o.gag && !client.can("triggers")) throw new CairnError("UNSUPPORTED", "gag needs cairn.triggers, which this host does not have (cairn-lua: not supported)");
  }

  /** @internal Starts the widget: registers it, listens to its sources and opens it unless `show` is false. */
  _start(): void {
    const key = this._world + "/" + this.id;
    const old = reg.get(key);
    if (old) old._end("replaced");
    reg.set(key, this);
    this._handle = registerUserWidget(this.info());
    this._handle.onToggle((on) => { if (on) this.show(); else this.hide(); });
    this._rebind = depth === 0;
    this._wire();
    emitChange("add", this);
    if (this._o.show !== false) this.show();
  }

  // -- sources ------------------------------------------------------------------------------

  private _cb(fn: (...a: any[]) => void): (...a: any[]) => void {
    return (...a) => {
      if (this._closed) return;
      depth++;
      try {
        this._bindNow();
        fn(...a);
      } finally {
        depth--;
      }
    };
  }

  // A window made outside any callback has no world (cairn-lua, WaypointMU 0.1): at the first callback it is made again, bound.
  private _bindNow(): void {
    if (!this._rebind) return;
    this._rebind = false;
    if (this._win) {
      this._shut(false);
      this._open();
    }
  }

  private _wire(): void {
    const o = this._o;
    if (o.match !== undefined) {
      const test = matcher(o.match);
      const feed = (text: string) => {
        const r = test(text);
        if (r === undefined) return;
        if (this.kind === "log") this.add(r);
        else if (this.kind === "text") this.set(typeof r === "string" ? r : r.text);
      };
      if (o.gag) {
        const h = triggers.add({ pattern: "^", style: "regex", kind: "line", fn: this._cb((ev: any) => { const t = ev.line; if (test(t) !== undefined) { feed(t); lineSvc.gag(); } }) as any });
        this._offs.push(() => triggers.remove(h));
      } else {
        const h = game.on("line", this._cb((t: string) => feed(t)));
        this._offs.push(() => game.off(h));
      }
    }
    if (o.gmcp !== undefined) {
      const name = typeof o.gmcp === "string" ? o.gmcp : o.gmcp.name;
      const h = gmcp.on(name, this._cb((v: any) => this._fromGmcp(v)));
      this._offs.push(() => gmcp.off(h));
    }
    if (o.timer !== undefined) {
      const h = timer.every(Number(o.timer), this._cb(() => o.tick(this)));
      this._offs.push(() => timer.cancel(h));
    }
    if (o.store !== undefined) {
      Promise.resolve(store.get(o.store)).then((v) => { if (!this._closed && v !== undefined && v !== null) this._restore(v); }, (e) => log("warn", `cairn.widget ${this.id}: store: ${String((e as any)?.message ?? e)}`));
    }
  }

  private _fromGmcp(v: any): void {
    const o = this._o;
    const fmt = typeof o.gmcp === "object" ? o.gmcp.format : o.format;
    if (typeof fmt === "function") {
      const r = fmt(v, this);
      if (r === undefined || r === null) return;
      if (this.kind === "log") (Array.isArray(r) ? r : [r]).forEach((x: any) => this.add(x));
      else if (this.kind === "text") this.set(String(r));
      else if (this.kind === "list") this.rows(r);
      else if (this.kind === "bars") this.set(r);
      return;
    }
    if (this.kind === "log" && (typeof v === "string" || typeof v === "number")) this.add(String(v));
    else if (this.kind === "log" && Array.isArray(v)) v.forEach((x) => this.add(String(x)));
    else if (this.kind === "text" && (typeof v === "string" || typeof v === "number")) this.set(String(v));
    else if (this.kind === "list" && Array.isArray(v)) this.rows(v);
    else if (this.kind === "bars" && v && typeof v === "object") {
      for (const b of o.bars ?? []) {
        if (typeof b.value !== "string") continue;
        const max = typeof b.max === "string" ? v[b.max] : b.max;
        if (typeof v[b.value] === "number") this.set(b.id, v[b.value], typeof max === "number" ? max : undefined);
      }
    } else if (!this._warned) {
      this._warned = true;
      log("warn", `cairn.widget ${this.id}: gmcp ${String(typeof o.gmcp === "string" ? o.gmcp : o.gmcp.name)} sent a value this widget cannot show; give it a format function`);
    }
  }

  private _restore(v: any): void {
    if (this.kind === "log" && Array.isArray(v)) this._setLines(v);
    else if (this.kind === "text") this.set(String(v));
    else if (this.kind === "list" && Array.isArray(v)) this.rows(v);
    else if (this.kind === "bars" && typeof v === "object") this.set(v);
  }

  private _save(): void {
    const key = this._o.store;
    if (key === undefined || this._closed) return;
    let v: any;
    if (this.kind === "log" || this.kind === "list") v = this._doc.rows;
    else if (this.kind === "text") v = this._doc.text;
    else if (this.kind === "bars") v = this._doc.bars;
    else return;
    Promise.resolve(store.set(key, v)).catch((e) => log("warn", `cairn.widget ${this.id}: store: ${String((e as any)?.message ?? e)}`));
  }

  // -- content ------------------------------------------------------------------------------

  private _push(): void {
    if (this._layout && this.kind !== "layout") publish(dataName(this.id), this._doc);
  }

  private _setLines(lines: any[]): void {
    this._doc.rows = [];
    for (const l of lines) this._addRow(l);
    this._push();
  }

  private _addRow(line: any): void {
    const o = this._o;
    const r = typeof line === "object" && line !== null ? line : { text: String(line) };
    const row = { time: r.time ?? (o.time ? (typeof o.time === "function" ? String(o.time()) : clock()) : ""), before: r.before ?? "", who: r.who ?? "", text: String(r.text ?? "") };
    this._doc.rows.push(row);
    const max = o.max ?? 200;
    if (this._doc.rows.length > max) this._doc.rows.splice(0, this._doc.rows.length - max);
  }

  /** Log: adds a line (a string, or `{text, who, before, time}`). @param line The line. @returns This widget. */
  add(line: any): this {
    if (this.kind !== "log") throw bad(`add is for log widgets, not ${this.kind}`);
    this._addRow(line);
    this._push();
    this._save();
    return this;
  }

  /** Log: removes every line. @returns This widget. */
  clear(): this {
    if (this.kind === "log") this._setLines([]);
    else if (this.kind === "list") this.rows([]);
    else if (this.kind === "text") this.set("");
    this._save();
    return this;
  }

  /**
   * Sets what the widget shows. Text: `set(text)`. Bars: `set(id, value, max?)` or `set({id: {value, max}})`.
   * Log: `set(lines)` replaces the lines. List: `set(rows)` is `rows(rows)`. From a layout: `set(name, doc)` republishes the
   * local data package `name`.
   * @returns This widget.
   */
  set(...args: any[]): this {
    const [a, b, c] = args;
    if (this.kind === "text") this._doc.text = String(a ?? "");
    else if (this.kind === "bars") {
      const put = (id: string, value: number, max?: number) => {
        const cur = this._doc.bars[id];
        if (!cur) throw bad(`no bar "${id}" in widget ${this.id}`);
        cur.value = Number(value);
        if (max !== undefined) cur.max = Number(max);
      };
      if (typeof a === "string") put(a, b, c);
      else if (a && typeof a === "object") for (const id of Object.keys(a)) put(id, a[id].value, a[id].max);
    } else if (this.kind === "log") { this._setLines(Array.isArray(a) ? a : []); this._save(); return this; }
    else if (this.kind === "list") return this.rows(a);
    else if (this.kind === "layout") { publish(String(a), b); this._bindings[String(a)] = b; return this; }
    else throw bad(`set is not for ${this.kind} widgets`);
    this._push();
    this._save();
    return this;
  }

  /** List: replaces the rows (strings, or tables with `text` and any other fields). @param rows The rows. @returns This widget. */
  rows(rows: any[]): this {
    if (this.kind !== "list") throw bad(`rows is for list widgets, not ${this.kind}`);
    this._doc.rows = normRows(rows);
    this._push();
    this._save();
    return this;
  }

  // -- window -------------------------------------------------------------------------------

  private _winSpec(): any {
    const o = this._o;
    const dock = o.dock ?? "right";
    const size = o.size ?? (dock === "float" ? { w: "30%", h: "30%" } : { w: "26%", h: "30%" });
    const spec: any = { id: windowId(this.id), title: this._title, role: o.role ?? this.kind, label: this._title, size };
    if (o.tab !== undefined && o.tab !== "") { spec.surface = "tab"; spec.tabGroup = String(o.tab); }
    else if (dock === "float") spec.surface = "float";
    else { spec.surface = "dock"; spec.dock = dock; }
    return spec;
  }

  private _build(): any {
    if (this.kind === "layout") {
      for (const k of Object.keys(this._bindings)) publish(k, this._bindings[k]);
      return loadSource({ xml: this._xml || undefined, compiled: this._o.compiled }, this._o.layoutOptions ?? {});
    }
    publish(dataName(this.id), this._doc);
    const l = loadSource({ xml: this._xml });
    this._wireElements(l);
    return l;
  }

  private _wireElements(l: any): void {
    const lid = layoutId(this.id);
    if (this.kind === "buttons") {
      (this._o.items ?? []).forEach((it: any, i: number) => {
        const el = l.root.find(`${lid}:item-${i + 1}`);
        if (el) el.on("click", () => this._click({ id: it.id ?? String(i + 1), index: i + 1, label: it.label, send: it.send }, it.send));
      });
    } else if (this.kind === "list") {
      const el = l.root.find(`${lid}:rows`);
      if (el) el.on("select", (e: any) => {
        const v = e && e.value;
        const idx = typeof v === "number" ? v : undefined;
        const row = v && typeof v === "object" ? v : idx !== undefined ? this._doc.rows[idx - 1] ?? this._doc.rows[idx] : undefined;
        const tpl = this._o.send;
        this._click({ index: idx, row }, typeof tpl === "string" && row ? tpl.replace(/\{(\w+)\}/g, (_m, k) => String(row[k] ?? "")) : undefined);
      });
    }
  }

  private _click(e: any, send?: string): void {
    depth++;
    try {
      if (send) { try { game.send(send); } catch (err) { log("warn", `cairn.widget ${this.id}: not sent: ${String((err as any)?.message ?? err)}`); } }
      this._fire("click", e);
    } finally {
      depth--;
    }
  }

  private _open(): void {
    let mine: any = null;
    try {
      let l = this._build();
      try {
        mine = wm.window(this._winSpec(), l.root);
      } catch (e) {
        if (!/taken/.test(String((e as any)?.message ?? e))) throw e;
        // a window of an earlier run of the script still holds the id: close it and take it
        try { l.dispose?.(); } catch { /* none */ }
        try { abi.wm.op(windowId(this.id), "close"); } catch { /* none */ }
        l = this._build();
        mine = wm.window(this._winSpec(), l.root);
      }
      this._layout = l;
    } catch (e) {
      log("error", `cairn.widget ${this.id}: cannot open its window: ${String((e as any)?.message ?? e)}`);
      return;
    }
    this._win = mine;
    this._on = true;
    mine.on("close", () => {
      if (this._win !== mine) return;
      this._win = null;
      try { this._layout?.dispose?.(); } catch { /* none */ }
      this._layout = null;
      this._on = false;
      this._fire("close", { reason: "user" });
      if (!this._closed) { this._handle?.update(this.info()); emitChange("hide", this); }
    });
  }

  private _shut(notify: boolean): void {
    const w = this._win;
    this._win = null;
    if (w) { try { w.close(); } catch { /* gone */ } }
    try { this._layout?.dispose?.(); } catch { /* none */ }
    this._layout = null;
    this._on = false;
    if (notify) { this._handle?.update(this.info()); emitChange("hide", this); }
  }

  /** Opens the window if it is closed. @returns This widget. */
  show(): this {
    if (this._closed || this._win) return this;
    this._open();
    if (this._win) { this._handle?.update(this.info()); this._fire("show", {}); emitChange("show", this); }
    return this;
  }

  /** Closes the window and keeps the widget: its sources go on feeding it, `show` opens it again. @returns This widget. */
  hide(): this {
    if (this._closed || !this._win) return this;
    this._shut(true);
    this._fire("hide", {});
    return this;
  }

  /** Removes the widget: its window and every listener it made. @returns Nothing. */
  close(): void {
    this._end("closed");
  }

  /** @internal */
  _end(reason: string): void {
    if (this._closed) return;
    this._shut(false);
    this._closed = true;
    for (const off of this._offs.splice(0)) { try { off(); } catch { /* gone */ } }
    const key = this._world + "/" + this.id;
    if (reg.get(key) === this) reg.delete(key);
    if (reason !== "replaced") this._fire("close", { reason });
    this._handlers = {};
    this._handle?.remove();
    emitChange("remove", this, reason);
  }

  /**
   * Listens to an event: `click` (a button, or a list row), `close` (`{reason}`: `user`, `closed`), `show` or `hide`.
   * @param ev The event.
   * @param fn The listener.
   * @returns This widget.
   * @throws UNKNOWN_EVENT
   */
  on(ev: string, fn: (e: any) => void): this {
    if (!EVENTS.includes(ev)) throw new CairnError("UNKNOWN_EVENT", `no widget event ${String(ev)}`);
    if (typeof fn !== "function") throw bad("on needs a function");
    (this._handlers[ev] ??= []).push(fn);
    return this;
  }

  private _fire(ev: string, e: any): void {
    for (const fn of [...(this._handlers[ev] ?? [])]) {
      try { fn(e); } catch (err) { log("error", `cairn.widget ${this.id} ${ev}: ${String((err as any)?.message ?? err)}`); }
    }
  }

  /** The loaded layout while the window is open (its elements by id), else null. @returns The layout. */
  layout(): any {
    return this._layout;
  }

  /** The window while it is open, else null. @returns The window. */
  window(): any {
    return this._win;
  }

  /** What the widget manager is told about this widget. @returns A new WidgetInfo. */
  info(): WidgetInfo {
    const o = this._o;
    const dock = o.dock ?? "right";
    const rules: any = {};
    if (this._rules.when) rules.when = this._rules.when;
    if (this._rules.never) rules.never = this._rules.never;
    const i: WidgetInfo = {
      id: this.id, name: this._title, title: this._title, description: this._desc, icon: this._icon, kind: this.kind,
      owner: "script", package: "", source: "script", world: this._world, region: dock === "float" ? "" : dock, dock,
      size: o.size ?? (dock === "float" ? { w: "30%", h: "30%" } : { w: "26%", h: "30%" }), version: o.version ?? "", createdBy: "you",
      builtIn: false, installed: true, on: this._on, onAll: false, rules,
    };
    if (this._settings.length) i.settings = [...this._settings];
    return i;
  }

  /**
   * Changes what the manager shows: `title` (or `name`), `description`, `icon`, `rules`, `settings`, `version`.
   * @param patch The fields to change.
   * @returns This widget.
   */
  setInfo(patch: any): this {
    for (const k of Object.keys(patch ?? {})) {
      if (k === "title" || k === "name") { this._title = String(patch[k]); if (this._win) { try { this._win.title = this._title; } catch { /* none */ } } }
      else if (k === "description") this._desc = String(patch[k]);
      else if (k === "icon") this._icon = String(patch[k]);
      else if (k === "rules") this._rules = patch[k] ?? {};
      else if (k === "settings") this._settings = patch[k] ?? [];
      else if (k === "version") this._o = { ...this._o, version: String(patch[k]) };
      else throw bad(`setInfo cannot change ${k}`);
    }
    if (!this._closed) { this._handle?.update(this.info()); emitChange("info", this); }
    return this;
  }
}

// What `match` means: words (an array: any of them, any case), a pattern (a RegExp, or a string that is a regular
// expression), or a function (true takes the line, a string or {text, who, before} takes that instead).
function matcher(m: any): (text: string) => any {
  if (typeof m === "function") return (t) => { const r = m(t); return r === true ? t : r === false || r === undefined || r === null ? undefined : r; };
  if (Array.isArray(m)) {
    const words = m.map((w) => String(w).toLowerCase());
    return (t) => { const l = t.toLowerCase(); return words.some((w) => l.includes(w)) ? t : undefined; };
  }
  const re = m instanceof RegExp ? new RegExp(m.source, m.flags.replace("g", "")) : typeof m === "string" ? new RegExp(m) : null;
  if (!re) throw bad("match is words (an array), a pattern, or a function");
  return (t) => (re.test(t) ? t : undefined);
}

function make(kind: string): (o: any) => Widget {
  return (o) => {
    const w = new Widget(kind, o);
    w._start();
    return w;
  };
}

const makeList = make("list");

/**
 * Real widgets in a few lines: `log`, `text`, `bars`, `list`, `buttons` and `fromLayout` each build the layout, open a
 * window, wire the sources and own the lifecycle (the same id again replaces the widget and its listeners).
 *
 * @example
 * cairn.widget.log({ id: "ooc", title: "OOC", dock: "right", match: /^\[OOC\]/i });
 */
export const widget = {
  /** A scrolling list of lines; `match` catches game lines. @param o `{id, title, dock, max, match, ...}`. @returns The widget. */
  log: make("log"),
  /** One block of text; `w.set(text)`. @param o `{id, title, dock, text, ...}`. @returns The widget. */
  text: make("text"),
  /** Gauges; `w.set("hp", 420, 500)`. @param o `{id, title, dock, bars: [{id, label, max, colour}], ...}`. @returns The widget. */
  bars: make("bars"),
  /**
   * With options: rows, with optional columns and a click action (`{id, title, dock, columns, send, ...}`), a widget.
   * With no argument: the widgets this script made, as WidgetInfo (the same as `all`).
   * @param o The options, or nothing.
   * @returns The widget, or the list of WidgetInfo.
   */
  list(o?: any): any {
    return o === undefined ? widget.all() : makeList(o);
  },
  /** A row of buttons that send a command. @param o `{id, title, dock, items: [{label, send, tip}], ...}`. @returns The widget. */
  buttons: make("buttons"),
  /** The declarative route: layout XML (or a compiled layout) with `{@Name:path}` bindings, under the same lifecycle. @param o `{id, xml, bindings, title, dock, ...}`. @returns The widget. */
  fromLayout: make("layout"),
  /** The widgets this script made, as WidgetInfo. @returns A list of WidgetInfo. */
  all(): WidgetInfo[] {
    return [...reg.values()].map((w) => w.info());
  },
  /** The widget with this id. @param id The id. @param world The world, `""` for the script's own. @returns The widget, or undefined. */
  get(id: string, world = ""): Widget | undefined {
    return reg.get(world + "/" + id);
  },
  /**
   * Listens to widgets being added, removed or changed: `fn({type, id, world, info, reason?})`, `type` being `add`,
   * `remove`, `info`, `show` or `hide`.
   * @param fn The listener.
   * @returns A function that stops it.
   */
  onChange(fn: (e: any) => void): () => void {
    changeListeners.push(fn);
    return () => { const i = changeListeners.indexOf(fn); if (i >= 0) changeListeners.splice(i, 1); };
  },
  /** The `// @widget {json}` header line for a widget's info. @param info A WidgetInfo or options. @returns The line. */
  header,
  /** Fills the registration hook (the engine does). @param fn The registrar, or null. */
  setRegistrar,
  /** @internal The templates, for the tests. */
  _templates: templates,
  /** The registration hook itself. @param info A WidgetInfo. @returns The handle. */
  registerUserWidget,
};
