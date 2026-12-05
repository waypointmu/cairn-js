// SPDX-License-Identifier: GPL-3.0-or-later
// window: Windows: surfaces, z-order and focus, managed by the window manager.

import { abi } from "./host";
import { flush, raw, registry } from "./core";
import { Container, Length, Size, len } from "./element";

// ---------------------------------------------------------------------------------------------
// Windows.

export type Surface = "tile" | "dock" | "float" | "tab" | "overlay" | "fullscreen" | "window";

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
  windowId: string;
  private _opts: WindowOptions;

  constructor(opts: WindowOptions, existing?: { id: string; tree: string }) {
    super("window", "stack", { id: "root" });
    registry.delete("root");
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

  get title(): string {
    return this._info().title;
  }
  set title(t: string) {
    abi.wm.op(this.windowId, "title", t);
  }
  get surface(): Surface {
    return this._info().surface;
  }
  set surface(s: Surface) {
    abi.wm.op(this.windowId, "surface", s);
  }
  get z(): number {
    return this._info().z;
  }

  minimise(): void {
    abi.wm.op(this.windowId, "minimise");
  }
  restore(): void {
    abi.wm.op(this.windowId, "restore");
  }
  maximise(): void {
    abi.wm.op(this.windowId, "maximise");
  }
  raise(): void {
    abi.wm.op(this.windowId, "raise");
  }
  focus(head?: string): void {
    abi.wm.focus(this.windowId, head || "");
  }
  dockTo(edge: "left" | "right" | "top" | "bottom"): void {
    abi.wm.op(this.windowId, "dock", edge);
  }
  float(at?: { x: Length; y: Length }): void {
    abi.wm.op(this.windowId, "float", at ? { x: len(at.x), y: len(at.y) } : null);
  }
  tabWith(other: Window): void {
    abi.wm.op(this.windowId, "tab", other.windowId);
  }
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

export const windows = new Map<string, Window>();
