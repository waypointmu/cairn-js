// SPDX-License-Identifier: GPL-3.0-or-later
// mudart: the art element, and compiled art (<name>.mudart, gmcpkg standard document 14) as the namespace
// `cairn.mudart`, with the same names as cairn-lua. The library reads no art itself: the host's reader
// (`abi.mudart.frame`) works out what to draw and the host's canvas (`abi.canvas`) shows it. A host that also
// has `abi.mudart.info` reads the 0.2 additions (tags, states, animations, fonts) and runs the animations.
// A layout's `<art>` and a package-drawn widget are the same element (see layout.ts).

import { Handler, UIEvent, dispatcher } from "./core";
import { Container, Element } from "./element";
import { CairnError } from "./errors";
import { abi } from "./host";
import { note, reportDegraded } from "./report";
import { AnimHandle, EFFECTS, EffectOptions, TweenOptions, effect as animEffect, play as animPlay, reducedMotion, tween as animTween } from "./anim";
import { easeFn } from "./ease";

declare function queueMicrotask(fn: () => void): void;

/** Reads a file of the package: used to give the host a drawing's text instead of its path. */
export type ArtRead = (path: string) => string;

/**
 * A compiled drawing the host reads: its text or its path in the package, and the names it declares
 * (`info` is absent on a host that cannot say).
 * @internal
 */
export interface ArtDoc {
  source: string;
  info?: { ids?: string[]; tags?: string[]; states?: string[]; animations?: { id: string; start?: string; repeat?: boolean; duration?: number }[]; cells?: string[]; define?: boolean };
}

/** A copy of plain data. */
const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/** True when the host draws art with named groups itself (`abi.art`). @internal */
export function nativeArt(): boolean {
  return Boolean((abi as any).art?.available);
}

/** True when the host reads compiled art and shows it: as pictures, or as characters in a terminal. */
function canDraw(): boolean {
  return Boolean(((abi as any).canvas || (abi as any).cells) && (abi as any).mudart);
}

/** Whether this host can show a drawing that was read: a terminal needs the drawing's character art. */
function showable(doc: ArtDoc): boolean {
  return Boolean((abi as any).canvas || doc.info?.cells?.length);
}

/** Asks the host about a drawing; throws for what is not one. */
function readArt(source: string): ArtDoc {
  const host = (abi as any).mudart;
  if (host.info) return { source, info: host.info(source) || {} };
  host.frame(source, {});
  return { source };
}

/**
 * The compiled drawing `src` names, for a host that draws pictures but not parts; undefined when there is none
 * to be had. Art is shipped compiled only; an older name ending `.svg` means the one beside it.
 * @internal
 */
export function compiledArt(src: unknown, read?: ArtRead): ArtDoc | undefined {
  if (nativeArt() || !canDraw() || typeof src !== "string") return undefined;
  const path = src.replace(/\.svg$/, ".mudart");
  if (!path.endsWith(".mudart")) return undefined;
  try {
    const doc = readArt(read ? read(path) : path);
    return showable(doc) ? doc : undefined;
  } catch (e) {
    abi.log("error", `cairn: ${path}: ${String((e as any)?.message ?? e)}`);
    return undefined;
  }
}

// A standard effect as an animation of a part's opacity: `[time, opacity]` keys for a period of 1. The last key is
// the part as drawn, which is what a player who asked for no motion sees. The same as cairn-lua's.
const steps = (levels: number[]): number[][] => [
  ...levels.flatMap((v, i) => [[i / levels.length, v], [(i + 1) / levels.length, v]]), [1, 1],
];
const EFFECT_KEYS: Record<string, number[][]> = {
  pulse: [[0, 1], [0.5, 0.2], [1, 1]],
  shimmer: [[0, 1], [0.5, 0.5], [1, 1]],
  sweep: [[0, 0.2], [1, 1]],
  blink: [[0, 1], [0.5, 1], [0.5, 0.2], [1, 0.2], [1, 1]],
  scan: steps([0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]),
  flicker: steps([1, 0.4, 0.9, 0.3, 0.8, 1, 0.5, 0.9, 0.4, 1, 0.6, 0.8, 0.3, 0.9, 0.7, 1]),
};

