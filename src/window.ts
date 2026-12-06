// SPDX-License-Identifier: GPL-3.0-or-later
// window: Windows: surfaces, z-order and focus, managed by the window manager.

import { abi } from "./host";
import { flush, raw, registry } from "./core";
import { Container, Length, Size, len, nextSeq } from "./element";

// ---------------------------------------------------------------------------------------------
// Windows.

/** @internal Shared between modules; not part of the public API. */
export type Surface = "tile" | "dock" | "float" | "tab" | "overlay" | "fullscreen" | "window";

/** @internal Shared between modules; not part of the public API. */
export interface WindowOptions {
  id?: string;
  title?: string;
  surface?: Surface;
  dock?: "left" | "right" | "top" | "bottom";
  tabGroup?: string;
  size?: Size;
  min?: Size;
  max?: Size;
  at?: { x: Length; y: Length };
  resizable?: boolean;
  closable?: boolean;
  minimisable?: boolean;
  snap?: boolean;
  role?: string;
  label?: string;
  variants?: Record<string, Partial<WindowOptions>>;
}

/** @internal Shared between modules; not part of the public API. */
export function specOf(o: WindowOptions): any {
  const size = (s?: Size) => (s ? { w: len(s.w), h: len(s.h) } : undefined);
  const spec: any = { ...o, size: size(o.size), min: size(o.min), max: size(o.max) };
  if (o.at) spec.at = { x: len(o.at.x), y: len(o.at.y) };
  if (o.variants) {
    spec.variants = {};
    for (const k of Object.keys(o.variants)) spec.variants[k] = specOf(o.variants[k] as WindowOptions);
  }
  return spec;
}

/** A window: a container with a surface, z-order and focus, managed by the WindowManager. */
export class Window extends Container {
  /**
   * The window's id in the window manager.
   */
  windowId: string;
  private _opts: WindowOptions;

  constructor(opts: WindowOptions, existing?: { id: string; tree: string }) {
    // The root node's id is unique per window, so the host can tell two windows' roots apart
    // (animation and element-state calls name a node by id alone). A window with no id of its own
    // yet (the host assigns it in wm.window) gets a generated key here.
    const key = existing ? existing.id : opts.id || `w${nextSeq()}`;
    super("window", "stack", { id: `root:${key}` });
    registry.delete(this.id);
    (this as any)._layout.dir = "col";
    this._opts = { ...opts };
    this.windowId = existing ? existing.id : opts.id || "";
    if (existing) this._mount(existing.tree);
  }

  _open(): this {
    flush();
    const r = abi.wm.window(specOf(this._opts), this._node());
    this.windowId = r.id;
    this._mount(r.tree);
    windows.set(this.windowId, this);
    return this;
  }

  private _info(): any {
    return (abi.wm.info().windows as any[]).find((w) => w.id === this.windowId) || {};
  }

  /**
   * The window's title.
   */
  get title(): string {
    return this._info().title;
  }
  /**
   * Sets the window's title.
   * @param t The title.
   */
  set title(t: string) {
    abi.wm.op(this.windowId, "title", t);
  }
  /**
   * The window's surface (tile, dock, float, tab, overlay, fullscreen or window).
   */
  get surface(): Surface {
    return this._info().surface;
  }
  /**
   * Sets the window's surface.
   * @param s The surface: tile, dock, float, tab, overlay, fullscreen or window.
   */
  set surface(s: Surface) {
    abi.wm.op(this.windowId, "surface", s);
  }
  /**
   * The window's stacking order.
   */
  get z(): number {
    return this._info().z;
  }

  /**
   * Minimises the window.
   * @returns This window.
   */
  minimise(): void {
    abi.wm.op(this.windowId, "minimise");
  }
  /**
   * Restores a minimised or maximised window.
   * @returns This window.
   */
  restore(): void {
    abi.wm.op(this.windowId, "restore");
  }
  /**
   * Maximises the window.
   * @returns This window.
   */
  maximise(): void {
    abi.wm.op(this.windowId, "maximise");
  }
  /**
   * Raises the window above the others.
   * @returns This window.
   */
  raise(): void {
    abi.wm.op(this.windowId, "raise");
  }
  /**
   * Gives the window the focus on a head.
   * @param head The head, optional.
   * @returns This window.
   */
  focus(head?: string): void {
    abi.wm.focus(this.windowId, head || "");
  }
  /**
   * Docks the window to an edge of its screen.
   * @param edge `left`, `right`, `top` or `bottom`.
   * @returns This window.
   */
  dockTo(edge: "left" | "right" | "top" | "bottom"): void {
    abi.wm.op(this.windowId, "dock", edge);
  }
  /**
   * Floats the window at a position.
   * @param at The position: `{x, y}`, or null to float where it is.
   * @returns This window.
   */
  float(at?: { x: Length; y: Length }): void {
    abi.wm.op(this.windowId, "float", at ? { x: len(at.x), y: len(at.y) } : null);
  }
  /**
   * Puts the window in a tab group with another window.
   * @param other The other window.
   * @returns This window.
   */
  tabWith(other: Window): void {
    abi.wm.op(this.windowId, "tab", other.windowId);
  }
  /**
   * Closes the window.
   */
  close(): void {
    flush();
    abi.wm.op(this.windowId, "close");
  }

  /** Window variants change its surface, dock or size per display. */
  variants(v: Record<string, Record<string, any>>): this {
    this._opts.variants = v as any;
    abi.wm.op(this.windowId, "spec", specOf(this._opts));
    return this;
  }

  _closed(): void {
    windows.delete(this.windowId);
    this._unmount();
    this._emit({ type: "close", target: this, value: null, stopPropagation() {} });
  }
}

/** @internal Shared between modules; not part of the public API. */
export const windows = new Map<string, Window>();
