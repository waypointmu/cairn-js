// SPDX-License-Identifier: GPL-3.0-or-later
// core: Shared state: the batching queue, the event registry and the dispatch of UI events. Every other module imports from here.

import { Element } from "./element";
import { Window } from "./window";

import { abi } from "./host";

// ---------------------------------------------------------------------------------------------
// Batching: one atomic patch per tree per turn.

/** @internal Shared between modules; not part of the public API. */
export const pending = new Map<string, any[]>();
/** @internal Shared between modules; not part of the public API. */
export let scheduled = false;

/** @internal Shared between modules; not part of the public API. */
export function queue(tree: string, ...ps: any[]): void {
  let l = pending.get(tree);
  if (!l) {
    l = [];
    pending.set(tree, l);
  }
  l.push(...ps);
  if (!scheduled) {
    scheduled = true;
    queueMicrotask(flush);
  }
}

let batchDepth = 0;

/**
 * Runs fn and sends the changes it queues as one patch per tree when the outermost batch ends (the
 * twin of cairn-lua's `cairn.batch`; batches nest). A throw still sends what was queued.
 *
 * @param fn The changes to make.
 * @example
 * cairn.batch(() => { label.text = "a"; gauge.value = 3; });
 */
export function batch(fn: () => void): void {
  batchDepth++;
  try {
    fn();
  } finally {
    batchDepth--;
    if (batchDepth === 0) flush();
  }
}

/** Sends every queued patch now, one batch per tree. */
export function flush(): void {
  scheduled = false;
  if (pending.size === 0) return;
  const all = [...pending];
  pending.clear();
  for (const [tree, ps] of all) {
    try {
      abi.wm.patch(tree, ps);
    } catch (e) {
      abi.log("error", "cairn: " + String(e));
    }
  }
}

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

/**
 * Makes a verb, a command sent as typed input when pressed.
 * @param template The command template, with `{name}` placeholders.
 * @param args Values for the placeholders.
 * @returns The verb.
 */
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

// ---------------------------------------------------------------------------------------------
// Events.

/**
 * An event from a node: its tree and node ids, the event name, and its value.
 * @property tree The tree id.
 * @property node The node id.
 * @property name The event name.
 * @property value The value carried by the event, if any.
 */
export interface UIEvent {
  type: string;
  target: Element | Window | null;
  value: unknown;
  contact?: unknown;
  item?: unknown;
  command?: string;
  head?: string;
  stopPropagation(): void;
}

/** @internal Shared between modules; not part of the public API. */
export type Handler = (e: any) => void;
/**
 * Removes a listener. Returned by `on` methods.
 */
export type Off = () => void;

/**
 * @internal Shared between modules; not part of the public API. The host's event names map to the
 * names of GMCP+ section 3.2.4 (a button's event is `click`).
 */
export const uiToApi: Record<string, string> = { click: "click", pick: "pick", select: "select", change: "change", submit: "submit", toggle: "toggle", resize: "resize", key: "key", link: "link" };
/** @internal Shared between modules; not part of the public API. The old name for `click`, still heard. */
export const apiToUi: Record<string, string> = { press: "click" };

/** @internal Shared between modules; not part of the public API. */
export let dispatcherId: string | null = null;
/** @internal Shared between modules; not part of the public API. */
export function dispatcher(): string {
  if (dispatcherId === null) dispatcherId = abi.callback(onUIEvent);
  return dispatcherId as string;
}

/** @internal Shared between modules; not part of the public API. */
export let catalogue: Record<string, string[]> | null = null;
/** @internal Shared between modules; not part of the public API. */
export function eventsOf(widget: string): string[] {
  if (catalogue === null) catalogue = abi.catalogue() as Record<string, string[]>;
  return catalogue[widget] || [];
}

/** @internal Shared between modules; not part of the public API. */
export const byNode = new Map<string, Element>(); // "tree|node" -> element
/** @internal Shared between modules; not part of the public API. */
export const registry = new Map<string, Element>(); // user and generated ids -> element (this package only)

/** @internal Shared between modules; not part of the public API. */
export function onUIEvent(e: { tree: string; node: string; name: string; value: unknown }): void {
  const el = byNode.get(e.tree + "|" + e.node) || null;
  const evt: UIEvent = {
    type: uiToApi[e.name] || e.name,
    target: el,
    value: e.value,
    stopPropagation() {},
  };
  if (evt.type === "pick") evt.contact = e.value;
  if (evt.type === "select") evt.item = e.value;
  dispatchEvent(el, evt);
}

/**
 * @internal Shared between modules; not part of the public API. Sends an event from `start` up
 * through its containers, then to the window manager, until a listener stops it.
 */
export function dispatchEvent(start: Element | null, evt: UIEvent): void {
  let stopped = false;
  evt.stopPropagation = () => {
    stopped = true;
  };
  let cur: Element | null = start;
  while (cur && !stopped) {
    cur._emit(evt);
    cur = cur.parent;
  }
  if (!stopped) hooks.wm._emit(evt);
}


/** Filled in by the modules that own these: label by widgets, wm by wm. */
export const hooks: { label: any; wm: any } = { label: null, wm: null };
