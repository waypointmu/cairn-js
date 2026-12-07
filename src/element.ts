// SPDX-License-Identifier: GPL-3.0-or-later
// element: Lengths, the Element base class and Container.

import { tween, effect as runEffect, AnimHandle } from "./anim";
import type { TweenOptions, EffectOptions } from "./anim";
import { Handler, UIEvent, byNode, dispatcher, eventsOf, hooks, queue, registry } from "./core";
import { Computed, Verb, data } from "./data";
import { CairnError } from "./errors";
import { abi } from "./host";
import { reportDegraded } from "./report";
import { fitBind, fitHint, fitNode, fitProp, noteOf, strict } from "./fit";

declare function queueMicrotask(fn: () => void): void;

/** The events every element is subscribed to on the host: a value change, and show and hide. */
const LIFECYCLE_EVENTS = ["change", "show", "hide"];

/** The element states of GMCP+ section 3.2.17. */
export const STATES = ["hover", "down", "focus", "selected"] as const;

// ---------------------------------------------------------------------------------------------
// Lengths, layout and props.

/** @internal Shared between modules; not part of the public API. */
export type Length = number | string;
/** @internal Shared between modules; not part of the public API. */
export interface Size {
  w?: Length;
  h?: Length;
}

/** @internal Shared between modules; not part of the public API. */
export function len(v: Length | undefined): string | undefined {
  if (v === undefined || v === null) return undefined;
  return typeof v === "number" ? `${v}c` : String(v);
}

/** @internal Shared between modules; not part of the public API. */
export const layoutKeys = ["size", "min", "max", "grow", "gap", "pad", "overflow", "collapse", "order"];

/** @internal Shared between modules; not part of the public API. */
export let seq = 0;

/** The next number in the shared id sequence. */
export function nextSeq(): number {
  return ++seq;
}

/** The shared base of everything inside a window. */
export class Element {
  /**
   * The node's identifier. Unique within its tree.
   */
  readonly id: string;
  /**
   * The element kind the host draws, such as `label` or `gauge`.
   */
  readonly kind: string;
  /**
   * The catalogue widget the kind renders as.
   */
  readonly widget: string;
  /**
   * The container this node is in, or null at the top.
   */
  parent: Container | null = null;
  _tree: string | null = null;
  protected _props: Record<string, any> = {};
  protected _layout: Record<string, any> = {};
  protected _bind: Record<string, string> = {};
  protected _scope: Record<string, string> = {};
  protected _on: Record<string, any> = {};
  protected _handlers = new Map<string, Handler[]>();
  protected _map: Record<string, string>;
  /** @internal The layout's name for the widget, for reports. */
  _as?: string;
  /** @internal Colours kept in the style, for a widget without a prop for them. */
  _tint?: Record<string, unknown>;
  /** @internal The overrides for each state, by name (see `state`). */
  _states: Record<string, Record<string, any>> = {};
  private _hovered = false;
  private _saved: Record<string, any> = {};
  private _hoverWired = false;

  constructor(kind: string, widget: string, props: Record<string, any> = {}, map: Record<string, string> = {}) {
    this.kind = kind;
    this.widget = widget;
    this._map = map;
    this.id = props.id !== undefined ? String(props.id) : `_${kind}${++seq}`;
    registry.set(this.id, this);
    // On a strict host in one order, as cairn-lua, so that what is reported is the same every time.
    for (const k of strict() ? Object.keys(props).sort() : Object.keys(props)) {
      if (k !== "id") this._apply(k, props[k]);
    }
  }

  // --- property plumbing ---

