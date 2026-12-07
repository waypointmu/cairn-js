// SPDX-License-Identifier: GPL-3.0-or-later
// widgets: The widget set: Console, Label, Gauge, Button, Input, List, Tree, Table, Map, Radar, Image, Scene, Editor, Menubar, Statusbar, Elbow, Band.

import { UIEvent, dispatchEvent, hooks } from "./core";
import { Computed, Verb } from "./data";
import { Container, Element, accessors } from "./element";
import { CairnError } from "./errors";
import { reportDegraded } from "./report";
import { abi } from "./host";

// ---------------------------------------------------------------------------------------------
// Widgets.

/** The props a composite widget (slider, joystick, lights) hands to its own root: its id and layout hints. */
function frameProps(p: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of ["id", "layout", "visible"]) if (p[k] !== undefined) out[k] = p[k];
  return out;
}

/**
 * A console element. Adds `append` and `clear` to the base element.
 */
export class ConsoleElement extends Element {
  private _lines: string[] = [];
  /** Appends a line (spans and links are kept by the renderer). */
  append(line: string): this {
    this._lines.push(String(line));
    const max = Number(this._props.max || 1000);
    if (this._lines.length > max) this._lines = this._lines.slice(-max);
    this._set("lines", [...this._lines]);
    return this;
  }
  /**
   * Removes every line.
   * @returns This console.
   */
  clear(): this {
    this._lines = [];
    this._set("lines", []);
    return this;
  }
}

/**
 * A scrolling text console.
 * @param p Props: `max` (lines kept), `follow`, `wrap`, `scrollback`.
 * @returns The console.
 */
export function Console(p: Record<string, any> = {}): ConsoleElement {
  return new ConsoleElement("console", "console", p, { scrollback: "max" });
}

/**
 * A line of text.
 * @param p Props: `text`, `align`, `valign`.
 * @returns The label.
 */
export function Label(p: Record<string, any> = {}): Element {
  return new Element("label", "label", p);
}

/**
 * A gauge: a value against a range.
 * @param p Props: `value`, `min`, `max`, `text`, `vertical`.
 * @returns The gauge.
 */
export function Gauge(p: Record<string, any> = {}): Element {
  const { vertical, orientation, label, ...rest } = p;
  // GMCP+ 3.2.4 gives a gauge a `label` that is shown on it; the host's `label` is the accessible name.
  if (label !== undefined && rest.text === undefined) rest.text = label;
  const orient = orientation ?? (vertical ? "vertical" : undefined);
  if (orient !== undefined && orient !== "horizontal" && orient !== "vertical") {
    throw new CairnError("UNKNOWN_ORIENTATION", `a gauge's orientation is horizontal or vertical: ${String(orient)}`);
  }
  // The host's name is `orientation` (never `orient`), as GMCP+ 3.2.4 names it.
  return new Element("gauge", "gauge", { value: 0, ...rest, ...(label !== undefined ? { label } : {}), ...(orient !== undefined ? { orientation: orient } : {}) });
}

/**
 * A pressable button.
 * @param p Props: `text`, `toggle`, `state`, `command` and `role`.
 * @returns The button.
 */
export function Button(p: Record<string, any> = {}): Element {
  const { role, ...rest } = p;
  const b = new Element("button", "button", rest);
  if (role) b._apply("style", { ...(rest.style || {}), fill: role });
  return b;
}

/**
 * A single-line input.
 * @param p Props: `value`, `placeholder` and `prompt`.
 * @returns The input.
 */
export function Input(p: Record<string, any> = {}): Element {
  return new Element("input", "input", p);
}

/** @internal Shared between modules; not part of the public API. */
export function rows(items: any, item: any): any {
  if (!Array.isArray(items)) return items;
  return items.map((it) => (typeof item === "function" ? { text: String(item(it)), value: it } : it));
}

/** A list. `item` is a field name (for bound items: the engine shows it) or a function (static items). */
export function List(p: Record<string, any> = {}): Element {
  const { items, item, verbFor, title, ...rest } = p;
  const l = new Element("list", "list", { rows: rows(items || [], item), ...rest }, { items: "rows" });
  if (typeof item === "string") l._apply("columns", [item]);
  if (title) l._apply("label", title);
  if (typeof verbFor === "function") throw new Error("List verbFor is a template like 'look {id}': it runs natively, not as JavaScript");
  if (verbFor) l._setVerb(new Verb(String(verbFor)));
  return l;
}

