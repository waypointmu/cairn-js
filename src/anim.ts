// SPDX-License-Identifier: GPL-3.0-or-later
// anim: animation for cairn (GMCP+ section 3.2.17). Tweens, standard effects, handles, and
// sequence and parallel. A host that has no animation support degrades: the node shows its end
// state at once and the handle is already done.
import { abi } from "./host";
import { CairnError } from "./errors";
import { DEFAULT_EASE, easeFn } from "./ease";
import { note, reportDegraded } from "./report";

declare function queueMicrotask(fn: () => void): void;

/** The six standard effects a theme may name (section 3.2.17, theme kinds). */
export const EFFECTS = ["sweep", "pulse", "blink", "scan", "shimmer", "flicker"] as const;

/** The version-1 animatable properties (section 3.2.17). A tween that names any other is refused. */
const ANIMATABLE = ["x", "y", "w", "h", "opacity", "scale", "scaleX", "scaleY", "rotation", "fill", "stroke", "glow"];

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
  /** @internal The host call, held until the handle begins (see `_launch`). */
  _start: (() => void) | null = null;
  /** @internal True while a sequence has not yet reached this handle. */
  _held = false;
  /** @internal Jumps a handle that has not begun to its end state. */
  _jump: (() => void) | null = null;
  /** @internal A pause requested before the handle began. */
  _pausedEarly = false;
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
    if (this._hostId === null && this._start !== null && opts.finish && this._jump) this._jump();
    if (this._hostId !== null && abi.anim.available) abi.anim.stop(this._hostId, opts);
    this._start = null;
    this._finish();
  }

  /**
   * Pauses a running animation. A host that cannot pause degrades to a no-op.
   */
  pause(): void {
    if (this.done) return;
    if (this._hostId !== null) {
      if (abi.anim.available) abi.anim.pause(this._hostId);
    } else if (this._start !== null) {
      this._pausedEarly = true;
    }
  }

  /**
   * Resumes a paused animation.
   */
  resume(): void {
    if (this.done) return;
    if (this._hostId !== null) {
      if (abi.anim.available) abi.anim.resume(this._hostId);
    } else {
      this._pausedEarly = false;
    }
  }

  /**
   * Starts the host call, unless it has started already.
   * @internal
   */
  _begin(): void {
    const start = this._start;
    if (start === null || this.done) return;
    this._start = null;
    start();
    if (this._pausedEarly && this._hostId !== null && abi.anim.available) abi.anim.pause(this._hostId);
  }

  /**
   * Starts a new handle at the end of the current turn, unless a sequence made in this turn holds
   * it. A sequence holds every handle after its first.
   * @internal
   */
  _launch(): void {
    queueMicrotask(() => {
      if (!this._held) this._begin();
    });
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

/**
 * Whether the player asks for less motion. The host reports it in its window-manager info
 * (`reducedMotion`); a host that does not report it gives false.
 *
 * @returns True when transitions and effects should not animate.
 * @example
 * if (cairn.reducedMotion()) { ... }
 */
export function reducedMotion(): boolean {
  const info = abi.wm.info() as { reducedMotion?: unknown } | null;
  return !!info && info.reducedMotion === true;
}

/** Reports that the host does not animate (once per library load); the end state is shown instead. */
function degradedAnimation(): void {
  reportDegraded("feature", "animation", "not_implemented");
}

// A host may have animation and still refuse a node (WaypointMU animates only its own named elements).
function refused(target: any, what: string): void {
  note("EFFECT_DROPPED", `${target._as || target.widget || "node"}.${what}`);
}

/**
 * Records the id the host returned for a started animation and registers the done callback. A host
 * that returns no id (`undefined` or `null`) cannot report the animation, so the handle finishes at
 * once, as a degraded animation does.
 */
function hostId(id: string | null | undefined, h: AnimHandle): string | null {
  if (id === undefined || id === null) {
    h._finish();
    return null;
  }
  abi.anim.done(id, () => h._finish());
  return id;
}

/** A handle that is done at once: a degraded animation. */
function doneNow(kind: string): AnimHandle {
  const h = new AnimHandle(kind);
  h._finish();
  return h;
}

/** Refuses a duration outside 0 to 5000 ms (section 3.2.17, rule 5). NaN is refused too. */
function checkMs(ms: number, what: string): void {
  if (!(ms >= 0 && ms <= 5000)) throw new CairnError("LIMIT_EXCEEDED", `${what} ms must be 0 to 5000: ${ms}`);
}

/**
 * Validates a tween's target properties, duration and easing.
 * @throws {CairnError} `UNSUPPORTED_PROPERTY`, `LIMIT_EXCEEDED` or `UNKNOWN_EASING`.
 */
function checkTween(to: Record<string, unknown>, opts: TweenOptions): { ms: number; ease: string } {
  for (const k of Object.keys(to || {})) {
    if (!ANIMATABLE.includes(k)) throw new CairnError("UNSUPPORTED_PROPERTY", `${k} is not an animatable property (section 3.2.17)`);
  }
  const ms = opts.ms ?? 200;
  checkMs(ms, "tween");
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
  const { ms, ease } = checkTween(to, opts);
  if (!abi.anim.available) {
    degradedAnimation();
    target._tweenFallback(to);
    return doneNow("tween");
  }
  // Reduced motion completes the transition at once, on the same path as a host without animation.
  if (reducedMotion()) {
    target._tweenFallback(to);
    return doneNow("tween");
  }
  const h = new AnimHandle("tween");
  h._start = () => {
    let id: any;
    try {
      id = abi.anim.tween(target.id, to, { ms, ease, delay: opts.delay ?? 0, loop: opts.loop ?? 0, yoyo: !!opts.yoyo });
    } catch {
      refused(target, "tween");
      target._tweenFallback(to);
      h._finish();
      return;
    }
    h._hostId = hostId(id, h);
  };
  h._jump = () => target._tweenFallback(to);
  if (opts.onDone) h.onDone(opts.onDone);
  h._launch();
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
  checkMs(opts.ms ?? 0, "effect");
  if (!abi.anim.available) {
    degradedAnimation();
    return doneNow("effect");
  }
  if (reducedMotion()) return doneNow("effect");
  const h = new AnimHandle("effect");
  h._start = () => {
    let id: any;
    try {
      id = abi.anim.effect(target.id, name, { period: opts.period ?? 1000, ms: opts.ms ?? 0 });
    } catch {
      refused(target, name);
      h._finish();
      return;
    }
    h._hostId = hostId(id, h);
  };
  if (opts.onDone) h.onDone(opts.onDone);
  h._launch();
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
  // Handles after the first start only when the one before them finishes or is stopped.
  for (const h of handles.slice(1)) h._held = true;
  const step = (i: number): void => {
    if (out.done) return;
    if (i >= handles.length) return out._finish();
    const h = handles[i];
    h._held = false;
    h._begin();
    h.onDone(() => step(i + 1));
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
 * Stops an animation. With `finish`, it jumps to its end state first.
 *
 * @param handle The handle.
 * @param opts `finish: true` to jump to the end state.
 */
export function stop(handle: AnimHandle, opts: { finish?: boolean } = {}): void {
  handle.stop(opts);
}

/**
 * Pauses an animation. A host that cannot pause degrades to a no-op.
 *
 * @param handle The handle.
 */
export function pause(handle: AnimHandle): void {
  handle.pause();
}

/**
 * Resumes a paused animation.
 *
 * @param handle The handle.
 */
export function resume(handle: AnimHandle): void {
  handle.resume();
}

/**
 * Animation as a namespace: `cairn.anim.tween(...)`, the same names in JavaScript and Lua.
 */
export const anim = { tween, effect, sequence, parallel, ease, stop, pause, resume, EFFECTS };