  /** Maps an API property to node changes; returns patches when mounted. */
  _apply(k: string, v: any): any[] {
    const ps: any[] = [];
    const id = this.id;
    const setProp = (prop: string, value: any) => {
      if (value instanceof Computed) return bindProp(prop, value);
      if (strict()) {
        const f = fitProp(this as any, prop, value);
        if (!f) return;
        [prop, value] = f;
      }
      if (value === undefined) delete this._props[prop];
      else this._props[prop] = value;
      ps.push({ op: "set_prop", node: id, prop, value: value === undefined ? null : value });
    };
    const bindProp = (prop: string, src: string | Computed) => {
      if (strict()) {
        const to = fitBind(this as any, prop);
        if (to === undefined) return;
        prop = to;
      }
      let path: string;
      if (src instanceof Computed) {
        path = "=" + src.expr;
        if (Object.keys(src.vars).length) {
          Object.assign(this._scope, src.vars);
          this._props.scope = { ...this._scope };
          ps.push({ op: "set_prop", node: id, prop: "scope", value: this._props.scope });
        }
      } else {
        path = src;
      }
      this._bind[prop] = path;
      ps.push({ op: "bind", node: id, prop, value: path });
    };
    const setLayout = () => ps.push({ op: "set_layout", node: id, layout: { ...this._layout } });
    if (strict() && (k === "variants" || k === "layout") && v !== undefined && v !== null && typeof v !== "object") {
      noteOf("VALUE_DROPPED", this, k);
      return ps;
    }
    switch (k) {
      case "visible":
        this._layout.hidden = !v;
        setLayout();
        break;
      case "layout":
        for (const lk of Object.keys(v || {})) this._apply(lk, v[lk]).forEach((p) => ps.push(p));
        break;
      case "size":
        if (v?.w !== undefined) this._layout.w = len(v.w);
        if (v?.h !== undefined) this._layout.h = len(v.h);
        setLayout();
        break;
      // A number is the widget's own prop (a gauge's range); a table is the layout bounds.
      case "min":
        if (typeof v !== "object" || v === null) {
          setProp(this._map[k] || k, v);
          break;
        }
        if (v?.w !== undefined) this._layout.min_w = len(v.w);
        if (v?.h !== undefined) this._layout.min_h = len(v.h);
        setLayout();
        break;
      case "max":
        if (typeof v !== "object" || v === null) {
          setProp(this._map[k] || k, v);
          break;
        }
        if (v?.w !== undefined) this._layout.max_w = len(v.w);
        if (v?.h !== undefined) this._layout.max_h = len(v.h);
        setLayout();
        break;
      case "grow":
        this._layout.weight = Number(v);
        setLayout();
        break;
      case "gap":
      case "pad":
        this._layout[k] = len(v);
        setLayout();
        break;
      case "anchor":
        // A node on a layout's art takes the bounds of the art group it names (GMCP+ 3.2.2, `anchor`).
        this._layout.anchor = String(v);
        setLayout();
        break;
      case "overflow":
      case "collapse":
      case "order":
        if (strict()) v = fitHint(this as any, k, v);
        if (strict() && v === undefined) break;
        this._layout[k] = v;
        setLayout();
        break;
      case "tooltip":
        setProp("tip", v);
        break;
      case "style": {
        const style: Record<string, any> = {};
        for (const sk of Object.keys(v || {})) {
          const sv = v[sk];
          if (sv instanceof Computed || (typeof sv === "string" && /^(gmcp|data|var|cmcp):/.test(sv))) {
            bindProp(sk === "fill" || sk === "color" ? sk : "style_" + sk, sv); // computed styles bind a prop the widget has
          } else {
            style[sk] = sv;
          }
        }
        setProp("style", style);
        break;
      }
      case "variants": {
        const out: Record<string, any> = {};
        for (const vk of Object.keys(v || {})) {
          const o: Record<string, any> = {};
          for (const pk of Object.keys(v[vk] || {})) o[this._map[pk] || pk] = v[vk][pk];
          out[vk] = o;
        }
        setProp("variants", out);
        break;
      }
      case "verb":
        if (v instanceof Verb) this._setVerb(v);
        else setProp("verb", v);
        break;
      default:
        setProp(this._map[k] || k, v);
    }
    return ps;
  }