/**
 * A tree of expandable items.
 * @param p Props, including `items`.
 * @returns The tree.
 */
export function Tree(p: Record<string, any> = {}): Element {
  const { items, item, ...rest } = p;
  return new Element("tree", "tree", { nodes: rows(items || [], item), ...rest }, { items: "nodes" });
}

/**
 * A table of rows and columns.
 * @param p Props: `items` (the rows), `columns`, `selectable`.
 * @returns The table.
 */
export function Table(p: Record<string, any> = {}): Element {
  const { items, ...rest } = p;
  return new Element("table", "table", { rows: items || [], ...rest }, { items: "rows" });
}

/**
 * A map of the game's world. Named `Map_` because `Map` is the global.
 * @param p Props.
 * @returns The map.
 */
export function Map_(p: Record<string, any> = {}): Element {
  return new Element("map", "map", p);
}

/**
 * A radar: contacts around a point. The host draws it natively (the `radar` widget).
 * @param p Props, such as `range` and `contacts`.
 * @returns The radar.
 */
export function Radar(p: Record<string, any> = {}): Element {
  return new Element("radar", "radar", p);
}

/**
 * A picture from the package.
 * @param p Props: `src`.
 * @returns The image.
 */
export function Image(p: Record<string, any>): Element {
  if (!p || !p.alt) throw new Error("Image needs alt text");
  return new Element("image", "image", p);
}

/**
 * A drawn scene, such as a sky or a starfield.
 * @param p Props.
 * @returns The scene.
 */
export function Scene(p: Record<string, any>): Element {
  return new Element("scene", "scene", { alt: "", ...p });
}

/**
 * A multi-line text editor.
 * @param p Props: `value`, `lang`, `readonly`.
 * @returns The editor.
 */
export function Editor(p: Record<string, any> = {}): Element {
  return new Element("editor", "editor", p, { language: "lang" });
}

/**
 * A menu bar.
 * @param menus The menus.
 * @returns The menu bar.
 */
export function Menubar(menus: any[]): Element {
  return new Element("menubar", "menubar", { menus });
}

/**
 * A status bar of segments.
 * @param segments The segments.
 * @returns The status bar.
 */
export function Statusbar(segments: any[]): Element {
  return new Element("statusbar", "statusbar", { segments });
}

/**
 * The themed corner of a frame.
 * @param p Props, such as `corner`.
 * @returns The elbow.
 */
export function Elbow(p: Record<string, any> = {}): Element {
  return new Element("elbow", "elbow", p);
}

/**
 * A themed band across a frame.
 * @param p Props, such as `role`.
 * @returns The band.
 */
export function Band(p: Record<string, any> = {}): Element {
  return new Element("band", "band", p);
}

accessors(Element, ["text", "value", "max", "items", "fill", "color", "placeholder", "contacts", "lines", "src", "alt"]);


hooks.label = Label;

// ---------------------------------------------------------------------------------------------
// The spec's core and optional widgets that the host draws natively, or as a fallback (3.2.4).

/**
 * A horizontal bar: one value against a maximum. A horizontal gauge on the host.
 *
 * @param p Props: `value`, `min`, `max`, `label` and the rest of {@link Gauge}'s props.
 * @returns The bar.
 */
export function Bar(p: Record<string, any> = {}): Element {
  return Gauge({ min: 0, max: 100, ...p, orientation: "horizontal" });
}

/**
 * A two-state toggle: a button with its toggle flag set.
 *
 * @param p Props: `text`, `value` and the rest of {@link Button}'s props.
 * @returns The toggle.
 */
/**
 * A two-state toggle. Its value is bound to the host button's `state`.
 */
export class ToggleElement extends Element {
  private _ownChange = false;

  /**
   * @param p Props: `text`, `value` (a boolean), `role` and the rest of {@link Button}'s props.
   */
  constructor(p: Record<string, any> = {}) {
    const { text, value, role, ...rest } = p;
    // A host that refuses props it does not know has no toggle flag; the state shows which way it is.
    super("button", "button", { text: text ?? "", ...((abi as any).strictProps ? {} : { toggle: true }), state: value ? "down" : "up", ...rest });
    if (role) this._apply("style", { ...(rest.style || {}), fill: role });
    // The host sends a toggle's click with its new state ("down" or "up"); GMCP+ 3.2.4 names the
    // event `change`, with the value as a boolean.
    this.on("click", (e: UIEvent) => {
      this._ownChange = true;
      try {
        dispatchEvent(this, { type: "change", target: this, value: e.value === "down", stopPropagation() {} });
      } finally {
        this._ownChange = false;
      }
    });
  }

