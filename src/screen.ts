// SPDX-License-Identifier: GPL-3.0-or-later
// screen: Screens: a named arrangement with an optional frame and a tiling root.

import { abi } from "./host";
import { flush, hooks, raw } from "./core";
import { Container } from "./element";
import { Window, windows } from "./window";

// ---------------------------------------------------------------------------------------------
// Screens.

/** A named arrangement, like a space: an optional frame and a tiling root. */
export class Screen {
  private _frame: Container | null = null;
  constructor(readonly name: string) {}

  /**
   * The screen's frame: themed chrome around its panels, or null.
   */
  get frame(): Container | null {
    return this._frame;
  }
  /**
   * Sets the screen's frame.
   * @param f The frame, or null to remove it.
   */
  set frame(f: Container | null) {
    flush();
    if (this._frame) this._frame._unmount();
    this._frame = f;
    const tree = abi.wm.frame(this.name, f ? f._node() : null);
    if (f && tree) {
      f._mount(tree);
      f._set("current", hooks.wm.current.name);
    }
  }

  /** Sets the tiling root: windows in a row or a column (the console may be one of them). */
  tile(dir: "row" | "column", ...ws: Window[]): this {
    flush();
    abi.wm.tile(this.name, dir === "row" ? "row" : "column", ws.map((w) => w.windowId));
    return this;
  }

  /**
   * The windows on this screen, in order.
   */
  get windows(): Window[] {
    return (abi.wm.info().windows as any[]).filter((w) => w.screen === this.name && windows.has(w.id)).map((w) => windows.get(w.id)!);
  }

  /**
   * Clears the screen's frame. The windows on the screen are not closed: close each with its
   * `Window.close()`.
   */
  dispose(): void {
    this.frame = null;
  }
}