  _setVerb(v: Verb): void {
    const ev = this.widget === "list" || this.widget === "tree" || this.widget === "table" ? "select" : "click";
    const args: Record<string, unknown> = {};
    for (const k of Object.keys(v.args)) args[k] = v.args[k];
    this._on[ev] = { command: v.template, args };
    if (this._tree) this._replace();
  }

  /** Replaces this node (after a change to its actions). */
  _replace(): void {
    if (this._tree) queue(this._tree, { op: "replace", node: this.id, sub: this._node() });
  }

  _get(k: string): any {
    if (k === "visible") return !this._layout.hidden;
    if (k === "tooltip") return this._props.tip;
    return this._props[this._map[k] || k];
  }

  _set(k: string, v: any): void {
    const ps = this._apply(k, v);
    if (this._tree && ps.length) queue(this._tree, ...ps);
  }

  /** Sets several properties in one patch. (Typed `any` so a slider, joystick and lights can set a value.) */
  set(props: any, ..._more: any[]): this {
    for (const k of Object.keys(props)) this._set(k, props[k]);
    return this;
  }

  /** Binds a property to live data ("gmcp:Char.Vitals.hp", "data:ops.target", "var:x", "cmcp:...")
   * or a computed value; it is evaluated natively whenever the data changes. */
  bind(prop: string, source: string | Computed): this {
    let uiProp = prop === "items" ? this._map.items || "rows" : this._map[prop] || prop;
    if (strict()) {
      const to = fitBind(this as any, uiProp);
      if (to === undefined) return this;
      uiProp = to;
    }
    let path: string;
    const ps: any[] = [];
    if (source instanceof Computed) {
      path = "=" + source.expr;
      if (Object.keys(source.vars).length) {
        Object.assign(this._scope, source.vars);
        this._props.scope = { ...this._scope };
        ps.push({ op: "set_prop", node: this.id, prop: "scope", value: this._props.scope });
      }
    } else {
      path = source;
    }
    this._bind[uiProp] = path;
    ps.push({ op: "bind", node: this.id, prop: uiProp, value: path });
    if (this._tree) queue(this._tree, ...ps);
    return this;
  }

  /**
   * Removes a binding from a property.
   * @param prop The property name.
   * @returns This node.
   */
  unbind(prop: string): this {
    const uiProp = this._map[prop] || prop;
    delete this._bind[uiProp];
    if (this._tree) queue(this._tree, { op: "bind", node: this.id, prop: uiProp, value: "" });
    return this;
  }

  /** Listens to an event (chainable); events bubble from the element through its containers to the
   * window and the WindowManager. off(ev, fn) removes the listener. */
  on(ev: string, fn: Handler): this {
    let l = this._handlers.get(ev);
    if (!l) {
      l = [];
      this._handlers.set(ev, l);
    }
    l.push(fn);
    return this;
  }

  /**
   * Removes an event listener.
   * @param ev The event name.
   * @param fn The listener to remove.
   * @returns This node.
   */
  off(ev: string, fn: Handler): this {
    const l = this._handlers.get(ev);
    const i = l ? l.indexOf(fn) : -1;
    if (i >= 0) l!.splice(i, 1);
    return this;
  }

  _emit(e: UIEvent): void {
    for (const fn of this._handlers.get(e.type) || []) fn(e);
    // `press` was the name for `click` before GMCP+ 3.2.4 fixed it; listeners on it still hear clicks.
    if (e.type === "click") for (const fn of this._handlers.get("press") || []) fn(e);
  }