  /**
   * Delivers an event to this toggle's listeners. A `change` from the host is stopped here: the toggle
   * emits its own change from its click, so a package hears one change per click.
   * @internal
   */
  _emit(e: UIEvent): void {
    if (e.type === "change" && !this._ownChange) {
      e.stopPropagation();
      return;
    }
    super._emit(e);
  }

  /** The toggle's value: true when it is down. Setting it sets the host button's `state`. */
  get value(): boolean {
    return this._get("state") === "down";
  }
  /**
   * Sets the toggle's value.
   *
   * @param v True to press it down.
   */
  set value(v: boolean) {
    this._set("state", v ? "down" : "up");
  }

  /**
   * Binds the value to data or a computed value. It binds the host button's `state` ("down" for
   * true, "up" for false), through a native expression, so the host evaluates it.
   *
   * @param prop `value`, or any other property as {@link Element.bind} takes it.
   * @param source The data source, or a computed value.
   * @returns This toggle.
   */
  bind(prop: string, source: string | Computed): this {
    if (prop !== "value") return super.bind(prop, source);
    const mapped = source instanceof Computed
      ? new Computed(`(${source.expr}) ? "down" : "up"`, source.vars)
      : new Computed('v ? "down" : "up"', { v: source });
    return super.bind("state", mapped);
  }

  /**
   * Removes the binding of `value` (or of another property, as {@link Element.unbind}).
   *
   * @param prop The property name.
   * @returns This toggle.
   */
  unbind(prop: string): this {
    return super.unbind(prop === "value" ? "state" : prop);
  }
}

/**
 * A two-state toggle: a button with its toggle flag set.
 *
 * @param p Props: `text`, `value` and the rest of {@link Button}'s props.
 * @returns The toggle.
 */
export function Toggle(p: Record<string, any> = {}): ToggleElement {
  return new ToggleElement(p);
}

/**
 * A scrolling log of lines: a console on the host.
 *
 * @param p Props, as {@link Console}.
 * @returns The log.
 */
export function Log(p: Record<string, any> = {}): ConsoleElement {
  // GMCP+ 3.2.4 gives a log its `rows`; the console keeps them as `lines`.
  const { rows, ...rest } = p;
  return Console(rows !== undefined && rest.lines === undefined ? { ...rest, lines: rows } : rest);
}

/**
 * The textport: a console the client owns. It cannot be hidden.
 */
export class TextportElement extends ConsoleElement {
  /**
   * @param p Props, as {@link Console}. `visible: false` is refused.
   * @throws {CairnError} `TEXTPORT_ALWAYS_VISIBLE` when `visible` is false.
   */
  constructor(p: Record<string, any> = {}) {
    if (p.visible === false) throw new CairnError("TEXTPORT_ALWAYS_VISIBLE", "a package cannot hide the textport (GMCP+ section 3.2.13)");
    super("console", "console", { id: "textport", ...p }, { scrollback: "max" });
  }

  /** Whether the textport is shown. It is always shown; setting it false throws. */
  get visible(): boolean {
    return this._get("visible");
  }
  /**
   * Sets whether the textport is shown. Only true is accepted.
   *
   * @param v Must be true.
   * @throws {CairnError} `TEXTPORT_ALWAYS_VISIBLE` when false.
   */
  set visible(v: boolean) {
    if (!v) throw new CairnError("TEXTPORT_ALWAYS_VISIBLE", "a package cannot hide the textport (GMCP+ section 3.2.13)");
    this._set("visible", v);
  }
}

/**
 * The player's text pane. The client owns it (GMCP+ section 3.2.13): a package may give it
 * placement hints, not change its behaviour. A console with the id `textport`. It is always shown:
 * `visible: false` throws `TEXTPORT_ALWAYS_VISIBLE`.
 *
 * @param p Props, as {@link Console}.
 * @returns The textport.
 */