interface Effect { target: string; keys: number[][]; at: number }

/** An animation a script made; a key of only a time stands for the part's own value (the host works it out). */
export interface ArtAnimation {
  id: string;
  /** A part, or `tag:<name>`. */
  target: string;
  slot: string;
  keys: [number, unknown?][];
  ease?: string;
  /** Run for ever. */
  loop?: boolean;
  repeat?: boolean;
  /** `"load"` starts it now, `"click"` when its target is clicked. */
  start?: "script" | "load" | "click";
}

const MAX_DEFINED = 64;
const MAX_DEFINED_KEYS = 256;
const MAX_LOOPS = 50;

interface Tween { ref: string; slot: string; to?: unknown; waiter: () => void }

/** The value of repeating keys at `ms`. */
function sample(keys: number[][], ms: number): number {
  const t = ms % keys[keys.length - 1][0];
  for (let i = keys.length - 2; i >= 0; i--) {
    const [a, b] = [keys[i], keys[i + 1]];
    if (t >= a[0]) return a[1] + (b[1] - a[1]) * (b[0] > a[0] ? (t - a[0]) / (b[0] - a[0]) : 1);
  }
  return keys[0][1];
}

/** The drawing's text with the effects added to its animations, for the host's reader. */
function withEffects(source: string, effects: Map<string, Effect>): string {
  const added = [...effects].map(([id, e]) => JSON.stringify({ id, target: e.target, slot: "opacity", repeat: true, keys: e.keys })).join(",");
  const m = /"animations"\s*:\s*\[/.exec(source);
  if (m) {
    const at = m.index + m[0].length;
    const rest = source.slice(at);
    return source.slice(0, at) + added + (/^\s*\]/.test(rest) ? "" : ",") + rest;
  }
  // No list: a later key wins over an earlier one.
  return source.replace(/\}\s*$/, () => `,"animations":[${added}]}`);
}

// Milliseconds between the frames of an effect cairn runs itself.
const TICK = 100;

/**
 * A drawing, a container: its children are placed on the drawing's named groups (a child with an `anchor` takes
 * that group's bounds). On a host that draws art (`abi.art.available`) the host is told of every change. Else, on
 * a host that shows pictures and reads compiled art (`abi.canvas` and `abi.mudart`), the `.mudart` is drawn on a
 * canvas. Without either it is a plain stack, the drawing is not shown, and each part, hit and effect is kept and
 * reported once (`feature art`, reason `not_implemented`).
 */
export class ArtElement extends Container {
  /** True when the host draws the art itself. */
  readonly native: boolean;
  /** True when a compiled drawing is shown on the host's canvas. */
  readonly compiled: boolean;
  private _doc?: ArtDoc;
  private _parts: Record<string, Record<string, any>> = {};
  private _rows: Record<string, any[]> = {};
  private _hits = new Map<string, { opts: any; handler: Handler }>();
  private _deferred: (() => void)[] = [];
  private _pendingParts = new Set<string>();
  private _dirty = false;
  private _artStates: string[] = [];
  private _playing: { id: string; play: number }[] = [];
  private _runs = 0;
  private _fonts = false;
  private _stopped = new Set<string>(); // animations that start with the drawing and were stopped
  private _playOn = new Map<string, string[]>(); // click area to the animations a click on it starts
  private _effects = new Map<string, Effect>();
  private _text?: string; // the drawing's text, when it can be had: then the host runs the effects
  private _read?: ArtRead;
  private _clock: any = null;
  private _wasMounted = false;
  private _own = new Map<string, ArtAnimation>(); // animations the script defined, kept until `undefine`
  private _tweens = new Map<string, Tween>(); // the tween of each moving slot, by its id
  private _made = new Map<string, ArtAnimation>(); // the keys of those tweens
  private _waiting = new Map<string, AnimHandle[]>(); // animation id to the handles that finish with it

