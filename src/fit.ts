// SPDX-License-Identifier: GPL-3.0-or-later
// fit: what a host that refuses a whole window for one thing a widget lacks (`abi.strictProps`, WaypointMU) is
// allowed to be sent. Each thing is mapped to the host's equivalent where there is one, else left out and reported
// under a stable code (docs/layout.md, "What a strict host is sent"). The twin of cairn-lua's src/fit.lua; the
// table is the catalogue of waypointmu/ui.

import { abi } from "./host";
import { note } from "./report";

interface Prop { kind: string; required: boolean; values?: string[] }

// One widget's props: `name:kind`, kinds s(tring), n(umber), b(ool), l(ist), o(bject), a(ny); `=a|b` is a string
// that must be one of these; `*` marks a prop the host requires.
function spec(text: string): Map<string, Prop> {
  const out = new Map<string, Prop>();
  for (const word of text.split(" ").filter(Boolean)) {
    const i = word.indexOf(":");
    let kind = word.slice(i + 1);
    const required = kind.endsWith("*");
    if (required) kind = kind.slice(0, -1);
    out.set(word.slice(0, i), kind.startsWith("=") ? { kind: "s", required, values: kind.slice(1).split("|") } : { kind, required });
  }
  return out;
}

const COMMON = spec("id:s label:s tone:=ok|warn|alert|accent|dim tip:s show_if:s style:o a11y:o live:=off|polite|assertive "
  + "vars:o scope:o variants:o role:s enabled:b anim:o drawn:o menu:l");

const LIST = "rows:a* columns:l selectable:b sort:a";
const WIDGETS = new Map<string, Map<string, Prop>>(Object.entries({
  stack: "", grid: "", row: "", col: "", textport: "",
  tabs: "selected:a",
  split: "dir:=row|col ratio:n resizable:b",
  frame: "elbows:l top:l bottom:l nav:l log:b expanded:b current:s",
  label: "text:a image:a align:=left|center|right hover:o click:b",
  button: "text:a* enabled:b hold_ms:n key:s state:=up|down",
  gauge: "value:a* max:n text:s orientation:=horizontal|vertical|goofy|batty gradient:a fill:a min:n frac:n dir:=ltr|rtl|btt|ttb front:o back:o",
  graph: "value:a* samples:n min:n max:n",
  console: "lines:l wrap:b max:n font:s cmdline:b stamps:b times:l",
  log: "rows:l kinds:a max:n",
  list: LIST, table: LIST,
  tree: "nodes:l expanded:a",
  input: "value:a placeholder:s secret:b",
  image: "src:a alt:s* fit:s animate:b",
  canvas: "ops:l alt:s viewBox:l layers:l hits:l boxes:a fonts:l cells:l",
  editor: "value:s lang:s grammar:o completions:l diagnostics:l readonly:b wrap:b tabsize:n",
  menubar: "menus:l", statusbar: "segments:l",
  elbow: "corner:=tl|tr|bl|br color:s text:a thickness:n",
  band: "segments:l text:a color:s edge:=top|bottom",
  radar: "contacts:a rings:n kind:=dish|square range:n heading:n",
  scene: "layers:l entities:a alt:s size:o",
  map: "rooms:a links:a here:a zoom:n",
}).map(([name, text]) => [name, spec(text)] as [string, Map<string, Prop>]));

/** True on a host that refuses what it does not know. @internal */
export const strict = (): boolean => Boolean((abi as any).strictProps);

/** What an element's reports and mappings need of it. @internal */
export interface Fitted {
  readonly widget: string;
  _as?: string;
  _tint?: Record<string, unknown>;
  _props: Record<string, any>;
  _bind: Record<string, string>;
}

/** Reports one thing of an element under a stable code. @internal */
export function noteOf(code: string, el: any, what: string): void {
  note(code, `${el._as || el.widget}.${what}`);
}

const propOf = (widget: string, prop: string): Prop | undefined => WIDGETS.get(widget)!.get(prop) || COMMON.get(prop);