export function Textport(p: Record<string, any> = {}): TextportElement {
  return new TextportElement(p);
}

/**
 * A line graph of recent samples: the host's `graph` widget. `value` is the list of samples, the
 * newest last; `min` and `max` set the scale.
 */
export class GraphElement extends Element {
  private _samples: number[] = [];
  private _max: number;

  /**
   * @param p Props: `value` (a list of samples, a sample, or a bound source), `samples` (the number
   * of samples kept, default 60), `min` and `max`.
   */
  constructor(p: Record<string, any> = {}) {
    const props: Record<string, any> = { value: [], samples: Number(p.samples ?? 60) };
    if (p.min !== undefined) props.min = Number(p.min);
    if (p.max !== undefined) props.max = Number(p.max);
    super("graph", "graph", props);
    this._max = Number(p.samples ?? 60);
    if (p.value instanceof Computed || (typeof p.value === "string" && /^(gmcp|data|var|cmcp):/.test(p.value))) this.bind("value", p.value);
    else if (Array.isArray(p.value)) this.set(p.value);
    else if (p.value !== undefined) this.push(p.value);
  }

  /**
   * Appends a sample and drops the oldest when the graph is full.
   *
   * @param value The sample.
   * @returns This graph.
   */
  push(value: number): this {
    this._samples.push(Number(value));
    if (this._samples.length > this._max) this._samples = this._samples.slice(-this._max);
    this._set("value", [...this._samples]);
    return this;
  }

  /**
   * Replaces the samples.
   *
   * @param samples The samples, oldest first.
   * @returns This graph.
   */
  set(samples: number[]): this {
    this._samples = samples.map(Number).slice(-this._max);
    this._set("value", [...this._samples]);
    return this;
  }
}

/**
 * A line graph of recent samples.
 *
 * @param p Props, as {@link GraphElement}.
 * @returns The graph.
 */
export function Graph(p: Record<string, any> = {}): GraphElement {
  return new GraphElement(p);
}

/**
 * A slider: a value in a range, with a minus button, the value and a plus button. Drawn from
 * buttons and a label, so it works on any host.
 *
 * @degrades Built from a row of buttons and a label, so it always draws.
 */
export class SliderElement extends Container {
  private _value: number;
  private _label: Element;
  private _min: number;
  private _max: number;
  private _step: number;
  private _changes: Array<(v: number) => void> = [];

  /**
   * @param p Props: `value`, `min` (default 0), `max` (default 100), `step` (default 1),
   * `onChange`.
   */
  constructor(p: Record<string, any> = {}) {
    super("hbox", "row", frameProps(p));
    this._min = Number(p.min ?? 0);
    this._max = Number(p.max ?? 100);
    this._step = Number(p.step ?? 1);
    this._value = Math.min(this._max, Math.max(this._min, Number(p.value ?? this._min)));
    if (p.onChange) this._changes.push(p.onChange);
    const minus = Button({ text: "−" });
    this._label = Label({ text: String(this._value) });
    const plus = Button({ text: "+" });
    minus.on("click", () => this.set(this._value - this._step));
    plus.on("click", () => this.set(this._value + this._step));
    this.add(minus, this._label, plus);
  }

  /** The current value. */
  get value(): number {
    return this._value;
  }

  /**
   * Sets the value, clamped to the range, and tells the listeners if it changed.
   *
   * @param v The new value.
   * @returns This slider.
   */
  set(v: number): this {
    const next = Math.min(this._max, Math.max(this._min, Number(v)));
    if (next === this._value) return this;
    this._value = next;
    this._label._set("text", String(next));
    for (const fn of this._changes) fn(next);
    dispatchEvent(this, { type: "change", target: this, value: next, stopPropagation() {} });
    return this;
  }

  /**
   * Binds the value. A bound `value` drives the label's text, formatted with the step's decimals
   * (the label is the slider's readout). Setting the value by `set` still updates the label, and
   * the buttons count from the last value set, not the bound one.
   *
   * @param prop `value`, or any other property as {@link Element.bind} takes it.
   * @param source The data source, or a computed value.
   * @returns This slider.
   */
  bind(prop: string, source: string | Computed): this {
    if (prop !== "value") return super.bind(prop, source);
    const dp = Math.min(3, (String(this._step).split(".")[1] || "").length);
    this._label.bind("text", source instanceof Computed
      ? new Computed(`fmt(${source.expr}, ${dp})`, source.vars)
      : new Computed(`fmt(v, ${dp})`, { v: source }));
    return this;
  }