  /**
   * @param props `src` (the drawing's path in the package), `alt`, `read` (reads the file, instead of the host)
   *   and layout hints.
   */
  constructor(props: Record<string, any> = {}) {
    const { src, doc: given, read, ...rest } = props;
    const native = nativeArt();
    const doc: ArtDoc | undefined = !native && canDraw() ? (given ? (showable(given) ? given : undefined) : compiledArt(src, read)) : undefined;
    // The engine refuses a whole window for an `alt` on a stack.
    if (!native && !doc && (abi as any).strictProps) delete (rest as any).alt;
    super("art", native ? "art" : doc ? "canvas" : "stack", native && src !== undefined ? { ...rest, src } : rest);
    this.native = native;
    this.compiled = doc !== undefined;
    this._doc = doc;
    this._read = read || (abi as any).read;
    if (!native && !doc) this._layout.dir = "col";
    if (doc) this._draw();
    this.on("hit", (e: UIEvent) => {
      const v = (e.value || {}) as any;
      for (const id of this._playOn.get(`${v.ref}\0${v.key}`) || []) this.play(id);
      const h = this._hits.get(v.ref);
      if (h) h.handler(e);
    });
  }

  /** Works out the picture and hands it to the canvas. */
  private _draw(): void {
    const doc = this._doc!;
    const hits: Record<string, any> = {};
    for (const [ref, h] of this._hits) hits[ref] = { value: h.opts.value, name: h.opts.name };
    const state: Record<string, any> = { parts: this._parts, rows: this._rows, hits };
    if (doc.info) {
      const stopped = [...this._stopped].map((id) => ({ id, stop: true }));
      Object.assign(state, { states: this._artStates, animations: [...this._playing, ...stopped] });
    }
    let source = doc.source;
    if (this._effects.size && this._text !== undefined) source = withEffects(this._text, this._effects);
    else if (this._effects.size) {
      const parts: Record<string, any> = { ...this._parts };
      for (const e of this._effects.values()) parts[e.target] = { ...parts[e.target], opacity: Math.round(sample(e.keys, e.at) * 1000) / 1000 };
      state.parts = parts;
    }
    const made = [...this._own.values(), ...this._made.values()];
    if (made.length) state.define = made.map((a) => ({ id: a.id, target: a.target, slot: a.slot, keys: a.keys, ease: a.ease, repeat: !!(a.loop || a.repeat), start: a.start }));
    let frame: any;
    try {
      frame = (abi as any).mudart.frame(source, state);
    } catch (e) {
      abi.log("error", `cairn: ${String((e as any)?.message ?? e)}`);
      return;
    }
    if (!frame) return;
    for (const what of frame.skipped || []) reportDegraded("feature", `art ${what}`, "not_implemented");
    this._playOn = new Map();
    for (const h of frame.hits || []) if (h.play) this._playOn.set(`${h.ref}\0${h.key}`, h.play);
    if (!(abi as any).canvas) {
      // A terminal: the character grids, and where the parts are for the widgets anchored to them. With no
      // grid (a change characters cannot show) or none that fits, the children are drawn instead.
      this.set({ viewBox: frame.viewBox, boxes: frame.boxes, cells: frame.cells || [] });
      return;
    }
    // The fonts go with the first drawing only.
    const fonts = !this._fonts && frame.fonts?.length ? { fonts: frame.fonts } : {};
    if (frame.fonts?.length) this._fonts = true;
    this.set({ ...fonts, viewBox: frame.viewBox, layers: frame.layers, hits: frame.hits, boxes: frame.boxes });
  }

  /** Draws a compiled drawing again, once per turn, however many changes were made in it. */
  private _redraw(): void {
    if (this._dirty) return;
    this._dirty = true;
    queueMicrotask(() => {
      this._dirty = false;
      this._draw();
    });
  }

  /** Runs a host art call once the element is mounted, in the microtask after the patches that mount it. */
  private _art(fn: () => void): void {
    if (!this.native) return;
    if (this._tree) queueMicrotask(fn);
    else this._deferred.push(fn);
  }

  _mount(tree: string): void {
    super._mount(tree);
    if (!this._wasMounted && this.compiled) {
      // What the drawing says starts when it is shown.
      const onLoad = (this._doc!.info?.animations || []).filter((a) => a.start === "load" && !this._stopped.has(a.id));
      for (const id of onLoad.map((a) => a.id).sort()) this.play(id);
    }
    this._wasMounted = true;
    // At mount: every part set so far, merged per group, then the other calls in the order they were made.
    const refs = [...this._pendingParts];
    this._pendingParts.clear();
    const todo = this._deferred.splice(0);
    if (refs.length || todo.length) {
      queueMicrotask(() => {
        for (const ref of refs) abi.art.part(this.id, ref, clone(this._parts[ref]));
        todo.forEach((f) => f());
      });
    }
  }