// The prop of this widget that means the same as `prop`.
function equivalent(el: Fitted, prop: string): string | undefined {
  const w = WIDGETS.get(el.widget)!;
  const free = (to: string): boolean => el._props[to] === undefined && el._bind[to] === undefined;
  if (prop === "value" && w.has("text") && !w.has("value") && free("text")) return "text";
  if (prop === "title" && free("label")) return "label";
  if ((prop === "items" || prop === "contacts") && w.has("rows")) return "rows";
  if ((prop === "items" || prop === "rows") && w.has("nodes")) return "nodes";
  return undefined;
}

// The value as the kind the host wants, or undefined when it cannot be made one.
function coerce(p: Prop, v: any): any {
  const t = typeof v;
  switch (p.kind) {
    case "a": return v;
    case "n":
      if (t === "number") return Number.isFinite(v) ? v : undefined;
      return t === "string" && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : undefined;
    case "b":
      if (t === "boolean") return v;
      return v === "true" ? true : v === "false" ? false : undefined;
    case "s":
      if (t === "number" || t === "boolean") v = String(v);
      else if (t !== "string") return undefined;
      return p.values && !p.values.includes(v) ? undefined : v;
  }
  if (t !== "object" || v === null) return undefined;
  return p.kind === "l" && !Array.isArray(v) ? undefined : v;
}

/**
 * What to send for a prop being set: `[prop, value]`, or undefined for nothing. A colour a widget has no prop for
 * goes into its style.
 * @internal
 */
export function fitProp(el: Fitted, prop: string, value: any): [string, any] | undefined {
  if (!WIDGETS.has(el.widget)) return [prop, value];
  const p = propOf(el.widget, prop);
  if (!p) {
    if (value === undefined || value === null) return undefined;
    if ((prop === "color" || prop === "fill") && typeof value !== "object") {
      el._tint = { ...el._tint, [prop]: value };
      return ["style", { ...(el._props.style || {}), [prop]: value }];
    }
    const to = equivalent(el, prop);
    if (to) return fitProp(el, to, value);
    // A console follows by itself.
    if (prop === "follow" && (value === true || value === "true") && (el.widget === "console" || el.widget === "log")) return undefined;
    noteOf("PROP_DROPPED", el, prop);
    return undefined;
  }
  if (value === undefined || value === null) return [prop, value];
  let v = coerce(p, value);
  if (v === undefined) {
    noteOf("VALUE_DROPPED", el, prop);
    return undefined;
  }
  if (prop === "style" && el._tint) v = { ...el._tint, ...v };
  return [prop, v];
}

/** The prop to bind, or undefined when the widget has none it can be bound to. @internal */
export function fitBind(el: Fitted, prop: string): string | undefined {
  if (!WIDGETS.has(el.widget) || propOf(el.widget, prop)) return prop;
  const to = equivalent(el, prop);
  if (to) return to;
  noteOf("BIND_DROPPED", el, prop);
  return undefined;
}

/** A layout hint as the host reads it, or undefined. @internal */
export function fitHint(el: Fitted, key: string, value: any): any {
  let v: any = value;
  if (key === "order") v = Number.isFinite(Number(value)) ? Math.floor(Number(value)) : undefined;
  else if (key === "collapse") v = coerce({ kind: "b", required: false }, value);
  else if (typeof value !== "string") v = undefined;
  if (v === undefined) noteOf("VALUE_DROPPED", el, key);
  return v;
}

const ALWAYS = ["change", "show", "hide", "menu"];

/**
 * Fits a node about to be sent: what the host requires is filled in, and actions on events the widget does not
 * have are left out.
 * @internal
 */
export function fitNode(el: Fitted, n: any, events: string[]): any {
  const w = WIDGETS.get(el.widget);
  if (!w) return n;
  for (const [prop, p] of w) {
    if (!p.required || n.props[prop] !== undefined || n.bind?.[prop]) continue;
    if (prop === "text") n.props[prop] = n.props.label ?? "";
    else if (prop === "value") n.props[prop] = 0;
    else if (prop === "alt") n.props[prop] = "image";
    else n.props[prop] = [];
    noteOf("REQUIRED_FILLED", el, prop);
  }
  for (const ev of Object.keys(n.on).sort()) {
    if (events.includes(ev) || ALWAYS.includes(ev)) continue;
    delete n.on[ev];
    noteOf("EVENT_DROPPED", el, ev);
  }
  return n;
}