  /**
   * Calls `fn` with the new value whenever it changes.
   *
   * @param fn The listener.
   * @returns This slider.
   */
  onChange(fn: (v: number) => void): this {
    this._changes.push(fn);
    return this;
  }
}

/**
 * A slider.
 *
 * @param p Props, as {@link SliderElement}.
 * @returns The slider.
 */
export function Slider(p: Record<string, any> = {}): SliderElement {
  return new SliderElement(p);
}

/**
 * A two-axis joystick. There is no native joystick on the host, so it draws its two readings as
 * text. A package that needs a real joystick must give it a fallback (GMCP+ section 3.2.4).
 *
 * @degrades Draws as the two axis readings as text.
 */
export class JoystickElement extends Element {
  private _x = 0;
  private _y = 0;

  /**
   * @param p Props, such as `label`.
   */
  constructor(p: Record<string, any> = {}) {
    super("label", "label", frameProps(p));
    reportDegraded("widget", "joystick", "unsupported_widget");
    if (p.label) this._set("tip", String(p.label));
    this._draw();
  }

  /** The horizontal reading, from -100 to 100. */
  get x(): number {
    return this._x;
  }

  /** The vertical reading, from -100 to 100. */
  get y(): number {
    return this._y;
  }

  /**
   * Sets both readings.
   *
   * @param x The horizontal reading, -100 to 100.
   * @param y The vertical reading, -100 to 100.
   * @returns This joystick.
   */
  set(x: number, y: number): this {
    this._x = Math.max(-100, Math.min(100, Math.round(x)));
    this._y = Math.max(-100, Math.min(100, Math.round(y)));
    this._draw();
    return this;
  }

  private _draw(): void {
    this._set("text", `X ${String(this._x).padStart(4)}  Y ${String(this._y).padStart(4)}`);
  }
}

/**
 * A joystick.
 *
 * @param p Props, as {@link JoystickElement}.
 * @returns The joystick.
 */
export function Joystick(p: Record<string, any> = {}): JoystickElement {
  return new JoystickElement(p);
}

/**
 * A panel of named lights, each on or off. There is no native lights widget, so it draws each
 * light as a text marker.
 *
 * @degrades Draws each light as `●` (on) or `○` (off) in a label.
 */
export class LightsElement extends Element {
  private _lights = new Map<string, boolean>();

  /**
   * @param p Props: `names`, the lights to start with, all off.
   */
  constructor(p: Record<string, any> = {}) {
    super("label", "label", frameProps(p));
    reportDegraded("widget", "lights", "unsupported_widget");
    for (const n of (p.names as string[]) || []) this._lights.set(n, false);
    this._draw();
  }

  /**
   * Turns a light on or off, adding it if it is new.
   *
   * @param name The light's name.
   * @param on Whether it is on.
   * @returns This panel.
   */
  set(name: string, on: boolean): this {
    this._lights.set(name, !!on);
    this._draw();
    return this;
  }

  /**
   * Whether a light is on.
   *
   * @param name The light's name.
   * @returns True if the light is on.
   */
  get(name: string): boolean {
    return this._lights.get(name) === true;
  }

  private _draw(): void {
    this._set("text", [...this._lights].map(([n, on]) => `${on ? "●" : "○"} ${n}`).join("   "));
  }
}

/**
 * A panel of named lights.
 *
 * @param p Props, as {@link LightsElement}.
 * @returns The panel.
 */
export function Lights(p: Record<string, any> = {}): LightsElement {
  return new LightsElement(p);
}

/**
 * A forward view of contacts: a table of the contacts a view's data package provides. There is no
 * native viewscreen, so the contacts draw as a table, which every host can show.
 *
 * @degrades Draws the contacts as a table (`contacts` rows), not as a drawn view.
 * @param p Props: `contacts` (the rows), plus the table's props.
 * @returns The viewscreen.
 */
export function Viewscreen(p: Record<string, any> = {}): Element {
  const { contacts, ...rest } = p;
  reportDegraded("widget", "viewscreen", "unsupported_widget");
  return Table({ items: contacts || [], columns: ["id", "name", "bearing", "range"], ...rest });
}
