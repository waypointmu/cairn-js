// SPDX-License-Identifier: GPL-3.0-or-later
// theme: Themes: role colours, fonts, shapes, sounds and named states.

import { abi } from "./host";
import { flush, raw } from "./core";
import { nextSeq } from "./element";

// ---------------------------------------------------------------------------------------------
// Themes.

export interface ThemeSpec {
  name: string;
  roles?: Record<string, string>;
  fonts?: Record<string, string>;
  shapes?: Record<string, string>;
  sounds?: Record<string, string>;
  states?: Record<string, Record<string, string>>;
  inset?: [number, number, number, number];
}

/** A theme: role colours, fonts, shapes, sounds and named states ("normal", "red"). */
export class Theme {
  constructor(readonly name: string) {}
  private _get(): any {
    return abi.wm.theme.get(this.name);
  }
  get roles(): Record<string, string> {
    return this._get().roles;
  }
  get fonts(): Record<string, string> {
    return this._get().fonts;
  }
  get shapes(): Record<string, string> {
    return this._get().shapes;
  }
  get sounds(): Record<string, string> {
    return this._get().sounds;
  }
  get states(): Record<string, Record<string, string>> {
    return this._get().states;
  }
  /** The world's theme state; setting it swaps the palette everywhere at once (red alert). */
  get state(): string {
    return abi.wm.theme.get().state;
  }
  set state(s: string) {
    flush();
    abi.wm.theme.state(s);
  }
  /** A new theme with parts of this one replaced. */
  extend(over: Partial<ThemeSpec> & { name?: string }): Theme {
    const name = over.name || this.name + "-" + nextSeq();
    return new Theme(abi.wm.theme.extend(this.name, name, over));
  }
}

export const themes = {
  lcars: new Theme("lcars"),
  plain: new Theme("plain"),
  register(t: ThemeSpec): Theme {
    return new Theme(abi.wm.theme.register(t));
  },
};
