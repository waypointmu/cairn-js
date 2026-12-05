// SPDX-License-Identifier: GPL-3.0-or-later
// wm: The WindowManager, one per world, and the shared wm instance.

import { abi } from "./host";
import { Handler, Off, UIEvent, flush, hooks, raw, registry } from "./core";
import { Child, Element } from "./element";
import { Screen } from "./screen";
import { Theme } from "./theme";
import { Window, WindowOptions, windows } from "./window";

// ---------------------------------------------------------------------------------------------
// The WindowManager.

/** @internal Shared between modules; not part of the public API. */
export const screens = new Map<string, Screen>();

/** One per world, shared by every display. */
export class WindowManager {
  private _handlers = new Map<string, Handler[]>();
  private _subscribed = false;
  private _console: Window | null = null;

  /** The game text: always present, never removable. */
  get console(): Window {
    if (!this._console) {
      const c = abi.wm.info().console;
      this._console = new Window({ id: c.id }, c);
      windows.set(c.id, this._console);
    }
    return this._console;
  }

  /**
   * The current theme.
   */
  get theme(): Theme {
    return new Theme(abi.wm.theme.get().current);
  }

  /**
   * Makes a theme current.
   * @param t The theme, or its name.
   */
  setTheme(t: Theme | string): void {
    flush();
    abi.wm.theme.set(typeof t === "string" ? t : t.name);
  }

  /** Creates or returns a screen; build runs once, when it is created. */
  screen(name: string, build?: (s: Screen) => void): Screen {
    let s = screens.get(name);
    if (!s) {
      abi.wm.screen(name);
      s = new Screen(name);
      screens.set(name, s);
      if (build) build(s);
    }
    return s;
  }

  /** Switches the visible screen (for one display, or all). */
  show(s: Screen | string, head?: string): void {
    flush();
    const name = typeof s === "string" ? s : s.name;
    abi.wm.show(name, head || "");
    for (const sc of screens.values()) if (sc.frame) sc.frame._set("current", name);
  }

  /**
   * The current screen.
   */
  get current(): Screen {
    const name = abi.wm.info().current;
    return screens.get(name) || new Screen(name);
  }

  /** Opens a window on the current screen. */
  window(opts: WindowOptions, ...children: Child[]): Window {
    const w = new Window(opts);
    w.add(...children);
    return w._open();
  }

  /** Finds an element or window of this package by id. */
  find<T = Element>(id: string): T | undefined {
    if (id === "console") return this.console as unknown as T;
    return ((windows.get(id) as unknown) || (registry.get(id) as unknown)) as T | undefined;
  }

  /**
   * The display heads, each with its size.
   */
  get heads(): any[] {
    return abi.wm.info().heads || [];
  }

  /** WM events (screen, focus, theme, head) and element events that bubbled up. */
  on(ev: string, fn: Handler): Off {
    this._subscribe();
    let l = this._handlers.get(ev);
    if (!l) {
      l = [];
      this._handlers.set(ev, l);
    }
    l.push(fn);
    return () => {
      const i = l!.indexOf(fn);
      if (i >= 0) l!.splice(i, 1);
    };
  }

  _subscribe(): void {
    if (this._subscribed) return;
    this._subscribed = true;
    abi.wm.on((e: any) => this._wmEvent(e));
  }

  _wmEvent(e: any): void {
    if (e.kind === "window" && e.detail === "close") {
      const w = windows.get(e.window);
      if (w) w._closed();
    }
    this._emit({ type: e.kind, target: null, value: e, head: e.head, stopPropagation() {} });
  }

  _emit(e: UIEvent): void {
    for (const fn of this._handlers.get(e.type) || []) fn(e);
  }

  /** Runs fn and sends its changes as one batch now (every handler already is one). */
  batch(fn: () => void): void {
    fn();
    flush();
  }
}

/**
 * The window manager: one per world, shared by every display.
 */
export const wm = new WindowManager();
wm._subscribe();


hooks.wm = wm;
