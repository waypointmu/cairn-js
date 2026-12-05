// SPDX-License-Identifier: GPL-3.0-or-later
// data: Computed values, verbs and package data bindings.

import { abi } from "./host";
import { flush, raw } from "./core";

// ---------------------------------------------------------------------------------------------
// Data, computed values and verbs.

/** A computed value: an expression evaluated natively (never JavaScript). */
export class Computed {
  constructor(readonly expr: string, readonly vars: Record<string, string> = {}) {}
}

/** computed("hp / maxhp * 100", { hp: "gmcp:Char.Vitals.hp", maxhp: "gmcp:Char.Vitals.maxhp" }). Names
 * without a source resolve to the element's own props and the vars of its frame or ancestors. */
export function computed(expr: string, vars?: Record<string, string>): Computed {
  return new Computed(expr, vars || {});
}

/** A verb: a command sent as player input when pressed. {name} reads args at the moment of the press. */
export class Verb {
  constructor(readonly template: string, readonly args: Record<string, unknown> = {}) {}
}

export function verb(template: string, args?: Record<string, unknown>): Verb {
  return new Verb(template, args || {});
}

/** Package data, bound with "data:" sources. */
export const data = {
  set(path: string, v: unknown): void {
    flush();
    abi.wm.data.set(path, v);
  },
  get(path: string): unknown {
    return abi.wm.data.get(path);
  },
};