  /**
   * Sets attributes of the named group `ref`: `fill`, `stroke`, `opacity`, `text`, `x`, `y`, `rotate`, `scale`,
   * `visible`, `width`, `height`; on a compiled drawing also any slot it has, and `ref` may be `tag:<name>` for
   * every layer with that tag. The call is remembered, so a part set before the element is mounted is applied
   * at mount.
   *
   * @param ref The group's id in the drawing.
   * @param attrs The attributes to set.
   * @returns This element.
   * @degrades Kept and reported once; nothing is drawn.
   */
  part(ref: string, attrs: Record<string, any>): this {
    this._parts[ref] = { ...(this._parts[ref] || {}), ...attrs };
    if (this.compiled) this._redraw();
    else if (!this.native) reportDegraded("feature", "art", "not_implemented");
    else if (this._tree) queueMicrotask(() => abi.art.part(this.id, ref, clone(attrs)));
    else this._pendingParts.add(ref);
    return this;
  }

  /** The attributes set on a group so far (what `part` remembered). */
  parts(ref?: string): any {
    return ref === undefined ? clone(this._parts) : clone(this._parts[ref]);
  }

  /**
   * Repeats the group `ref` once per row (the group is the template; it is not drawn itself). Each row
   * carries its key, its value, the attributes of its clone (`self`), attributes of groups inside the clone
   * (`parts`), and whether a click on it raises a `hit` event.
   *
   * @param ref The template group's id.
   * @param rows `[{key, value, self, parts: [{ref, attrs}], clickable}]`.
   * @returns This element.
   * @degrades Reported once; nothing is drawn.
   */
  repeat(ref: string, rows: { key: string; value?: any; self?: Record<string, any>; parts?: { ref: string; attrs: Record<string, any> }[]; clickable?: boolean }[]): this {
    if (this.compiled) {
      this._rows[ref] = clone(rows);
      this._redraw();
    } else if (!this.native) reportDegraded("feature", "art", "not_implemented");
    else {
      const copy = clone(rows);
      this._art(() => abi.art.repeat(this.id, ref, copy));
    }
    return this;
  }

  /** The same as `repeat`, under the name cairn-lua uses. */
  repeatGroup(ref: string, rows: Parameters<ArtElement["repeat"]>[1]): this {
    return this.repeat(ref, rows);
  }

  /**
   * Makes the group `ref` a clickable region with hover feedback and keyboard operation. The handler gets
   * the `hit` event: `value` is `{ref, key, value, x, y}` with the click's position in the drawing's units.
   * A second call for the same `ref` replaces the first. A compiled drawing shows no hover feedback.
   *
   * @param ref The group's id.
   * @param opts `hoverFill`, `downScale`, `name` (the accessible name), `key` (the keyboard letter), `value`
   *   (the key the hit raises).
   * @param handler Called on a hit.
   * @returns A function that removes the region.
   * @degrades The handler is kept, `fire` can run it, and `hit` is reported once as not implemented.
   */
  hit(ref: string, opts: { hoverFill?: string; downScale?: string; name?: string; key?: string; value?: string } = {}, handler: Handler = () => undefined): () => void {
    this._hits.set(ref, { opts, handler });
    if (this.compiled) this._redraw();
    else if (!this.native) reportDegraded("feature", "hit", "not_implemented");
    else this._art(() => abi.art.hit(this.id, ref, { ...opts }, dispatcher()));
    return () => {
      this._hits.delete(ref);
      if (this.compiled) this._redraw();
    };
  }

  /**
   * Runs a hit region's handler as if it was clicked: the way a script (or a keyboard fallback on a host
   * without art) operates a region.
   *
   * @param ref The group's id.
   * @param extra Extra fields of the event value, such as `x` and `y`.
   */
  fire(ref: string, extra: Record<string, any> = {}): void {
    const h = this._hits.get(ref);
    if (!h) return;
    const value = { ref, key: h.opts.value ?? ref, ...extra };
    const evt: UIEvent = { type: "hit", target: this as any, value, stopPropagation() {} };
    h.handler(evt);
  }