  /**
   * Sets the property overrides for one state of this element (GMCP+ section 3.2.17). On a host that
   * draws states (`abi.el.setState` is present), the host applies them. Otherwise hover is emulated: the
   * overrides are applied on hover and the previous values are restored on leave, through the same
   * setter as `el.<prop>`. `down`, `focus` and `selected` have no effect without host support.
   *
   * @param name One of `hover`, `down`, `focus`, `selected`.
   * @param props The property values the state sets, by name.
   * @returns This node.
   * @throws {CairnError} `UNKNOWN_STATE` for another name.
   *
   * @example
   * btn.state("hover", { style: { fill: "accent" } });
   */
  state(name: string, props: Record<string, any>): this {
    if (!(STATES as readonly string[]).includes(name)) throw new CairnError("UNKNOWN_STATE", `unknown state: ${name}`);
    this._states[name] = { ...(this._states[name] || {}), ...props };
    if (abi.el.setState !== undefined) {
      if (this._tree) this._sendStates();
    } else if (name === "hover") {
      if (!this._hoverWired) {
        this._hoverWired = true;
        // Only the element the event names reacts; the same event bubbles to its containers.
        this.on("hover", (e: UIEvent) => { if (e.target === this) this._hover(true); });
        this.on("leave", (e: UIEvent) => { if (e.target === this) this._hover(false); });
      }
      if (this._tree) this._replace(); // the node now subscribes to hover and leave
    }
    return this;
  }

  /** Applies the hover overrides, or restores the values they replaced. @internal */
  _hover(on: boolean): void {
    const over = this._states.hover || {};
    if (on && !this._hovered) {
      this._hovered = true;
      this._saved = {};
      for (const k of Object.keys(over)) this._saved[k] = this._get(k);
      for (const k of Object.keys(over)) this._set(k, over[k]);
    } else if (!on && this._hovered) {
      this._hovered = false;
      for (const k of Object.keys(this._saved)) this._set(k, this._saved[k]);
      this._saved = {};
    }
  }

  /**
   * Sends the element's `states` map (the overrides of each state, by name) to the host, by the
   * element's name. Sent in a microtask, after the patches that create the node are flushed.
   * @internal
   */
  _sendStates(): void {
    const id = this.id;
    const states = { ...this._states };
    queueMicrotask(() => abi.el.set(id, { states }));
  }

  /** Per-display adaptations: { tui: {...}, reader: {...}, narrow: {...}, gui: {...} }, chosen by the engine. */
  variants(v: Record<string, Record<string, any>>): this {
    this._set("variants", v);
    return this;
  }

  /**
   * Animates properties of this node from their current values to the given ones (GMCP+
   * section 3.2.17). The renderer steps it; no script runs per frame.
   *
   * The legacy form `animate(prop, value, ms, ease)` is kept for one cairn version.
   *
   * @param to The property values to reach, by name.
   * @param opts Timing and easing (see {@link TweenOptions}).
   * @returns The handle.
   * @throws {CairnError} `UNKNOWN_EASING` or `LIMIT_EXCEEDED`.
   *
   * @example
   * el.animate({ opacity: 0 }, { ms: 300, ease: "outCubic" });
   */
  animate(...args: any[]): AnimHandle {
    if (typeof args[0] === "string") {
      const [prop, value, ms, ease] = args;
      return tween(this, { [prop]: value }, { ms: Number(ms ?? 200), ease: ease && ease !== "ease" ? ease : undefined });
    }
    return tween(this, args[0], args[1] ?? {});
  }

  /**
   * Plays a standard effect on this node (GMCP+ section 3.2.17).
   *
   * @param name One of the six standard effects.
   * @param opts The period, the total time and a done listener.
   * @returns The handle.
   * @throws {CairnError} `UNKNOWN_EFFECT`.
   *
   * @example
   * el.effect("pulse", { period: 1000 });
   */
  effect(name: string, opts: EffectOptions = {}): AnimHandle {
    return runEffect(this, name, opts);
  }

  /**
   * Sets properties at once. Called by the animation module when the host cannot animate, so
   * the node shows its end state.
   *
   * @param props The property values, by name.
   * @internal
   */
  _tweenFallback(props: Record<string, unknown>): void {
    for (const k of Object.keys(props)) this._set(this._map[k] || k, props[k]);
  }

  /** Unmounts and frees the element. */
  dispose(): void {
    if (this.parent) this.parent.remove(this);
    this._unmount();
    registry.delete(this.id);
  }

