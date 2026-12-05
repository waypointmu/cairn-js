// SPDX-License-Identifier: GPL-3.0-or-later
// anim: animation for cairn (GMCP+ section 3.2.17). Tweens, standard effects, handles, and
// sequence and parallel. A host that has no animation support degrades: the node shows its end
// state at once and the handle is already done.
import { abi } from "./host";
import { CairnError } from "./errors";
import { DEFAULT_EASE, easeFn } from "./ease";

/** The six standard effects a theme may name (section 3.2.17, theme kinds). */
export const EFFECTS = ["sweep", "pulse", "blink", "scan", "shimmer", "flicker"] as const;

/** Options for a tween. */
export interface TweenOptions {
  /** Duration in milliseconds, 0 to 5000. Default 200. */
  ms?: number;
  /** An easing name from the version-1 vocabulary. Default `outCubic`. */
  ease?: string;
  /** Milliseconds before the tween starts. Default 0. */
  delay?: number;
  /** Repeat count after the first run, or -1 for ever. Default 0. */
  loop?: number;
  /** Run back and forth on each loop. Default false. */
  yoyo?: boolean;
  /** Called once when the tween finishes or stops. */
  onDone?: (handle: AnimHandle) => void;
}

/** Options for a standard effect. */
export interface EffectOptions {
  /** The period of one cycle in milliseconds. */
  period?: number;
  /** The total time in milliseconds. Omit to run until stopped. */
  ms?: number;
  /** Called once when the effect stops. */
  onDone?: (handle: AnimHandle) => void;
}

/** An element that can take a tween: a node, or an anchored group. */
export interface Tweenable {
  /** The node's identifier. */
  readonly id: string;
  /**
   * Sets the properties at once. Used when the host cannot animate, so the node shows its end
   * state.
   * @internal
   */
  _tweenFallback(props: Record<string, unknown>): void;
}

/**
 * A running animation. Degraded animations are already done when returned.
 *
 * @example
 * const h = el.animate({ opacity: 0 }, { ms: 300 });
 * h.onDone(() => el.dispose());
 */
export class AnimHandle {
  /** True once the animation has finished or been stopped. */
  done = false;
  /** The kind of animation: `"tween"`, `"effect"`, `"sequence"` or `"parallel"`. */
  readonly kind: string;
  /** @internal */ _hostId: string | null = null;
  private _listeners: Array<(h: AnimHandle) => void> = [];

  /**
   * @param kind The kind of animation.
   */
  constructor(kind: string) {
    this.kind = kind;
  }

  /**
   * Calls `fn` once the animation finishes or stops. If it already has, `fn` is called now.
   *
   * @param fn The listener.
   * @returns This handle, for chaining.
   */
  onDone(fn: (h: AnimHandle) => void): this {
    if (this.done) fn(this);
    else this._listeners.push(fn);
    return this;
  }

  /**
   * Stops the animation. With `finish`, it jumps to its end state first.
   *
   * @param opts `finish: true` to jump to the end state.
   */
  stop(opts: { finish?: boolean } = {}): void {
    if (this.done) return;
    if (this._hostId !== null && abi.anim.available) abi.anim.stop(this._hostId, opts);
    this._finish();
  }

  /**
   * Pauses a running animation. A host that cannot pause degrades to a no-op.
   */
  pause(): void {
    if (!this.done && this._hostId !== null && abi.anim.available) abi.anim.pause(this._hostId);
  }

  /**
   * Resumes a paused animation.
   */
  resume(): void {
    if (!this.done && this._hostId !== null && abi.anim.available) abi.anim.resume(this._hostId);
  }

  /** @internal */
  _finish(): void {
    if (this.done) return;
    this.done = true;
    const ls = this._listeners;
    this._listeners = [];
    for (const fn of ls) fn(this);
  }
}

/** A handle that is done at once: a degraded animation. */
function doneNow(kind: string): AnimHandle {
  const h = new AnimHandle(kind);
  h._finish();
  return h;
}

