// SPDX-License-Identifier: GPL-3.0-or-later
// containers: Stack, Grid, Split, Tabs and Frame: containers that lay out their children.

import { UIEvent } from "./core";
import { Child, Container } from "./element";
import { wm } from "./wm";

// ---------------------------------------------------------------------------------------------
// Containers.

/**
 * A stack: children in a column, or in a row with `dir: "row"`.
 * @param props Layout and style props, plus `dir`.
 * @param c The children.
 * @returns The container.
 */
export function Stack(props: Record<string, any> = {}, ...c: Child[]): Container {
  const { dir, ...rest } = props;
  const s = new Container("stack", "stack", rest);
  s._apply("layout", {});
  (s as any)._layout.dir = dir === "row" ? "row" : "col";
  return s.add(...c);
}

/**
 * A grid: children flow into columns.
 * @param props Layout and style props, plus `cols` (a count, or a template string).
 * @param c The children.
 * @returns The container.
 */
export function Grid(props: Record<string, any> = {}, ...c: Child[]): Container {
  const { cols, ...rest } = props;
  const g = new Container("grid", "grid", rest);
  const n = typeof cols === "number" ? cols : String(cols || "").trim().split(/\s+/).filter(Boolean).length || 2;
  (g as any)._layout.dir = "grid";
  (g as any)._layout.cols = Math.floor(n);
  return g.add(...c);
}

/**
 * Two children side by side or stacked, with a divider between them.
 * @param props Props, including `dir` (`row` or `column`).
 * @param a The first child.
 * @param b The second child.
 * @returns The container.
 */
export function Split(props: Record<string, any>, a: Child, b: Child): Container {
  const s = new Container("split", "split", { ...props, dir: props.dir === "column" ? "col" : props.dir || "row" });
  return s.add(a, b);
}

/** Pictures at places: `viewBox` and `layers` (`{ key, x, y, w, h, svg | png }`), `hits` and `boxes`; change them with `set`. */
export function Canvas(props: Record<string, any> = {}, ...c: Child[]): Container {
  const canvas = new Container("canvas", "canvas", props);
  canvas.add(...c);
  return canvas;
}

/**
 * Pages of which one is shown at a time.
 * @param props Props.
 * @param pages The pages, in order.
 * @returns The container.
 */
export function Tabs(props: Record<string, any> = {}, ...pages: Child[]): Container {
  return new Container("tabs", "tabs", props).add(...pages);
}

/** Themed chrome around a screen: LCARS elbows, bands and nav pills, or a plain border.
 * Strings in top/bottom are templates: {name} reads the frame's vars (bind("vars", ...)). */
export function Frame(props: Record<string, any> = {}, ...c: Child[]): Container {
  const f = new Container("frame", "frame", props);
  f.on("select", (e: UIEvent) => {
    if (typeof e.value === "string") wm.show(e.value);
  });
  return f.add(...c);
}
