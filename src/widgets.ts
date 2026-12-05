// SPDX-License-Identifier: GPL-3.0-or-later
// widgets: The widget set: Console, Label, Gauge, Button, Input, List, Tree, Table, Map, Radar, Image, Scene, Editor, Menubar, Statusbar, Elbow, Band.

import { hooks } from "./core";
import { Verb } from "./data";
import { Element, accessors } from "./element";

// ---------------------------------------------------------------------------------------------
// Widgets.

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
  clear(): this {
    this._lines = [];
    this._set("lines", []);
    return this;
  }
}

export function Console(p: Record<string, any> = {}): ConsoleElement {
  return new ConsoleElement("console", "console", p, { scrollback: "max" });
}

export function Label(p: Record<string, any> = {}): Element {
  return new Element("label", "label", p);
}

export function Gauge(p: Record<string, any> = {}): Element {
  const { vertical, ...rest } = p;
  const g = new Element("gauge", "gauge", { value: 0, ...rest });
  if (vertical) g._apply("orient", "v");
  return g;
}

export function Button(p: Record<string, any> = {}): Element {
  const { role, ...rest } = p;
  const b = new Element("button", "button", rest);
  if (role) b._apply("style", { ...(rest.style || {}), fill: role });
  return b;
}

export function Input(p: Record<string, any> = {}): Element {
  return new Element("input", "input", p);
}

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

export function Tree(p: Record<string, any> = {}): Element {
  const { items, item, ...rest } = p;
  return new Element("tree", "tree", { nodes: rows(items || [], item), ...rest }, { items: "nodes" });
}

export function Table(p: Record<string, any> = {}): Element {
  const { items, ...rest } = p;
  return new Element("table", "table", { rows: items || [], ...rest }, { items: "rows" });
}

export function Map_(p: Record<string, any> = {}): Element {
  return new Element("map", "map", p);
}

export function Radar(p: Record<string, any> = {}): Element {
  return new Element("radar", "radar", p);
}

export function Image(p: Record<string, any>): Element {
  if (!p || !p.alt) throw new Error("Image needs alt text");
  return new Element("image", "image", p);
}

export function Scene(p: Record<string, any>): Element {
  return new Element("scene", "scene", { alt: "", ...p });
}

export function Editor(p: Record<string, any> = {}): Element {
  return new Element("editor", "editor", p, { language: "lang" });
}

export function Menubar(menus: any[]): Element {
  return new Element("menubar", "menubar", { menus });
}

export function Statusbar(segments: any[]): Element {
  return new Element("statusbar", "statusbar", { segments });
}

export function Elbow(p: Record<string, any> = {}): Element {
  return new Element("elbow", "elbow", p);
}

export function Band(p: Record<string, any> = {}): Element {
  return new Element("band", "band", p);
}

accessors(Element, ["text", "value", "max", "items", "fill", "color", "placeholder", "contacts", "lines", "src", "alt"]);


hooks.label = Label;