/** Validates an options object's easing, duration and loop. */
function checkTween(opts: TweenOptions): { ms: number; ease: string } {
  const ms = opts.ms ?? 200;
  if (ms < 0 || ms > 5000) throw new CairnError("LIMIT_EXCEEDED", `tween ms must be 0 to 5000: ${ms}`);
  const ease = opts.ease ?? DEFAULT_EASE;
  easeFn(ease); // throws UNKNOWN_EASING
  return { ms, ease };
}

/**
 * Animates the properties of a node from their current values to `to`. The renderer steps the
 * animation; no script runs per frame.
 *
 * @param target The node to animate.
 * @param to The property values to reach, by name.
 * @param opts Timing and easing.
 * @returns The handle.
 * @throws {CairnError} `UNKNOWN_EASING` or `LIMIT_EXCEEDED`.
 *
 * @example
 * anim.tween(el, { y: 410 }, { ms: 350, ease: "outBack" });
 */
export function tween(target: Tweenable, to: Record<string, unknown>, opts: TweenOptions = {}): AnimHandle {
  const { ms, ease } = checkTween(opts);
  if (!abi.anim.available) {
    target._tweenFallback(to);
    return doneNow("tween");
  }
  const h = new AnimHandle("tween");
  h._hostId = abi.anim.tween(target.id, to, { ms, ease, delay: opts.delay ?? 0, loop: opts.loop ?? 0, yoyo: !!opts.yoyo });
  abi.anim.done(h._hostId, () => h._finish());
  if (opts.onDone) h.onDone(opts.onDone);
  return h;
}

/**
 * Plays one of the six standard effects on a node until it is stopped, or for `ms`.
 *
 * @param target The node.
 * @param name One of {@link EFFECTS}.
 * @param opts The period, the total time and a done listener.
 * @returns The handle.
 * @throws {CairnError} `UNKNOWN_EFFECT` for a name outside the standard six.
 */
export function effect(target: Tweenable, name: string, opts: EffectOptions = {}): AnimHandle {
  if (!(EFFECTS as readonly string[]).includes(name)) throw new CairnError("UNKNOWN_EFFECT", `unknown effect: ${name}`);
  if (!abi.anim.available) return doneNow("effect");
  const h = new AnimHandle("effect");
  h._hostId = abi.anim.effect(target.id, name, { period: opts.period ?? 1000, ms: opts.ms ?? 0 });
  abi.anim.done(h._hostId, () => h._finish());
  if (opts.onDone) h.onDone(opts.onDone);
  return h;
}

/**
 * Returns a handle that finishes when every given handle has finished, one after another in
 * the order given.
 *
 * @param handles The handles, in order.
 * @returns The combined handle.
 */
export function sequence(...handles: AnimHandle[]): AnimHandle {
  const out = new AnimHandle("sequence");
  const step = (i: number): void => {
    if (i >= handles.length) return out._finish();
    handles[i].onDone(() => step(i + 1));
  };
  step(0);
  return out;
}

/**
 * Returns a handle that finishes when every given handle has finished.
 *
 * @param handles The handles.
 * @returns The combined handle.
 */
export function parallel(...handles: AnimHandle[]): AnimHandle {
  const out = new AnimHandle("parallel");
  let left = handles.length;
  if (left === 0) out._finish();
  for (const h of handles) h.onDone(() => { if (--left === 0) out._finish(); });
  return out;
}

/**
 * Evaluates an easing curve.
 *
 * @param name An easing name from the vocabulary.
 * @param t Progress from 0 to 1.
 * @returns The eased value.
 * @throws {CairnError} `UNKNOWN_EASING`.
 */
export function ease(name: string, t: number): number {
  return easeFn(name)(t);
}

/**
 * Animation as a namespace: `cairn.anim.tween(...)`, the same names in JavaScript and Lua.
 */
export const anim = { tween, effect, sequence, parallel, ease, EFFECTS };