  /** An effect on a part of a compiled drawing: an animation of its opacity. */
  private _effect(ref: string, name: string, opts: { period?: number }): () => void {
    const none = () => undefined;
    if (!(EFFECTS as readonly string[]).includes(name)) {
      note("EFFECT_UNKNOWN", String(name));
      return none;
    }
    const info = this._doc!.info;
    const names = ref.startsWith("tag:") ? info?.tags : info?.ids;
    if (!names?.includes(ref.replace(/^tag:/, ""))) {
      note("EFFECT_NO_TARGET", ref);
      return none;
    }
    const period = Number(opts.period) > 0 ? Number(opts.period) : 1000;
    const id = `cairn-fx:${ref}:${name}`;
    if (this._text === undefined) {
      const source = this._doc!.source;
      try {
        const text = /^\s*\{/.test(source) ? source : this._read?.(source);
        if (typeof text === "string") this._text = text;
      } catch {
        // run it here instead
      }
    }
    this._effects.set(id, { target: ref, keys: EFFECT_KEYS[name].map(([t, v]) => [t * period, v]), at: 0 });
    if (this._text !== undefined) {
      this._playing = [...this._playing.filter((p) => p.id !== id), { id, play: ++this._runs }];
    } else if (reducedMotion()) {
      this._effects.delete(id);
      return none;
    } else if (this._clock === null) {
      // The host reads the drawing by its path only: the opacity is set from here, frame by frame.
      try {
        this._clock = abi.timer.every(TICK, () => this._tick());
      } catch {
        this._effects.delete(id);
        note("EFFECT_DROPPED", `art.${name}`);
        return none;
      }
    }
    this._redraw();
    return () => {
      this.stop(id);
    };
  }

  private _tick(): void {
    // A drawing that has been taken off the screen stops counting.
    if (this._wasMounted && !this._tree) return this._stopClock();
    for (const e of this._effects.values()) e.at += TICK;
    this._draw();
  }

  private _stopClock(): void {
    if (this._clock !== null) abi.timer.cancel(this._clock);
    this._clock = null;
  }

  /** Removes the drawing, and stops its effects. */
  dispose(): void {
    this._stopClock();
    this._waiting.clear(); // what is still timed finds nothing to do
    this._tweens.clear();
    super.dispose();
  }

  /**
   * Plays a standard effect on the group `ref` (`pulse`, `blink`, ...). Named `groupEffect` because `effect`
   * plays an effect on the element itself.
   *
   * @param ref The group's id.
   * @param name One of the six standard effects.
   * @param opts `period` in milliseconds.
   * @returns A function that stops the effect.
   * On a compiled drawing the effect is an animation of the part's opacity.
   * @degrades Reported once on a host that draws no art; nothing plays.
   */
  groupEffect(ref: string, name: string, opts: { period?: number } = {}): () => void {
    if (this.compiled) return this._effect(ref, name, opts);
    if (!this.native) {
      reportDegraded("feature", "art", "not_implemented");
      return () => undefined;
    }
    let id: any = null;
    let stopped = false;
    this._art(() => {
      if (!stopped) id = abi.art.effect(this.id, ref, name, { ...opts });
    });
    return () => {
      stopped = true;
      if (id !== null) abi.art.stop(id);
    };
  }

  /**
   * Sets one of a compiled drawing's own states: all its changes at once, over what `part` set, in the order
   * states were set.
   *
   * @param name The state.
   * @param on False clears it instead.
   * @returns This element.
   * @degrades Reported once on a drawing that is not compiled art the host can describe.
   */
  setState(name: string, on: boolean = true): this {
    const info = this._doc?.info;
    if (!info) {
      reportDegraded("feature", "art states", "not_implemented");
      return this;
    }
    const i = this._artStates.indexOf(name);
    if (on === false) {
      if (i < 0) return this;
      this._artStates.splice(i, 1);
    } else {
      if (i >= 0) return this;
      if (!info.states?.includes(name)) abi.log("warn", `cairn: the drawing has no state ${name}`);
      this._artStates.push(name);
    }
    this._redraw();
    return this;
  }

  /** Clears a state. */
  clearState(name: string): this {
    return this.setState(name, false);
  }

  /** The states that are set, in the order they were set. */
  states(): string[] {
    return [...this._artStates];
  }

  /**
   * Runs one of a compiled drawing's own animations from its start; the host runs it. One that does not repeat
   * stays on its last key until `stop`.
   *
   * @param id The animation.
   * @returns A function that stops it.
   * @degrades Reported once where the host cannot animate.
   */
  play(id: string): () => void {
    const stop = () => {
      this.stop(id);
    };
    const info = this._doc?.info;
    if (!info) {
      reportDegraded("feature", "art animation", "not_implemented");
      return stop;
    }
    if (!this._own.has(id) && !this._made.has(id) && !info.animations?.some((a) => a.id === id)) {
      abi.log("warn", `cairn: the drawing has no animation ${id}`);
      return stop;
    }
    this._stopped.delete(id);
    // The host runs it for as long as it is listed; a new number starts it again.
    this._playing = [...this._playing.filter((p) => p.id !== id), { id, play: ++this._runs }];
    this._redraw();
    return stop;
  }

  /**
   * Stops an animation, or with no `id` all of them; what it moved goes back to what it was.
   * @param id The animation.
   * @returns This element.
   */
  stop(id?: string): this {
    let changed = false;
    for (const a of this._doc?.info?.animations || []) {
      if (a.start === "load" && (id === undefined || id === a.id) && !this._stopped.has(a.id)) {
        this._stopped.add(a.id);
        changed = true;
      }
    }
    for (const name of [...this._effects.keys()]) {
      if (id === undefined || id === name) {
        this._effects.delete(name);
        changed = true;
      }
    }
    if (!this._effects.size) this._stopClock();
    const left = id === undefined ? [] : this._playing.filter((p) => p.id !== id);
    if (left.length !== this._playing.length) {
      this._playing = left;
      changed = true;
    }
    for (const name of [...this._made.keys()]) {
      if (id === undefined || id === name) {
        this._made.delete(name);
        this._tweens.delete(name);
        changed = true;
      }
    }
    if (changed) this._redraw();
    for (const name of [...this._waiting.keys()]) {
      if (id === undefined || id === name) {
        const handles = this._waiting.get(name)!;
        this._waiting.delete(name);
        for (const h of handles) h._finish();
      }
    }
    return this;
  }

  /**
   * Makes an animation of the drawing, in the form a compiled file declares them. `play`, `run` and `stop` take
   * its id; one with the id of a declared animation takes its place. At most 64 per drawing, with the tweens
   * and effects running, and 256 keys each.
   *
   * @param spec The animation.
   * @returns Its id.
   * @throws {CairnError} `BAD_ART` for what is not one, `LIMIT_EXCEEDED` beyond the limits.
   * @degrades Reported once where the host takes no definitions.
   * @example a.define({ id: "spin", target: "tag:fan", slot: "rotate", keys: [[0, 0], [800, 360]], loop: true });
   */
  define(spec: ArtAnimation): string {
    const bad = (why: string): never => {
      throw new CairnError("BAD_ART", `animation: ${why}`);
    };
    if (!spec || typeof spec.id !== "string" || !spec.id) bad("it needs an id");
    if (typeof spec.target !== "string" || typeof spec.slot !== "string" || !/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(spec.slot)) bad("it needs a target and a slot");
    if (!Array.isArray(spec.keys) || !spec.keys.length) bad("it needs keys");
    if (spec.keys.length > MAX_DEFINED_KEYS) throw new CairnError("LIMIT_EXCEEDED", "more than 256 keys");
    let last = 0;
    const keys = spec.keys.map((k, i): [number, unknown?] => {
      const t = Array.isArray(k) ? k[0] : NaN;
      const v = Array.isArray(k) ? k[1] : null;
      if (!(typeof t === "number" && t >= last && t <= 3600000) || !(v === undefined || ["number", "string", "boolean"].includes(typeof v))) bad(`key ${i} is not [milliseconds, value] in time order`);
      last = t;
      return v === undefined ? [t] : [t, v];
    });
    if (spec.ease !== undefined) easeFn(spec.ease);
    if (!this._takes()) {
      reportDegraded("feature", "art animation", "not_implemented");
      return spec.id;
    }
    if (!this._own.has(spec.id)) this._room();
    this._own.set(spec.id, { id: spec.id, target: spec.target, slot: spec.slot, keys, ease: spec.ease, loop: !!(spec.loop || spec.repeat), start: spec.start });
    if (spec.start === "load") this.play(spec.id);
    else this._redraw();
    return spec.id;
  }

  /** Removes an animation made with `define`. */
  undefine(id: string): this {
    if (this._own.has(id)) {
      this.stop(id);
      this._own.delete(id);
      this._redraw();
    }
    return this;
  }

  private _takes(): boolean {
    return this.compiled && this._doc?.info?.define === true;
  }

  private _room(): void {
    if (this._own.size + this._made.size + this._effects.size >= MAX_DEFINED) throw new CairnError("LIMIT_EXCEEDED", "more than 64 animations on one drawing");
  }

  /** Plays `id` and finishes `h` when it has played through (a repeating one: when stopped). @internal */
  _run(id: string, h: AnimHandle): void {
    const own = this._own.get(id);
    const declared = this._doc?.info?.animations?.find((a) => a.id === id);
    this.play(id);
    if (!own && !declared) return h._finish();
    const list = this._waiting.get(id) || [];
    list.push(h);
    this._waiting.set(id, list);
    h._stopper = () => {
      this.stop(id);
    };
    if (own ? own.loop : declared!.repeat) return;
    const ms = own ? own.keys[own.keys.length - 1][0] : declared!.duration || 0;
    abi.timer.after(ms, () => {
      const waiting = this._waiting.get(id);
      const i = waiting ? waiting.indexOf(h) : -1;
      if (i >= 0) {
        waiting!.splice(i, 1);
        h._finish();
      }
    });
  }

  /** Runs an animation and says when it is over: `play` as a handle, for `sequence` and `parallel`. */
  run(id: string, opts: { onDone?: (h: AnimHandle) => void } = {}): AnimHandle {
    return animPlay(this, id, opts);
  }

  /**
   * A part of the drawing (a group's id, or `tag:<name>`) as something to animate: it takes `animate` and
   * `effect` as an element does, and `cairn.anim.tween` and `cairn.anim.effect`.
   *
   * @example a.target("needle").animate({ rotate: 90 }, { ms: 600, ease: "outBack" });
   */
  target(ref: string) {
    const art = this;
    const t = {
      ref,
      id: `${art.id}/${ref}`,
      animate: (to: Record<string, unknown>, opts: TweenOptions = {}): AnimHandle => animTween(t, to, opts),
      effect: (name: string, opts: EffectOptions = {}): AnimHandle => animEffect(t, name, opts),
      _artTween: (to: Record<string, unknown>, opts: TweenOptions, h: AnimHandle): void => art._tween(ref, to, opts, h),
      _artEffect: (name: string, opts: EffectOptions, h: AnimHandle): void => {
        const stop = art.groupEffect(ref, name, opts);
        h._stopper = () => stop();
        if (!art.compiled && !art.native) return h._finish();
        if (opts.ms) abi.timer.after(opts.ms, () => h.stop());
      },
      _tweenFallback: (to: Record<string, unknown>): void => {
        art.part(ref, to);
      },
    };
    return t;
  }

  /**
   * A tween of a part: each slot an animation from where it is to its new value, run by the host. One timer ends
   * it and leaves the part there.
   * @internal
   */
  _tween(ref: string, to: Record<string, unknown>, opts: TweenOptions, h: AnimHandle): void {
    const ms = opts.ms ?? 200;
    const delay = Math.max(0, Math.min(60000, Number(opts.delay) || 0));
    const loop = Math.floor(Number(opts.loop) || 0);
    if (loop > MAX_LOOPS) throw new CairnError("LIMIT_EXCEEDED", "tween loop is at most 50, or -1 for ever");
    if (!this._takes()) {
      if (this.compiled) reportDegraded("feature", "art animation", "not_implemented");
      this.part(ref, to);
      return h._finish();
    }
    const info = this._doc!.info!;
    if (!(ref.startsWith("tag:") ? info.tags?.includes(ref.slice(4)) : info.ids?.includes(ref))) {
      note("EFFECT_NO_TARGET", ref);
      return h._finish();
    }
    const slots = Object.keys(to).sort();
    let left = slots.length;
    const waiter = () => {
      if (--left === 0) h._finish();
    };
    const mine: string[] = [];
    let total = 0;
    for (const slot of slots) {
      const id = `cairn-tween:${ref}:${slot}`;
      // Replaced: the part is left where it was going, and the next one starts from there.
      const old = this._tweens.get(id);
      if (old) {
        if (old.to !== undefined) this.part(old.ref, { [old.slot]: old.to });
        this.stop(id);
      }
      this._room();
      const keys: [number, unknown?][] = [[0]];
      let t = delay;
      if (t > 0) keys.push([t]);
      const passes = loop < 0 ? (opts.yoyo ? 2 : 1) : loop + 1;
      let there = false;
      for (let pass = 1; pass <= passes; pass++) {
        const back = !!opts.yoyo && pass % 2 === 0;
        if (pass > 1 && !opts.yoyo) keys.push([t]);
        t += ms;
        keys.push(back ? [t] : [t, to[slot]]);
        there = !back;
      }
      total = t;
      this._made.set(id, { id, target: ref, slot, keys, ease: opts.ease, loop: loop < 0 });
      this._tweens.set(id, { ref, slot, to: there ? to[slot] : undefined, waiter });
      this._waiting.set(id, [{ _finish: waiter } as unknown as AnimHandle]);
      mine.push(id);
      this.play(id);
    }
    const running = (id: string) => this._tweens.get(id)?.waiter === waiter;
    h._stopper = (s) => {
      if (s?.finish) this.part(ref, to);
      for (const id of mine) if (running(id)) this.stop(id);
    };
    if (loop >= 0) {
      abi.timer.after(total, () => {
        for (const id of mine) {
          if (!running(id)) continue;
          const tw = this._tweens.get(id)!;
          if (tw.to !== undefined) this.part(tw.ref, { [tw.slot]: tw.to });
          this.stop(id);
        }
      });
    }
  }

  /** Adds the drawing to a container. */
  show(target: Container): this {
    target.add(this);
    return this;
  }

  /** With a child, removes that child; with none, removes the drawing itself. */
  remove(child?: Element): this {
    if (child === undefined) {
      this.dispose();
      return this;
    }
    return super.remove(child);
  }
}

/**
 * Loads a drawing.
 * @param source The path of a `.mudart` file in the package, its JSON text, or the decoded object.
 * @param opts `read(path)` (default: the host reads the file), `alt`, `id` and layout hints.
 * @returns The drawing, not yet shown.
 * @throws {CairnError} `BAD_ART` when it cannot be read.
 * @degrades Where the client draws no pictures: an empty element, and its changes are reported.
 * @example cairn.mudart.load("art/bridge.mudart").show(win);
 */
export function load(source: string | object, opts: Record<string, any> = {}): ArtElement {
  const { read, ...props } = opts;
  let text = typeof source === "string" ? source : JSON.stringify(source);
  const isPath = !/^\s*\{/.test(text);
  if (isPath && nativeArt()) return new ArtElement({ ...props, src: text });
  if (!(abi as any).mudart) {
    reportDegraded("feature", "art", "not_implemented");
    return new ArtElement(props);
  }
  let doc: ArtDoc;
  try {
    if (isPath && read) text = read(text);
    doc = readArt(text);
  } catch (e) {
    throw new CairnError("BAD_ART", String((e as any)?.message ?? e));
  }
  return new ArtElement({ ...props, doc });
}

/**
 * Loads a drawing, if it is not one already, and adds it to a container.
 * @param source As for `load`, or a loaded drawing.
 * @param target A window, container or slot.
 * @param opts As for `load`.
 * @returns The drawing.
 */
export function show(source: string | object | ArtElement, target: Container, opts: Record<string, any> = {}): ArtElement {
  return (source instanceof ArtElement ? source : load(source, opts)).show(target);
}

/** The namespace `cairn.mudart`. */
export const mudart = { load, show };