  _node(): any {
    const on: Record<string, any> = {};
    for (const ev of eventsOf(this.widget)) on[ev] = { callback: dispatcher() };
    for (const ev of LIFECYCLE_EVENTS) on[ev] = { callback: dispatcher() };
    for (const ev of Object.keys(this._on)) on[ev] = { ...(on[ev] || {}), ...this._on[ev] };
    // Emulated hover (no host states) needs the host's hover and leave events for this node.
    if (abi.el.setState === undefined && this._states.hover) {
      on.hover = { callback: dispatcher() };
      on.leave = { callback: dispatcher() };
    }
    const n: any = { id: this.id, widget: this.widget, props: { ...this._props }, on };
    if (Object.keys(this._bind).length) n.bind = { ...this._bind };
    if (Object.keys(this._layout).length) n.layout = { ...this._layout };
    return strict() ? fitNode(this as any, n, eventsOf(this.widget)) : n;
  }

  _mount(tree: string): void {
    this._tree = tree;
    byNode.set(tree + "|" + this.id, this);
    if (abi.el.setState !== undefined && Object.keys(this._states).length) this._sendStates();
  }

  _unmount(): void {
    if (this._tree) byNode.delete(this._tree + "|" + this.id);
    this._tree = null;
  }
}

/** Defines get/set accessors that read and patch props. */
export function accessors(cls: any, names: string[]): void {
  for (const n of names) {
    Object.defineProperty(cls.prototype, n, {
      get(this: Element) {
        return this._get(n);
      },
      set(this: Element, v: any) {
        this._set(n, v);
      },
      configurable: true,
    });
  }
}
accessors(Element, ["visible", "enabled", "label", "role", "tooltip", "style"]);

/** @internal Shared between modules; not part of the public API. */
export type Child = Element | string | null | undefined | false;

/** @internal Shared between modules; not part of the public API. */
export function toElement(c: Child): Element | null {
  if (!c) return null;
  if (typeof c === "string") return hooks.label({ text: c });
  return c;
}

/** A container of elements. */
export class Container extends Element {
  /**
   * The child nodes, in order.
   */
  readonly children: Element[] = [];

  /**
   * Adds children at the end.
   * @param cs The children.
   * @returns This container.
   */
  add(...cs: Child[]): this {
    for (const c of cs) this.insert(-1, c);
    return this;
  }

  /**
   * Inserts a child at a position.
   * @param index The position; -1 for the end.
   * @param c The child.
   * @returns This container.
   */
  insert(i: number, c: Child): this {
    const el = toElement(c);
    if (!el) return this;
    el.parent = this;
    if (i < 0 || i >= this.children.length) this.children.push(el);
    else this.children.splice(i, 0, el);
    if (this._tree) {
      queue(this._tree, { op: "insert", node: this.id, sub: el._node(), index: i });
      el._mount(this._tree);
    }
    return this;
  }

  /**
   * Removes a child.
   * @param c The child.
   * @returns This container.
   */
  remove(c: Element): this {
    const i = this.children.indexOf(c);
    if (i < 0) return this;
    this.children.splice(i, 1);
    c.parent = null;
    if (this._tree) queue(this._tree, { op: "remove", node: c.id });
    c._unmount();
    return this;
  }

  /**
   * Removes every child.
   * @returns This container.
   */
  clear(): this {
    for (const c of [...this.children]) this.remove(c);
    return this;
  }

  _node(): any {
    const n = super._node();
    n.children = this.children.map((c) => c._node());
    return n;
  }

  _mount(tree: string): void {
    super._mount(tree);
    for (const c of this.children) c._mount(tree);
  }

  _unmount(): void {
    for (const c of this.children) c._unmount();
    super._unmount();
  }

  /** Finds an element of this package by id, below this container. */
  find<T extends Element = Element>(id: string): T | undefined {
    for (const c of this.children) {
      if (c.id === id) return c as T;
      if (c instanceof Container) {
        const f = c.find<T>(id);
        if (f) return f;
      }
    }
    return undefined;
  }
}
