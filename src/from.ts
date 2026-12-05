// SPDX-License-Identifier: GPL-3.0-or-later
// from: Plain object trees: build objects from a spec.

import { Frame, Grid, Stack, Tabs } from "./containers";
import { Child, Element } from "./element";
import { Band, Button, Console, Editor, Elbow, Gauge, Image, Input, Label, List, Map_, Radar, Scene, Table, Tree } from "./widgets";
import { Window } from "./window";
import { wm } from "./wm";

// ---------------------------------------------------------------------------------------------
// Plain object trees.

/** @internal Shared between modules; not part of the public API. */
export const factories: Record<string, (p: any, ...c: Child[]) => Element> = {
  stack: Stack,
  grid: Grid,
  tabs: Tabs,
  frame: Frame,
  console: Console,
  label: Label,
  gauge: Gauge,
  button: Button,
  input: Input,
  list: List,
  tree: Tree,
  table: Table,
  map: Map_,
  radar: Radar,
  image: Image,
  scene: Scene,
  editor: Editor,
  elbow: Elbow,
  band: Band,
};

/** Builds objects from a plain object tree ({ window: {...}, children: [...] }) and returns the root. */
export function from(spec: any): Element | Window {
  const kids = (spec.children || []).map((c: any) => from(c));
  if (spec.window) return wm.window(spec.window, ...kids);
  const kind = Object.keys(spec).find((k) => factories[k]);
  if (!kind) throw new Error("wpmu.ui.from: unknown element " + JSON.stringify(Object.keys(spec)));
  const el = factories[kind](spec[kind] || {}, ...kids);
  for (const prop of Object.keys(spec.bind || {})) el.bind(prop, spec.bind[prop]);
  return el;
}
