// SPDX-License-Identifier: GPL-3.0-or-later
// element: Lengths, the Element base class and Container.

import { Handler, UIEvent, byNode, dispatcher, eventsOf, hooks, queue, registry } from "./core";
import { Computed, Verb, data } from "./data";

// ---------------------------------------------------------------------------------------------
// Lengths, layout and props.

export type Length = number | string;
export interface Size {
  w?: Length;
  h?: Length;
}

export function len(v: Length | undefined): string | undefined {
  if (v === undefined || v === null) return undefined;
  return typeof v === "number" ? `${v}c` : String(v);
}

export const layoutKeys = ["size", "min", "max", "grow", "gap", "pad", "overflow", "collapse", "order"];

export let seq = 0;

/** The next number in the shared id sequence. */
export function nextSeq(): number {
  return ++seq;
}

/** The shared base of everything inside a window. */
export class Element {
  readonly id: string;
  readonly kind: string;
  readonly widget: string;
  parent: Container | null = null;
  _tree: string | null = null;
  protected _props: Record<string, any> = {};
  protected _layout: Record<string, any> = {};
  protected _bind: Record<string, string> = {};
  protected _scope: Record<string, string> = {};
  protected _on: Record<string, any> = {};
  protected _handlers = new Map<string, Handler[]>();
  protected _map: Record<string, string>;

  constructor(kind: string, widget: string, props: Record<string, any> = {}, map: Record<string, string> = {}) {
    this.kind = kind;
    this.widget = widget;
    this._map = map;
    this.id = props.id !== undefined ? String(props.id) : `_${kind}${++seq}`;
    registry.set(this.id, this);
    for (const k of Object.keys(props)) {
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
      if (value === undefined) delete this._props[prop];
      else this._props[prop] = value;
      ps.push({ op: "set_prop", node: id, prop, value: value === undefined ? null : value });
    };
    const bindProp = (prop: string, src: string | Computed) => {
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
      case "min":
        if (v?.w !== undefined) this._layout.min_w = len(v.w);
        if (v?.h !== undefined) this._layout.min_h = len(v.h);
        setLayout();
        break;
      case "max":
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
      case "overflow":
      case "collapse":
      case "order":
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

  /** Sets several properties in one patch. */
  set(props: Record<string, any>): this {
    for (const k of Object.keys(props)) this._set(k, props[k]);
    return this;
  }

  /** Binds a property to live data ("gmcp:Char.Vitals.hp", "data:ops.target", "var:x", "cmcp:...")
   * or a computed value; it is evaluated natively whenever the data changes. */
  bind(prop: string, source: string | Computed): this {
    const uiProp = prop === "items" ? this._map.items || "rows" : this._map[prop] || prop;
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

  off(ev: string, fn: Handler): this {
    const l = this._handlers.get(ev);
    const i = l ? l.indexOf(fn) : -1;
    if (i >= 0) l!.splice(i, 1);
    return this;
  }

  _emit(e: UIEvent): void {
    for (const fn of this._handlers.get(e.type) || []) fn(e);
  }

  /** Per-display adaptations: { tui: {...}, reader: {...}, narrow: {...}, gui: {...} }, chosen by the engine. */
  variants(v: Record<string, Record<string, any>>): this {
    this._set("variants", v);
    return this;
  }

  /** A transition the renderer runs (no JavaScript per frame). */
  animate(prop: string, to: unknown, ms: number, ease = "ease"): this {
    const anim = { ...(this._props.anim || {}) };
    anim[this._map[prop] || prop] = { to, ms, ease };
    this._set("anim", anim);
    return this;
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
    for (const ev of Object.keys(this._on)) on[ev] = { ...(on[ev] || {}), ...this._on[ev] };
    const n: any = { id: this.id, widget: this.widget, props: { ...this._props }, on };
    if (Object.keys(this._bind).length) n.bind = { ...this._bind };
    if (Object.keys(this._layout).length) n.layout = { ...this._layout };
    return n;
  }

  _mount(tree: string): void {
    this._tree = tree;
    byNode.set(tree + "|" + this.id, this);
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

export type Child = Element | string | null | undefined | false;

export function toElement(c: Child): Element | null {
  if (!c) return null;
  if (typeof c === "string") return hooks.label({ text: c });
  return c;
}

/** A container of elements. */
export class Container extends Element {
  readonly children: Element[] = [];

  add(...cs: Child[]): this {
    for (const c of cs) this.insert(-1, c);
    return this;
  }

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

  remove(c: Element): this {
    const i = this.children.indexOf(c);
    if (i < 0) return this;
    this.children.splice(i, 1);
    c.parent = null;
    if (this._tree) queue(this._tree, { op: "remove", node: c.id });
    c._unmount();
    return this;
  }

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
