// SPDX-License-Identifier: GPL-3.0-or-later
// cairn wpmu: the cairn UI library for wpmu (built from src/ and hosts/cairn.wpmu.js; do not edit).
var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// hosts/cairn.wpmu.js
var host = globalThis.wpmu;
var raw = host.ui._raw;
var abi = {
  // version: the ABI version this file implements. The library checks it at load against the
  // version it needs (src/version.ts, `abiVersion`). Bump it when any entry changes shape (docs/abi.md).
  version: 18,
  wm: {
    // op(windowId, op, arg?): window operations (title, surface, dock, float, tab, close, ...).
    op: (...a) => raw.wm.op(...a),
    // info(): the window manager's state: windows, screens, current, console, heads, and
    // reducedMotion (true when the player asks for less motion; the library reads it).
    info: (...a) => raw.wm.info(...a),
    // window(spec, node): create a window; returns its info.
    window: (...a) => raw.wm.window(...a),
    // focus(windowId, head): give a window the focus on a head.
    focus: (...a) => raw.wm.focus(...a),
    // frame(screen, node): set the screen's frame node.
    frame: (...a) => raw.wm.frame(...a),
    // tile(screen, direction, windowIds): arrange windows on a screen.
    tile: (...a) => raw.wm.tile(...a),
    // show(screen, head): show a screen on a head.
    show: (...a) => raw.wm.show(...a),
    // screen(name): create or select a screen.
    screen: (...a) => raw.wm.screen(...a),
    // patch(tree, patches): apply one atomic batch of patches to a tree.
    patch: (...a) => raw.wm.patch(...a),
    // on(handler): subscribe to window-manager events.
    on: (...a) => raw.wm.on(...a),
    // attention(windowId, level): flag a window that needs the user's eye; level "clear" removes it.
    attention: (...a) => raw.wm.attention(...a),
    data: {
      // get(path): read package data.
      get: (...a) => raw.wm.data.get(...a),
      // set(path, value): write package data.
      set: (...a) => raw.wm.data.set(...a)
    },
    theme: {
      // get(name?): a theme by name, or the current one.
      get: (...a) => raw.wm.theme.get(...a),
      // set(name): make a theme current.
      set: (...a) => raw.wm.theme.set(...a),
      // register(spec): add a theme.
      register: (...a) => raw.wm.theme.register(...a),
      // extend(base, name, overrides): a new theme from a base.
      extend: (...a) => raw.wm.theme.extend(...a),
      // state(name): switch the current theme's named state.
      state: (...a) => raw.wm.theme.state(...a)
    }
  },
  // anim: the host's animation, the engine's renderer animation at ui._raw.anim (engine ABI 18).
  // available is false when the host has no such object, and cairn degrades.
  anim: {
    available: typeof raw.anim === "object" && raw.anim !== null,
    // tween(targetId, to, opts): start a tween; returns the host's animation id.
    tween: (...a) => raw.anim.tween(...a),
    // effect(targetId, name, opts): start a standard effect; returns the host's id.
    effect: (...a) => raw.anim.effect(...a),
    // stop(animationId, opts): stop an animation.
    stop: (...a) => raw.anim.stop(...a),
    // pause(animationId) and resume(animationId).
    pause: (...a) => raw.anim.pause(...a),
    resume: (...a) => raw.anim.resume(...a),
    // done(animationId, fn): call fn once the animation finishes or stops.
    done: (...a) => raw.anim.done(...a)
  },
  // el: the host's element entries, by element name (the node's id), not by window id. setState
  // exists only when the host draws element states; its absence is how the library knows to emulate
  // hover (src/element.ts checks `abi.el.setState !== undefined`).
  el: {
    // bind(name, prop, source): bind a property of the element to data.
    bind: (...a) => host.ui.el.bind(...a),
    // set(name, props): set the element's props, including `states` (the overrides of each state).
    set: (...a) => host.ui.el.set(...a),
    // setState(name, state, on): mark a state of the element as holding or not.
    ...typeof host.ui.el?.setState === "function" ? { setState: (...a) => host.ui.el.setState(...a) } : {}
  },
  workspace: {
    // open(spec, onEvent): open a workspace; returns its tree id.
    open: (...a) => raw.workspace.open(...a),
    // call(tree, operation, ...args): an operation on an open workspace.
    call: (...a) => raw.workspace.call(...a)
  },
  // catalogue(): the event catalogue (widget name to its event names).
  catalogue: (...a) => raw.catalogue(...a),
  // callback(fn): register a callback with the host; returns an id.
  callback: (...a) => raw.callback(...a),
  // timer: the host's timers, from the wpmu global (not the UI raw object). after(ms, fn) and
  // every(ms, fn) return a handle; cancel(handle) stops either.
  timer: {
    after: (...a) => host.timer.after(...a),
    every: (...a) => host.timer.every(...a),
    cancel: (...a) => host.timer.cancel(...a)
  },
  // gmcp.supportReport(pkg, items): report what cairn degraded (GMCP+ 3.3.11). pkg "" is the client
  // as a whole. Without a host report, the call does nothing (the degrade keeps the end state).
  gmcp: {
    supportReport: typeof host.gmcp?.supportReport === "function" ? (...a) => host.gmcp.supportReport(...a) : () => void 0
  },
  // log(level, text): write to the host's log. level is "error", "warn" or "info".
  log: (level, text) => host.log[level](text),
  // install(api): publish the library's public API on the host global (wpmu.ui).
  install: (api2) => Object.assign(host.ui, api2)
};

// src/errors.ts
var CairnError = class extends Error {
  /**
   * @param code A stable code.
   * @param message A message for people.
   * @param reason The reason name from the report vocabulary, if the error has one.
   */
  constructor(code, message, reason = null) {
    super(message);
    /** A stable machine-readable code, such as `"UNKNOWN_EASING"` or `"UNSUPPORTED"`. */
    __publicField(this, "code");
    /**
     * The reason name from GMCP+ section 3.3.11 (Appendix D of the protocol), or null. Set on
     * `ABI_MISMATCH`, whose reason is `abi_mismatch`.
     */
    __publicField(this, "reason");
    this.name = "CairnError";
    this.code = code;
    this.reason = reason;
  }
};
var CairnUnsupported = class extends CairnError {
  /**
   * @param cairnName The cairn name.
   * @param feature The feature set.
   */
  constructor(cairnName, feature) {
    super("UNSUPPORTED", `${cairnName} is not supported on this host (feature ${feature})`);
    /** The cairn name that is not supported, such as `"anim.progress"`. Also the error's `name`. */
    __publicField(this, "cairnName");
    /** The feature set the name belongs to, such as `"animation"` (section 3.2.11). */
    __publicField(this, "feature");
    this.name = cairnName;
    this.cairnName = cairnName;
    this.feature = feature;
  }
};

// src/version.ts
var version = "0.2.0";
var abiVersion = 18;
var requiresEngine = ">=0.1.0-beta9";
if (abi.version !== abiVersion) {
  throw new CairnError("ABI_MISMATCH", `cairn ${version} needs host ABI ${abiVersion}; the host provides ${String(abi.version)}`, "abi_mismatch");
}

// src/ease.ts
var C1 = 1.70158;
var C2 = C1 * 1.525;
var C3 = C1 + 1;
var C4 = 2 * Math.PI / 3;
var C5 = 2 * Math.PI / 4.5;
var outBounce = (t) => {
  const n = 7.5625;
  const d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};
var IN = {
  Quad: (t) => t * t,
  Cubic: (t) => t * t * t,
  Quart: (t) => t ** 4,
  Quint: (t) => t ** 5,
  Sine: (t) => 1 - Math.cos(t * Math.PI / 2),
  Expo: (t) => t === 0 ? 0 : 2 ** (10 * t - 10),
  Circ: (t) => 1 - Math.sqrt(1 - t * t),
  Back: (t) => C3 * t * t * t - C1 * t * t,
  Elastic: (t) => t === 0 || t === 1 ? t : -(2 ** (10 * t - 10)) * Math.sin((t * 10 - 10.75) * C4),
  Bounce: (t) => 1 - outBounce(1 - t)
};
var OUT = {
  Quad: (t) => 1 - (1 - t) * (1 - t),
  Cubic: (t) => 1 - (1 - t) ** 3,
  Quart: (t) => 1 - (1 - t) ** 4,
  Quint: (t) => 1 - (1 - t) ** 5,
  Sine: (t) => Math.sin(t * Math.PI / 2),
  Expo: (t) => t === 1 ? 1 : 1 - 2 ** (-10 * t),
  Circ: (t) => Math.sqrt(1 - (t - 1) * (t - 1)),
  Back: (t) => 1 + C3 * (t - 1) ** 3 + C1 * (t - 1) * (t - 1),
  Elastic: (t) => t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * C4) + 1,
  Bounce: outBounce
};
var INOUT = {
  Quad: (t) => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2,
  Cubic: (t) => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2,
  Quart: (t) => t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2,
  Quint: (t) => t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2,
  Sine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  Expo: (t) => t === 0 ? 0 : t === 1 ? 1 : t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2,
  Circ: (t) => t < 0.5 ? (1 - Math.sqrt(1 - (2 * t) ** 2)) / 2 : (Math.sqrt(1 - (-2 * t + 2) ** 2) + 1) / 2,
  Back: (t) => t < 0.5 ? (2 * t) ** 2 * ((C2 + 1) * 2 * t - C2) / 2 : ((2 * t - 2) ** 2 * ((C2 + 1) * (t * 2 - 2) + C2) + 2) / 2,
  Elastic: (t) => t === 0 || t === 1 ? t : t < 0.5 ? -(2 ** (20 * t - 10) * Math.sin((20 * t - 11.125) * C5)) / 2 : 2 ** (-20 * t + 10) * Math.sin((20 * t - 11.125) * C5) / 2 + 1,
  Bounce: (t) => t < 0.5 ? (1 - outBounce(1 - 2 * t)) / 2 : (1 + outBounce(2 * t - 1)) / 2
};
var EASINGS = { linear: (t) => t, smooth: (t) => t * t * (3 - 2 * t) };
for (const family of Object.keys(IN)) {
  EASINGS["in" + family] = IN[family];
  EASINGS["out" + family] = OUT[family];
  EASINGS["inOut" + family] = INOUT[family];
}
var DEFAULT_EASE = "outCubic";
function easeFn(name) {
  if (!name) return EASINGS[DEFAULT_EASE];
  if (Object.prototype.hasOwnProperty.call(EASINGS, name)) return EASINGS[name];
  const steps = /^steps\((\d+)\)$/.exec(name);
  if (steps) {
    const n = Number(steps[1]);
    if (n < 1 || n > 100) throw new CairnError("UNKNOWN_EASING", `steps(n) needs n from 1 to 100: ${name}`);
    return (t) => Math.min(1, Math.floor(t * n) / n);
  }
  const bez = /^cubic\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\)$/.exec(name);
  if (bez) {
    const [x1, y1, x2, y2] = bez.slice(1).map(Number);
    if (![x1, y1, x2, y2].every(Number.isFinite)) throw new CairnError("UNKNOWN_EASING", `cubic() needs four numbers: ${name}`);
    if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) throw new CairnError("UNKNOWN_EASING", `cubic() x values must be 0..1: ${name}`);
    return cubicBezier(x1, y1, x2, y2);
  }
  throw new CairnError("UNKNOWN_EASING", `unknown easing: ${name}`);
}
function cubicBezier(x1, y1, x2, y2) {
  const bx = (s) => 3 * (1 - s) * (1 - s) * s * x1 + 3 * (1 - s) * s * s * x2 + s * s * s;
  const by = (s) => 3 * (1 - s) * (1 - s) * s * y1 + 3 * (1 - s) * s * s * y2 + s * s * s;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (bx(mid) < t) lo = mid;
      else hi = mid;
    }
    return by((lo + hi) / 2);
  };
}

// src/report.ts
var sent = /* @__PURE__ */ new Set();
function reportDegraded(kind, name, reason) {
  const key = `${kind} ${name} ${reason}`;
  if (sent.has(key)) return;
  sent.add(key);
  abi.gmcp.supportReport("", [{ kind, name, reason }]);
}

// src/anim.ts
var EFFECTS = ["sweep", "pulse", "blink", "scan", "shimmer", "flicker"];
var ANIMATABLE = ["x", "y", "w", "h", "opacity", "scale", "scaleX", "scaleY", "rotation", "fill", "stroke", "glow"];
var AnimHandle = class {
  /**
   * @param kind The kind of animation.
   */
  constructor(kind) {
    /** True once the animation has finished or been stopped. */
    __publicField(this, "done", false);
    /** The kind of animation: `"tween"`, `"effect"`, `"sequence"` or `"parallel"`. */
    __publicField(this, "kind");
    /** @internal */
    __publicField(this, "_hostId", null);
    /** @internal The host call, held until the handle begins (see `_launch`). */
    __publicField(this, "_start", null);
    /** @internal True while a sequence has not yet reached this handle. */
    __publicField(this, "_held", false);
    /** @internal Jumps a handle that has not begun to its end state. */
    __publicField(this, "_jump", null);
    /** @internal A pause requested before the handle began. */
    __publicField(this, "_pausedEarly", false);
    __publicField(this, "_listeners", []);
    this.kind = kind;
  }
  /**
   * Calls `fn` once the animation finishes or stops. If it already has, `fn` is called now.
   *
   * @param fn The listener.
   * @returns This handle, for chaining.
   */
  onDone(fn) {
    if (this.done) fn(this);
    else this._listeners.push(fn);
    return this;
  }
  /**
   * Stops the animation. With `finish`, it jumps to its end state first.
   *
   * @param opts `finish: true` to jump to the end state.
   */
  stop(opts = {}) {
    if (this.done) return;
    if (this._hostId === null && this._start !== null && opts.finish && this._jump) this._jump();
    if (this._hostId !== null && abi.anim.available) abi.anim.stop(this._hostId, opts);
    this._start = null;
    this._finish();
  }
  /**
   * Pauses a running animation. A host that cannot pause degrades to a no-op.
   */
  pause() {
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
  resume() {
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
  _begin() {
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
  _launch() {
    queueMicrotask(() => {
      if (!this._held) this._begin();
    });
  }
  /** @internal */
  _finish() {
    if (this.done) return;
    this.done = true;
    const ls = this._listeners;
    this._listeners = [];
    for (const fn of ls) fn(this);
  }
};
function reducedMotion() {
  const info = abi.wm.info();
  return !!info && info.reducedMotion === true;
}
function degradedAnimation() {
  reportDegraded("feature", "animation", "not_implemented");
}
function hostId(id, h) {
  if (id === void 0 || id === null) {
    h._finish();
    return null;
  }
  abi.anim.done(id, () => h._finish());
  return id;
}
function doneNow(kind) {
  const h = new AnimHandle(kind);
  h._finish();
  return h;
}
function checkMs(ms, what) {
  if (!(ms >= 0 && ms <= 5e3)) throw new CairnError("LIMIT_EXCEEDED", `${what} ms must be 0 to 5000: ${ms}`);
}
function checkTween(to, opts) {
  for (const k of Object.keys(to || {})) {
    if (!ANIMATABLE.includes(k)) throw new CairnError("UNSUPPORTED_PROPERTY", `${k} is not an animatable property (section 3.2.17)`);
  }
  const ms = opts.ms ?? 200;
  checkMs(ms, "tween");
  const ease2 = opts.ease ?? DEFAULT_EASE;
  easeFn(ease2);
  return { ms, ease: ease2 };
}
function tween(target, to, opts = {}) {
  const { ms, ease: ease2 } = checkTween(to, opts);
  if (!abi.anim.available) {
    degradedAnimation();
    target._tweenFallback(to);
    return doneNow("tween");
  }
  if (reducedMotion()) {
    target._tweenFallback(to);
    return doneNow("tween");
  }
  const h = new AnimHandle("tween");
  h._start = () => {
    h._hostId = hostId(abi.anim.tween(target.id, to, { ms, ease: ease2, delay: opts.delay ?? 0, loop: opts.loop ?? 0, yoyo: !!opts.yoyo }), h);
  };
  h._jump = () => target._tweenFallback(to);
  if (opts.onDone) h.onDone(opts.onDone);
  h._launch();
  return h;
}
function effect(target, name, opts = {}) {
  if (!EFFECTS.includes(name)) throw new CairnError("UNKNOWN_EFFECT", `unknown effect: ${name}`);
  checkMs(opts.ms ?? 0, "effect");
  if (!abi.anim.available) {
    degradedAnimation();
    return doneNow("effect");
  }
  if (reducedMotion()) return doneNow("effect");
  const h = new AnimHandle("effect");
  h._start = () => {
    h._hostId = hostId(abi.anim.effect(target.id, name, { period: opts.period ?? 1e3, ms: opts.ms ?? 0 }), h);
  };
  if (opts.onDone) h.onDone(opts.onDone);
  h._launch();
  return h;
}
function sequence(...handles) {
  const out = new AnimHandle("sequence");
  for (const h of handles.slice(1)) h._held = true;
  const step = (i) => {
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
function parallel(...handles) {
  const out = new AnimHandle("parallel");
  let left = handles.length;
  if (left === 0) out._finish();
  for (const h of handles) h.onDone(() => {
    if (--left === 0) out._finish();
  });
  return out;
}
function ease(name, t) {
  return easeFn(name)(t);
}
function stop(handle, opts = {}) {
  handle.stop(opts);
}
function pause(handle) {
  handle.pause();
}
function resume(handle) {
  handle.resume();
}
var anim = { tween, effect, sequence, parallel, ease, stop, pause, resume, EFFECTS };

// src/core.ts
var pending = /* @__PURE__ */ new Map();
var scheduled = false;
function queue(tree, ...ps) {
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
function flush() {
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
var uiToApi = { click: "click", pick: "pick", select: "select", change: "change", submit: "submit", toggle: "toggle", resize: "resize", key: "key", link: "link" };
var dispatcherId = null;
function dispatcher() {
  if (dispatcherId === null) dispatcherId = abi.callback(onUIEvent);
  return dispatcherId;
}
var catalogue = null;
function eventsOf(widget) {
  if (catalogue === null) catalogue = abi.catalogue();
  return catalogue[widget] || [];
}
var byNode = /* @__PURE__ */ new Map();
var registry = /* @__PURE__ */ new Map();
function onUIEvent(e) {
  const el = byNode.get(e.tree + "|" + e.node) || null;
  const evt = {
    type: uiToApi[e.name] || e.name,
    target: el,
    value: e.value,
    stopPropagation() {
    }
  };
  if (evt.type === "pick") evt.contact = e.value;
  if (evt.type === "select") evt.item = e.value;
  dispatchEvent(el, evt);
}
function dispatchEvent(start, evt) {
  let stopped = false;
  evt.stopPropagation = () => {
    stopped = true;
  };
  let cur = start;
  while (cur && !stopped) {
    cur._emit(evt);
    cur = cur.parent;
  }
  if (!stopped) hooks.wm._emit(evt);
}
var hooks = { label: null, wm: null };

// src/data.ts
var Computed = class {
  constructor(expr, vars = {}) {
    __publicField(this, "expr", expr);
    __publicField(this, "vars", vars);
  }
};
function computed(expr, vars) {
  return new Computed(expr, vars || {});
}
var Verb = class {
  constructor(template, args = {}) {
    __publicField(this, "template", template);
    __publicField(this, "args", args);
  }
};
function verb(template, args) {
  return new Verb(template, args || {});
}
var data = {
  set(path, v) {
    flush();
    abi.wm.data.set(path, v);
  },
  get(path) {
    return abi.wm.data.get(path);
  }
};

// src/element.ts
var LIFECYCLE_EVENTS = ["change", "show", "hide"];
var STATES = ["hover", "down", "focus", "selected"];
function len(v) {
  if (v === void 0 || v === null) return void 0;
  return typeof v === "number" ? `${v}c` : String(v);
}
var seq = 0;
function nextSeq() {
  return ++seq;
}
var Element = class {
  constructor(kind, widget, props = {}, map = {}) {
    /**
     * The node's identifier. Unique within its tree.
     */
    __publicField(this, "id");
    /**
     * The element kind the host draws, such as `label` or `gauge`.
     */
    __publicField(this, "kind");
    /**
     * The catalogue widget the kind renders as.
     */
    __publicField(this, "widget");
    /**
     * The container this node is in, or null at the top.
     */
    __publicField(this, "parent", null);
    __publicField(this, "_tree", null);
    __publicField(this, "_props", {});
    __publicField(this, "_layout", {});
    __publicField(this, "_bind", {});
    __publicField(this, "_scope", {});
    __publicField(this, "_on", {});
    __publicField(this, "_handlers", /* @__PURE__ */ new Map());
    __publicField(this, "_map");
    /** @internal The overrides for each state, by name (see `state`). */
    __publicField(this, "_states", {});
    __publicField(this, "_hovered", false);
    __publicField(this, "_saved", {});
    __publicField(this, "_hoverWired", false);
    this.kind = kind;
    this.widget = widget;
    this._map = map;
    this.id = props.id !== void 0 ? String(props.id) : `_${kind}${++seq}`;
    registry.set(this.id, this);
    for (const k of Object.keys(props)) {
      if (k !== "id") this._apply(k, props[k]);
    }
  }
  // --- property plumbing ---
  /** Maps an API property to node changes; returns patches when mounted. */
  _apply(k, v) {
    const ps = [];
    const id = this.id;
    const setProp = (prop, value) => {
      if (value instanceof Computed) return bindProp(prop, value);
      if (value === void 0) delete this._props[prop];
      else this._props[prop] = value;
      ps.push({ op: "set_prop", node: id, prop, value: value === void 0 ? null : value });
    };
    const bindProp = (prop, src) => {
      let path;
      if (src instanceof Computed) {
        path = "=" + src.expr;
        if (Object.keys(src.vars).length) {
          Object.assign(this._scope, src.vars);
          this._props.scope = { ...this._scope };
          ps.push({ op: "set_prop", node: id, prop: "scope", value: this._props.scope });
        }
      } else {
        path = src;
      }
      this._bind[prop] = path;
      ps.push({ op: "bind", node: id, prop, value: path });
    };
    const setLayout = () => ps.push({ op: "set_layout", node: id, layout: { ...this._layout } });
    switch (k) {
      case "visible":
        this._layout.hidden = !v;
        setLayout();
        break;
      case "layout":
        for (const lk of Object.keys(v || {})) this._apply(lk, v[lk]).forEach((p) => ps.push(p));
        break;
      case "size":
        if (v?.w !== void 0) this._layout.w = len(v.w);
        if (v?.h !== void 0) this._layout.h = len(v.h);
        setLayout();
        break;
      // A number is the widget's own prop (a gauge's range); a table is the layout bounds.
      case "min":
        if (typeof v !== "object" || v === null) {
          setProp(this._map[k] || k, v);
          break;
        }
        if (v?.w !== void 0) this._layout.min_w = len(v.w);
        if (v?.h !== void 0) this._layout.min_h = len(v.h);
        setLayout();
        break;
      case "max":
        if (typeof v !== "object" || v === null) {
          setProp(this._map[k] || k, v);
          break;
        }
        if (v?.w !== void 0) this._layout.max_w = len(v.w);
        if (v?.h !== void 0) this._layout.max_h = len(v.h);
        setLayout();
        break;
      case "grow":
        this._layout.weight = Number(v);
        setLayout();
        break;
      case "gap":
      case "pad":
        this._layout[k] = len(v);
        setLayout();
        break;
      case "overflow":
      case "collapse":
      case "order":
        this._layout[k] = v;
        setLayout();
        break;
      case "tooltip":
        setProp("tip", v);
        break;
      case "style": {
        const style = {};
        for (const sk of Object.keys(v || {})) {
          const sv = v[sk];
          if (sv instanceof Computed || typeof sv === "string" && /^(gmcp|data|var|cmcp):/.test(sv)) {
            bindProp(sk === "fill" || sk === "color" ? sk : "style_" + sk, sv);
          } else {
            style[sk] = sv;
          }
        }
        setProp("style", style);
        break;
      }
      case "variants": {
        const out = {};
        for (const vk of Object.keys(v || {})) {
          const o = {};
          for (const pk of Object.keys(v[vk] || {})) o[this._map[pk] || pk] = v[vk][pk];
          out[vk] = o;
        }
        setProp("variants", out);
        break;
      }
      case "verb":
        if (v instanceof Verb) this._setVerb(v);
        else setProp("verb", v);
        break;
      default:
        setProp(this._map[k] || k, v);
    }
    return ps;
  }
  _setVerb(v) {
    const ev = this.widget === "list" || this.widget === "tree" || this.widget === "table" ? "select" : "click";
    const args = {};
    for (const k of Object.keys(v.args)) args[k] = v.args[k];
    this._on[ev] = { command: v.template, args };
    if (this._tree) this._replace();
  }
  /** Replaces this node (after a change to its actions). */
  _replace() {
    if (this._tree) queue(this._tree, { op: "replace", node: this.id, sub: this._node() });
  }
  _get(k) {
    if (k === "visible") return !this._layout.hidden;
    if (k === "tooltip") return this._props.tip;
    return this._props[this._map[k] || k];
  }
  _set(k, v) {
    const ps = this._apply(k, v);
    if (this._tree && ps.length) queue(this._tree, ...ps);
  }
  /** Sets several properties in one patch. */
  set(props) {
    for (const k of Object.keys(props)) this._set(k, props[k]);
    return this;
  }
  /** Binds a property to live data ("gmcp:Char.Vitals.hp", "data:ops.target", "var:x", "cmcp:...")
   * or a computed value; it is evaluated natively whenever the data changes. */
  bind(prop, source) {
    const uiProp = prop === "items" ? this._map.items || "rows" : this._map[prop] || prop;
    let path;
    const ps = [];
    if (source instanceof Computed) {
      path = "=" + source.expr;
      if (Object.keys(source.vars).length) {
        Object.assign(this._scope, source.vars);
        this._props.scope = { ...this._scope };
        ps.push({ op: "set_prop", node: this.id, prop: "scope", value: this._props.scope });
      }
    } else {
      path = source;
    }
    this._bind[uiProp] = path;
    ps.push({ op: "bind", node: this.id, prop: uiProp, value: path });
    if (this._tree) queue(this._tree, ...ps);
    return this;
  }
  /**
   * Removes a binding from a property.
   * @param prop The property name.
   * @returns This node.
   */
  unbind(prop) {
    const uiProp = this._map[prop] || prop;
    delete this._bind[uiProp];
    if (this._tree) queue(this._tree, { op: "bind", node: this.id, prop: uiProp, value: "" });
    return this;
  }
  /** Listens to an event (chainable); events bubble from the element through its containers to the
   * window and the WindowManager. off(ev, fn) removes the listener. */
  on(ev, fn) {
    let l = this._handlers.get(ev);
    if (!l) {
      l = [];
      this._handlers.set(ev, l);
    }
    l.push(fn);
    return this;
  }
  /**
   * Removes an event listener.
   * @param ev The event name.
   * @param fn The listener to remove.
   * @returns This node.
   */
  off(ev, fn) {
    const l = this._handlers.get(ev);
    const i = l ? l.indexOf(fn) : -1;
    if (i >= 0) l.splice(i, 1);
    return this;
  }
  _emit(e) {
    for (const fn of this._handlers.get(e.type) || []) fn(e);
    if (e.type === "click") for (const fn of this._handlers.get("press") || []) fn(e);
  }
  /**
   * Sets the property overrides for one state of this element (GMCP+ section 3.2.17). On a host that
   * draws states (`abi.el.setState` is present), the host applies them. Otherwise hover is emulated: the
   * overrides are applied on hover and the previous values are restored on leave, through the same
   * setter as `el.<prop>`. `down`, `focus` and `selected` have no effect without host support.
   *
   * @param name One of `hover`, `down`, `focus`, `selected`.
   * @param props The property values the state sets, by name.
   * @returns This node.
   * @throws {CairnError} `UNKNOWN_STATE` for another name.
   *
   * @example
   * btn.state("hover", { style: { fill: "accent" } });
   */
  state(name, props) {
    if (!STATES.includes(name)) throw new CairnError("UNKNOWN_STATE", `unknown state: ${name}`);
    this._states[name] = { ...this._states[name] || {}, ...props };
    if (abi.el.setState !== void 0) {
      if (this._tree) this._sendStates();
    } else if (name === "hover") {
      if (!this._hoverWired) {
        this._hoverWired = true;
        this.on("hover", (e) => {
          if (e.target === this) this._hover(true);
        });
        this.on("leave", (e) => {
          if (e.target === this) this._hover(false);
        });
      }
      if (this._tree) this._replace();
    }
    return this;
  }
  /** Applies the hover overrides, or restores the values they replaced. @internal */
  _hover(on) {
    const over = this._states.hover || {};
    if (on && !this._hovered) {
      this._hovered = true;
      this._saved = {};
      for (const k of Object.keys(over)) this._saved[k] = this._get(k);
      for (const k of Object.keys(over)) this._set(k, over[k]);
    } else if (!on && this._hovered) {
      this._hovered = false;
      for (const k of Object.keys(this._saved)) this._set(k, this._saved[k]);
      this._saved = {};
    }
  }
  /**
   * Sends the element's `states` map (the overrides of each state, by name) to the host, by the
   * element's name. Sent in a microtask, after the patches that create the node are flushed.
   * @internal
   */
  _sendStates() {
    const id = this.id;
    const states = { ...this._states };
    queueMicrotask(() => abi.el.set(id, { states }));
  }
  /** Per-display adaptations: { tui: {...}, reader: {...}, narrow: {...}, gui: {...} }, chosen by the engine. */
  variants(v) {
    this._set("variants", v);
    return this;
  }
  /**
   * Animates properties of this node from their current values to the given ones (GMCP+
   * section 3.2.17). The renderer steps it; no script runs per frame.
   *
   * The legacy form `animate(prop, value, ms, ease)` is kept for one cairn version.
   *
   * @param to The property values to reach, by name.
   * @param opts Timing and easing (see {@link TweenOptions}).
   * @returns The handle.
   * @throws {CairnError} `UNKNOWN_EASING` or `LIMIT_EXCEEDED`.
   *
   * @example
   * el.animate({ opacity: 0 }, { ms: 300, ease: "outCubic" });
   */
  animate(...args) {
    if (typeof args[0] === "string") {
      const [prop, value, ms, ease2] = args;
      return tween(this, { [prop]: value }, { ms: Number(ms ?? 200), ease: ease2 && ease2 !== "ease" ? ease2 : void 0 });
    }
    return tween(this, args[0], args[1] ?? {});
  }
  /**
   * Plays a standard effect on this node (GMCP+ section 3.2.17).
   *
   * @param name One of the six standard effects.
   * @param opts The period, the total time and a done listener.
   * @returns The handle.
   * @throws {CairnError} `UNKNOWN_EFFECT`.
   *
   * @example
   * el.effect("pulse", { period: 1000 });
   */
  effect(name, opts = {}) {
    return effect(this, name, opts);
  }
  /**
   * Sets properties at once. Called by the animation module when the host cannot animate, so
   * the node shows its end state.
   *
   * @param props The property values, by name.
   * @internal
   */
  _tweenFallback(props) {
    for (const k of Object.keys(props)) this._set(this._map[k] || k, props[k]);
  }
  /** Unmounts and frees the element. */
  dispose() {
    if (this.parent) this.parent.remove(this);
    this._unmount();
    registry.delete(this.id);
  }
  _node() {
    const on = {};
    for (const ev of eventsOf(this.widget)) on[ev] = { callback: dispatcher() };
    for (const ev of LIFECYCLE_EVENTS) on[ev] = { callback: dispatcher() };
    for (const ev of Object.keys(this._on)) on[ev] = { ...on[ev] || {}, ...this._on[ev] };
    if (abi.el.setState === void 0 && this._states.hover) {
      on.hover = { callback: dispatcher() };
      on.leave = { callback: dispatcher() };
    }
    const n = { id: this.id, widget: this.widget, props: { ...this._props }, on };
    if (Object.keys(this._bind).length) n.bind = { ...this._bind };
    if (Object.keys(this._layout).length) n.layout = { ...this._layout };
    return n;
  }
  _mount(tree) {
    this._tree = tree;
    byNode.set(tree + "|" + this.id, this);
    if (abi.el.setState !== void 0 && Object.keys(this._states).length) this._sendStates();
  }
  _unmount() {
    if (this._tree) byNode.delete(this._tree + "|" + this.id);
    this._tree = null;
  }
};
function accessors(cls, names) {
  for (const n of names) {
    Object.defineProperty(cls.prototype, n, {
      get() {
        return this._get(n);
      },
      set(v) {
        this._set(n, v);
      },
      configurable: true
    });
  }
}
accessors(Element, ["visible", "enabled", "label", "role", "tooltip", "style"]);
function toElement(c) {
  if (!c) return null;
  if (typeof c === "string") return hooks.label({ text: c });
  return c;
}
var Container = class _Container extends Element {
  constructor() {
    super(...arguments);
    /**
     * The child nodes, in order.
     */
    __publicField(this, "children", []);
  }
  /**
   * Adds children at the end.
   * @param cs The children.
   * @returns This container.
   */
  add(...cs) {
    for (const c of cs) this.insert(-1, c);
    return this;
  }
  /**
   * Inserts a child at a position.
   * @param index The position; -1 for the end.
   * @param c The child.
   * @returns This container.
   */
  insert(i, c) {
    const el = toElement(c);
    if (!el) return this;
    el.parent = this;
    if (i < 0 || i >= this.children.length) this.children.push(el);
    else this.children.splice(i, 0, el);
    if (this._tree) {
      queue(this._tree, { op: "insert", node: this.id, sub: el._node(), index: i });
      el._mount(this._tree);
    }
    return this;
  }
  /**
   * Removes a child.
   * @param c The child.
   * @returns This container.
   */
  remove(c) {
    const i = this.children.indexOf(c);
    if (i < 0) return this;
    this.children.splice(i, 1);
    c.parent = null;
    if (this._tree) queue(this._tree, { op: "remove", node: c.id });
    c._unmount();
    return this;
  }
  /**
   * Removes every child.
   * @returns This container.
   */
  clear() {
    for (const c of [...this.children]) this.remove(c);
    return this;
  }
  _node() {
    const n = super._node();
    n.children = this.children.map((c) => c._node());
    return n;
  }
  _mount(tree) {
    super._mount(tree);
    for (const c of this.children) c._mount(tree);
  }
  _unmount() {
    for (const c of this.children) c._unmount();
    super._unmount();
  }
  /** Finds an element of this package by id, below this container. */
  find(id) {
    for (const c of this.children) {
      if (c.id === id) return c;
      if (c instanceof _Container) {
        const f = c.find(id);
        if (f) return f;
      }
    }
    return void 0;
  }
};

// src/window.ts
function specOf(o) {
  const size = (s) => s ? { w: len(s.w), h: len(s.h) } : void 0;
  const spec = { ...o, size: size(o.size), min: size(o.min), max: size(o.max) };
  if (o.at) spec.at = { x: len(o.at.x), y: len(o.at.y) };
  if (o.variants) {
    spec.variants = {};
    for (const k of Object.keys(o.variants)) spec.variants[k] = specOf(o.variants[k]);
  }
  return spec;
}
var Window = class extends Container {
  constructor(opts, existing) {
    const key = existing ? existing.id : opts.id || `w${nextSeq()}`;
    super("window", "stack", { id: `root:${key}` });
    /**
     * The window's id in the window manager.
     */
    __publicField(this, "windowId");
    __publicField(this, "_opts");
    registry.delete(this.id);
    this._layout.dir = "col";
    this._opts = { ...opts };
    this.windowId = existing ? existing.id : opts.id || "";
    if (existing) this._mount(existing.tree);
  }
  _open() {
    flush();
    const r = abi.wm.window(specOf(this._opts), this._node());
    this.windowId = r.id;
    this._mount(r.tree);
    windows.set(this.windowId, this);
    return this;
  }
  _info() {
    return abi.wm.info().windows.find((w) => w.id === this.windowId) || {};
  }
  /**
   * The window's title.
   */
  get title() {
    return this._info().title;
  }
  /**
   * Sets the window's title.
   * @param t The title.
   */
  set title(t) {
    abi.wm.op(this.windowId, "title", t);
  }
  /**
   * The window's surface (tile, dock, float, tab, overlay, fullscreen or window).
   */
  get surface() {
    return this._info().surface;
  }
  /**
   * Sets the window's surface.
   * @param s The surface: tile, dock, float, tab, overlay, fullscreen or window.
   */
  set surface(s) {
    abi.wm.op(this.windowId, "surface", s);
  }
  /**
   * The window's stacking order.
   */
  get z() {
    return this._info().z;
  }
  /**
   * Minimises the window.
   * @returns This window.
   */
  minimise() {
    abi.wm.op(this.windowId, "minimise");
  }
  /**
   * Restores a minimised or maximised window.
   * @returns This window.
   */
  restore() {
    abi.wm.op(this.windowId, "restore");
  }
  /**
   * Maximises the window.
   * @returns This window.
   */
  maximise() {
    abi.wm.op(this.windowId, "maximise");
  }
  /**
   * Raises the window above the others.
   * @returns This window.
   */
  raise() {
    abi.wm.op(this.windowId, "raise");
  }
  /**
   * Gives the window the focus on a head.
   * @param head The head, optional.
   * @returns This window.
   */
  focus(head) {
    abi.wm.focus(this.windowId, head || "");
  }
  /**
   * Docks the window to an edge of its screen.
   * @param edge `left`, `right`, `top` or `bottom`.
   * @returns This window.
   */
  dockTo(edge) {
    abi.wm.op(this.windowId, "dock", edge);
  }
  /**
   * Floats the window at a position.
   * @param at The position: `{x, y}`, or null to float where it is.
   * @returns This window.
   */
  float(at) {
    abi.wm.op(this.windowId, "float", at ? { x: len(at.x), y: len(at.y) } : null);
  }
  /**
   * Puts the window in a tab group with another window.
   * @param other The other window.
   * @returns This window.
   */
  tabWith(other) {
    abi.wm.op(this.windowId, "tab", other.windowId);
  }
  /**
   * Closes the window.
   */
  close() {
    flush();
    abi.wm.op(this.windowId, "close");
  }
  /** Window variants change its surface, dock or size per display. */
  variants(v) {
    this._opts.variants = v;
    abi.wm.op(this.windowId, "spec", specOf(this._opts));
    return this;
  }
  _closed() {
    windows.delete(this.windowId);
    this._unmount();
    this._emit({ type: "close", target: this, value: null, stopPropagation() {
    } });
  }
};
var windows = /* @__PURE__ */ new Map();

// src/screen.ts
var Screen = class {
  constructor(name) {
    __publicField(this, "name", name);
    __publicField(this, "_frame", null);
  }
  /**
   * The screen's frame: themed chrome around its panels, or null.
   */
  get frame() {
    return this._frame;
  }
  /**
   * Sets the screen's frame.
   * @param f The frame, or null to remove it.
   */
  set frame(f) {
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
  tile(dir, ...ws) {
    flush();
    abi.wm.tile(this.name, dir === "row" ? "row" : "column", ws.map((w) => w.windowId));
    return this;
  }
  /**
   * The windows on this screen, in order.
   */
  get windows() {
    return abi.wm.info().windows.filter((w) => w.screen === this.name && windows.has(w.id)).map((w) => windows.get(w.id));
  }
  /**
   * Clears the screen's frame. The windows on the screen are not closed: close each with its
   * `Window.close()`.
   */
  dispose() {
    this.frame = null;
  }
};

// src/theme.ts
var Theme = class _Theme {
  constructor(name) {
    __publicField(this, "name", name);
  }
  _get() {
    return abi.wm.theme.get(this.name);
  }
  /**
   * The theme's colour roles, such as `p` and `bg`.
   */
  get roles() {
    return this._get().roles;
  }
  /**
   * The theme's fonts, by role.
   */
  get fonts() {
    return this._get().fonts;
  }
  /**
   * The theme's named shapes.
   */
  get shapes() {
    return this._get().shapes;
  }
  /**
   * The theme's sound cues, by event.
   */
  get sounds() {
    return this._get().sounds;
  }
  /**
   * The theme's named states, such as `normal` and `red`.
   */
  get states() {
    return this._get().states;
  }
  /** The world's theme state; setting it swaps the palette everywhere at once (red alert). */
  get state() {
    return abi.wm.theme.get().state;
  }
  /**
   * Sets the world's theme state, which swaps the palette everywhere at once.
   *
   * @param s The state name, such as `red`.
   */
  set state(s) {
    flush();
    abi.wm.theme.state(s);
  }
  /** A new theme with parts of this one replaced. */
  extend(over) {
    const name = over.name || this.name + "-" + nextSeq();
    return new _Theme(abi.wm.theme.extend(this.name, name, over));
  }
};
var themes = {
  lcars: new Theme("lcars"),
  plain: new Theme("plain"),
  register(t) {
    return new Theme(abi.wm.theme.register(t));
  }
};

// src/wm.ts
var screens = /* @__PURE__ */ new Map();
var WindowManager = class {
  constructor() {
    __publicField(this, "_handlers", /* @__PURE__ */ new Map());
    __publicField(this, "_subscribed", false);
    __publicField(this, "_console", null);
  }
  /** The game text: always present, never removable. */
  get console() {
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
  get theme() {
    return new Theme(abi.wm.theme.get().current);
  }
  /**
   * Makes a theme current.
   * @param t The theme, or its name.
   */
  setTheme(t) {
    flush();
    abi.wm.theme.set(typeof t === "string" ? t : t.name);
  }
  /** Creates or returns a screen; build runs once, when it is created. */
  screen(name, build) {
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
  show(s, head) {
    flush();
    const name = typeof s === "string" ? s : s.name;
    abi.wm.show(name, head || "");
    for (const sc of screens.values()) if (sc.frame) sc.frame._set("current", name);
  }
  /**
   * The current screen.
   */
  get current() {
    const name = abi.wm.info().current;
    return screens.get(name) || new Screen(name);
  }
  /** Opens a window on the current screen. */
  window(opts, ...children) {
    const w = new Window(opts);
    w.add(...children);
    return w._open();
  }
  /** Finds an element or window of this package by id. */
  find(id) {
    if (id === "console") return this.console;
    return windows.get(id) || registry.get(id);
  }
  /**
   * The display heads, each with its size.
   */
  get heads() {
    return abi.wm.info().heads || [];
  }
  /** WM events (screen, focus, theme, head) and element events that bubbled up. */
  on(ev, fn) {
    this._subscribe();
    let l = this._handlers.get(ev);
    if (!l) {
      l = [];
      this._handlers.set(ev, l);
    }
    l.push(fn);
    return () => {
      const i = l.indexOf(fn);
      if (i >= 0) l.splice(i, 1);
    };
  }
  _subscribe() {
    if (this._subscribed) return;
    this._subscribed = true;
    abi.wm.on((e) => this._wmEvent(e));
  }
  _wmEvent(e) {
    if (e.kind === "window" && e.detail === "close") {
      const w = windows.get(e.window);
      if (w) w._closed();
    }
    this._emit({ type: e.kind, target: null, value: e, head: e.head, stopPropagation() {
    } });
  }
  _emit(e) {
    for (const fn of this._handlers.get(e.type) || []) fn(e);
  }
  /** Runs fn and sends its changes as one batch now (every handler already is one). */
  batch(fn) {
    fn();
    flush();
  }
};
var wm = new WindowManager();
wm._subscribe();
hooks.wm = wm;

// src/containers.ts
function Stack(props = {}, ...c) {
  const { dir, ...rest } = props;
  const s = new Container("stack", "stack", rest);
  s._apply("layout", {});
  s._layout.dir = dir === "row" ? "row" : "col";
  return s.add(...c);
}
function Grid(props = {}, ...c) {
  const { cols, ...rest } = props;
  const g = new Container("grid", "grid", rest);
  const n = typeof cols === "number" ? cols : String(cols || "").trim().split(/\s+/).filter(Boolean).length || 2;
  g._layout.dir = "grid";
  g._layout.cols = n;
  return g.add(...c);
}
function Split(props, a, b) {
  const s = new Container("split", "split", { ...props, dir: props.dir === "column" ? "col" : props.dir || "row" });
  return s.add(a, b);
}
function Tabs(props = {}, ...pages) {
  return new Container("tabs", "tabs", props).add(...pages);
}
function Frame(props = {}, ...c) {
  const f = new Container("frame", "frame", props);
  f.on("select", (e) => {
    if (typeof e.value === "string") wm.show(e.value);
  });
  return f.add(...c);
}

// src/widgets.ts
var ConsoleElement = class extends Element {
  constructor() {
    super(...arguments);
    __publicField(this, "_lines", []);
  }
  /** Appends a line (spans and links are kept by the renderer). */
  append(line) {
    this._lines.push(String(line));
    const max = Number(this._props.max || 1e3);
    if (this._lines.length > max) this._lines = this._lines.slice(-max);
    this._set("lines", [...this._lines]);
    return this;
  }
  /**
   * Removes every line.
   * @returns This console.
   */
  clear() {
    this._lines = [];
    this._set("lines", []);
    return this;
  }
};
function Console(p = {}) {
  return new ConsoleElement("console", "console", p, { scrollback: "max" });
}
function Label(p = {}) {
  return new Element("label", "label", p);
}
function Gauge(p = {}) {
  const { vertical, orientation, label, ...rest } = p;
  if (label !== void 0 && rest.text === void 0) rest.text = label;
  const orient = orientation ?? (vertical ? "vertical" : void 0);
  if (orient !== void 0 && orient !== "horizontal" && orient !== "vertical") {
    throw new CairnError("UNKNOWN_ORIENTATION", `a gauge's orientation is horizontal or vertical: ${String(orient)}`);
  }
  return new Element("gauge", "gauge", { value: 0, ...rest, ...label !== void 0 ? { label } : {}, ...orient !== void 0 ? { orientation: orient } : {} });
}
function Button(p = {}) {
  const { role, ...rest } = p;
  const b = new Element("button", "button", rest);
  if (role) b._apply("style", { ...rest.style || {}, fill: role });
  return b;
}
function Input(p = {}) {
  return new Element("input", "input", p);
}
function rows(items, item) {
  if (!Array.isArray(items)) return items;
  return items.map((it) => typeof item === "function" ? { text: String(item(it)), value: it } : it);
}
function List(p = {}) {
  const { items, item, verbFor, title, ...rest } = p;
  const l = new Element("list", "list", { rows: rows(items || [], item), ...rest }, { items: "rows" });
  if (typeof item === "string") l._apply("columns", [item]);
  if (title) l._apply("label", title);
  if (typeof verbFor === "function") throw new Error("List verbFor is a template like 'look {id}': it runs natively, not as JavaScript");
  if (verbFor) l._setVerb(new Verb(String(verbFor)));
  return l;
}
function Tree(p = {}) {
  const { items, item, ...rest } = p;
  return new Element("tree", "tree", { nodes: rows(items || [], item), ...rest }, { items: "nodes" });
}
function Table(p = {}) {
  const { items, ...rest } = p;
  return new Element("table", "table", { rows: items || [], ...rest }, { items: "rows" });
}
function Map_(p = {}) {
  return new Element("map", "map", p);
}
function Radar(p = {}) {
  return new Element("radar", "radar", p);
}
function Image(p) {
  if (!p || !p.alt) throw new Error("Image needs alt text");
  return new Element("image", "image", p);
}
function Scene(p) {
  return new Element("scene", "scene", { alt: "", ...p });
}
function Editor(p = {}) {
  return new Element("editor", "editor", p, { language: "lang" });
}
function Menubar(menus) {
  return new Element("menubar", "menubar", { menus });
}
function Statusbar(segments) {
  return new Element("statusbar", "statusbar", { segments });
}
function Elbow(p = {}) {
  return new Element("elbow", "elbow", p);
}
function Band(p = {}) {
  return new Element("band", "band", p);
}
accessors(Element, ["text", "value", "max", "items", "fill", "color", "placeholder", "contacts", "lines", "src", "alt"]);
hooks.label = Label;
function Bar(p = {}) {
  return Gauge({ min: 0, max: 100, ...p, orientation: "horizontal" });
}
var ToggleElement = class extends Element {
  /**
   * @param p Props: `text`, `value` (a boolean), `role` and the rest of {@link Button}'s props.
   */
  constructor(p = {}) {
    const { text, value, role, ...rest } = p;
    super("button", "button", { text: text ?? "", toggle: true, state: value ? "down" : "up", ...rest });
    __publicField(this, "_ownChange", false);
    if (role) this._apply("style", { ...rest.style || {}, fill: role });
    this.on("click", (e) => {
      this._ownChange = true;
      try {
        dispatchEvent(this, { type: "change", target: this, value: e.value === "down", stopPropagation() {
        } });
      } finally {
        this._ownChange = false;
      }
    });
  }
  /**
   * Delivers an event to this toggle's listeners. A `change` from the host is stopped here: the toggle
   * emits its own change from its click, so a package hears one change per click.
   * @internal
   */
  _emit(e) {
    if (e.type === "change" && !this._ownChange) {
      e.stopPropagation();
      return;
    }
    super._emit(e);
  }
  /** The toggle's value: true when it is down. Setting it sets the host button's `state`. */
  get value() {
    return this._get("state") === "down";
  }
  /**
   * Sets the toggle's value.
   *
   * @param v True to press it down.
   */
  set value(v) {
    this._set("state", v ? "down" : "up");
  }
  /**
   * Binds the value to data or a computed value. It binds the host button's `state` ("down" for
   * true, "up" for false), through a native expression, so the host evaluates it.
   *
   * @param prop `value`, or any other property as {@link Element.bind} takes it.
   * @param source The data source, or a computed value.
   * @returns This toggle.
   */
  bind(prop, source) {
    if (prop !== "value") return super.bind(prop, source);
    const mapped = source instanceof Computed ? new Computed(`(${source.expr}) ? "down" : "up"`, source.vars) : new Computed('v ? "down" : "up"', { v: source });
    return super.bind("state", mapped);
  }
  /**
   * Removes the binding of `value` (or of another property, as {@link Element.unbind}).
   *
   * @param prop The property name.
   * @returns This toggle.
   */
  unbind(prop) {
    return super.unbind(prop === "value" ? "state" : prop);
  }
};
function Toggle(p = {}) {
  return new ToggleElement(p);
}
function Log(p = {}) {
  const { rows: rows2, ...rest } = p;
  return Console(rows2 !== void 0 && rest.lines === void 0 ? { ...rest, lines: rows2 } : rest);
}
var TextportElement = class extends ConsoleElement {
  /**
   * @param p Props, as {@link Console}. `visible: false` is refused.
   * @throws {CairnError} `TEXTPORT_ALWAYS_VISIBLE` when `visible` is false.
   */
  constructor(p = {}) {
    if (p.visible === false) throw new CairnError("TEXTPORT_ALWAYS_VISIBLE", "a package cannot hide the textport (GMCP+ section 3.2.13)");
    super("console", "console", { id: "textport", ...p }, { scrollback: "max" });
  }
  /** Whether the textport is shown. It is always shown; setting it false throws. */
  get visible() {
    return this._get("visible");
  }
  /**
   * Sets whether the textport is shown. Only true is accepted.
   *
   * @param v Must be true.
   * @throws {CairnError} `TEXTPORT_ALWAYS_VISIBLE` when false.
   */
  set visible(v) {
    if (!v) throw new CairnError("TEXTPORT_ALWAYS_VISIBLE", "a package cannot hide the textport (GMCP+ section 3.2.13)");
    this._set("visible", v);
  }
};
function Textport(p = {}) {
  return new TextportElement(p);
}
var GraphElement = class extends Element {
  /**
   * @param p Props: `value` (a list of samples, a sample, or a bound source), `samples` (the number
   * of samples kept, default 60), `min` and `max`.
   */
  constructor(p = {}) {
    const props = { value: [], samples: Number(p.samples ?? 60) };
    if (p.min !== void 0) props.min = Number(p.min);
    if (p.max !== void 0) props.max = Number(p.max);
    super("graph", "graph", props);
    __publicField(this, "_samples", []);
    __publicField(this, "_max");
    this._max = Number(p.samples ?? 60);
    if (p.value instanceof Computed || typeof p.value === "string") this.bind("value", p.value);
    else if (Array.isArray(p.value)) this.set(p.value);
    else if (p.value !== void 0) this.push(p.value);
  }
  /**
   * Appends a sample and drops the oldest when the graph is full.
   *
   * @param value The sample.
   * @returns This graph.
   */
  push(value) {
    this._samples.push(Number(value));
    if (this._samples.length > this._max) this._samples = this._samples.slice(-this._max);
    this._set("value", [...this._samples]);
    return this;
  }
  /**
   * Replaces the samples.
   *
   * @param samples The samples, oldest first.
   * @returns This graph.
   */
  set(samples) {
    this._samples = samples.map(Number).slice(-this._max);
    this._set("value", [...this._samples]);
    return this;
  }
};
function Graph(p = {}) {
  return new GraphElement(p);
}
var SliderElement = class extends Container {
  /**
   * @param p Props: `value`, `min` (default 0), `max` (default 100), `step` (default 1),
   * `onChange`.
   */
  constructor(p = {}) {
    super("hbox", "row", {});
    __publicField(this, "_value");
    __publicField(this, "_label");
    __publicField(this, "_min");
    __publicField(this, "_max");
    __publicField(this, "_step");
    __publicField(this, "_changes", []);
    this._min = Number(p.min ?? 0);
    this._max = Number(p.max ?? 100);
    this._step = Number(p.step ?? 1);
    this._value = Math.min(this._max, Math.max(this._min, Number(p.value ?? this._min)));
    if (p.onChange) this._changes.push(p.onChange);
    const minus = Button({ text: "\u2212" });
    this._label = Label({ text: String(this._value) });
    const plus = Button({ text: "+" });
    minus.on("click", () => this.set(this._value - this._step));
    plus.on("click", () => this.set(this._value + this._step));
    this.add(minus, this._label, plus);
  }
  /** The current value. */
  get value() {
    return this._value;
  }
  /**
   * Sets the value, clamped to the range, and tells the listeners if it changed.
   *
   * @param v The new value.
   * @returns This slider.
   */
  set(v) {
    const next = Math.min(this._max, Math.max(this._min, Number(v)));
    if (next === this._value) return this;
    this._value = next;
    this._label._set("text", String(next));
    for (const fn of this._changes) fn(next);
    dispatchEvent(this, { type: "change", target: this, value: next, stopPropagation() {
    } });
    return this;
  }
  /**
   * Binds the value. A bound `value` drives the label's text, formatted with the step's decimals
   * (the label is the slider's readout). Setting the value by `set` still updates the label, and
   * the buttons count from the last value set, not the bound one.
   *
   * @param prop `value`, or any other property as {@link Element.bind} takes it.
   * @param source The data source, or a computed value.
   * @returns This slider.
   */
  bind(prop, source) {
    if (prop !== "value") return super.bind(prop, source);
    const dp = Math.min(3, (String(this._step).split(".")[1] || "").length);
    this._label.bind("text", source instanceof Computed ? new Computed(`fmt(${source.expr}, ${dp})`, source.vars) : new Computed(`fmt(v, ${dp})`, { v: source }));
    return this;
  }
  /**
   * Calls `fn` with the new value whenever it changes.
   *
   * @param fn The listener.
   * @returns This slider.
   */
  onChange(fn) {
    this._changes.push(fn);
    return this;
  }
};
function Slider(p = {}) {
  return new SliderElement(p);
}
var JoystickElement = class extends Element {
  /**
   * @param p Props, such as `label`.
   */
  constructor(p = {}) {
    super("label", "label", {});
    __publicField(this, "_x", 0);
    __publicField(this, "_y", 0);
    reportDegraded("widget", "joystick", "unsupported_widget");
    if (p.label) this._set("tip", String(p.label));
    this._draw();
  }
  /** The horizontal reading, from -100 to 100. */
  get x() {
    return this._x;
  }
  /** The vertical reading, from -100 to 100. */
  get y() {
    return this._y;
  }
  /**
   * Sets both readings.
   *
   * @param x The horizontal reading, -100 to 100.
   * @param y The vertical reading, -100 to 100.
   * @returns This joystick.
   */
  set(x, y) {
    this._x = Math.max(-100, Math.min(100, Math.round(x)));
    this._y = Math.max(-100, Math.min(100, Math.round(y)));
    this._draw();
    return this;
  }
  _draw() {
    this._set("text", `X ${String(this._x).padStart(4)}  Y ${String(this._y).padStart(4)}`);
  }
};
function Joystick(p = {}) {
  return new JoystickElement(p);
}
var LightsElement = class extends Element {
  /**
   * @param p Props: `names`, the lights to start with, all off.
   */
  constructor(p = {}) {
    super("label", "label", {});
    __publicField(this, "_lights", /* @__PURE__ */ new Map());
    reportDegraded("widget", "lights", "unsupported_widget");
    for (const n of p.names || []) this._lights.set(n, false);
    this._draw();
  }
  /**
   * Turns a light on or off, adding it if it is new.
   *
   * @param name The light's name.
   * @param on Whether it is on.
   * @returns This panel.
   */
  set(name, on) {
    this._lights.set(name, !!on);
    this._draw();
    return this;
  }
  /**
   * Whether a light is on.
   *
   * @param name The light's name.
   * @returns True if the light is on.
   */
  get(name) {
    return this._lights.get(name) === true;
  }
  _draw() {
    this._set("text", [...this._lights].map(([n, on]) => `${on ? "\u25CF" : "\u25CB"} ${n}`).join("   "));
  }
};
function Lights(p = {}) {
  return new LightsElement(p);
}
function Viewscreen(p = {}) {
  const { contacts, ...rest } = p;
  reportDegraded("widget", "viewscreen", "unsupported_widget");
  return Table({ items: contacts || [], columns: ["id", "name", "bearing", "range"], ...rest });
}

// src/from.ts
var factories = {
  stack: Stack,
  grid: Grid,
  tabs: Tabs,
  frame: Frame,
  console: Console,
  label: Label,
  gauge: Gauge,
  button: Button,
  input: Input,
  list: List,
  tree: Tree,
  table: Table,
  map: Map_,
  radar: Radar,
  image: Image,
  scene: Scene,
  editor: Editor,
  elbow: Elbow,
  band: Band
};
function from(spec) {
  const kids = (spec.children || []).map((c) => from(c));
  if (spec.window) return wm.window(spec.window, ...kids);
  const kind = Object.keys(spec).find((k) => factories[k]);
  if (!kind) throw new Error("wpmu.ui.from: unknown element " + JSON.stringify(Object.keys(spec)));
  const el = factories[kind](spec[kind] || {}, ...kids);
  for (const prop of Object.keys(spec.bind || {})) el.bind(prop, spec.bind[prop]);
  return el;
}

// src/workspace.ts
var Workspace = class {
  constructor(tree) {
    __publicField(this, "tree", tree);
    __publicField(this, "_handlers", /* @__PURE__ */ new Map());
    /**
     * The elements of the workspace's panes.
     */
    __publicField(this, "elements", []);
  }
  /**
   * Subscribes to the workspace's events.
   * @param ev The event name.
   * @param fn The listener.
   * @returns A function that removes the listener.
   */
  on(ev, fn) {
    let l = this._handlers.get(ev);
    if (!l) {
      l = [];
      this._handlers.set(ev, l);
    }
    l.push(fn);
    return () => {
      const i = l.indexOf(fn);
      if (i >= 0) l.splice(i, 1);
    };
  }
  _event(e) {
    const type = e.name.replace(/^workspace\./, "");
    const evt = { type, value: e.value, command: type === "command" ? e.value : void 0 };
    for (const fn of this._handlers.get(type) || []) fn(evt);
  }
  find(id) {
    return registry.get(id);
  }
  /**
   * Sets the status line text for a segment.
   * @param id The segment id.
   * @param text The text.
   */
  status(id, text) {
    abi.workspace.call(this.tree, "status", id, text);
  }
  /**
   * Sets the workspace's title.
   * @param t The title.
   */
  set title(t) {
    abi.workspace.call(this.tree, "title", t);
  }
  /**
   * Enables or disables a menu command.
   * @param command The command.
   * @param on Whether it is enabled.
   */
  enable(command, on) {
    abi.workspace.call(this.tree, "enable", command, on);
  }
  /**
   * Gives a pane the focus.
   * @param pane The pane's id.
   */
  focus(pane) {
    abi.workspace.call(this.tree, "focus", pane);
  }
  /**
   * Closes the workspace.
   */
  close() {
    abi.workspace.call(this.tree, "close");
  }
  /**
   * Asks the player for a line of text.
   * @param label The question.
   * @param def The default answer.
   * @returns The answer, or null if the player cancelled.
   */
  prompt(label, def = "") {
    flush();
    return new Promise((resolve) => {
      const r = abi.workspace.call(this.tree, "prompt", label, def, (v, ok) => resolve(ok ? v : null));
      if (r === void 0 || r === null) resolve(null);
    });
  }
  /**
   * Asks the player to confirm.
   * @param text The question.
   * @returns True if the player confirmed.
   */
  confirm(text) {
    flush();
    return new Promise((resolve) => {
      const r = abi.workspace.call(this.tree, "confirm", text, (ok) => resolve(ok));
      if (r === void 0 || r === null) resolve(false);
    });
  }
};
function paneOf(p, els) {
  if (p.element) {
    els.push(p.element);
    return { id: p.id, node: p.element._node() };
  }
  return {
    id: p.id || "",
    dir: p.dir === "column" ? "col" : p.dir || "row",
    sizes: (p.children || []).map((c) => len(c.size) || "1fr"),
    children: (p.children || []).map((c) => paneOf(c, els))
  };
}
function workspace(spec) {
  flush();
  const els = [];
  const keymap = {};
  const menus = (spec.menus || []).map((m) => ({
    label: m.label,
    items: (m.items || []).map((it) => {
      if (it.key && it.command) keymap[it.key] = it.command;
      return { label: it.label, cmd: it.command || "", key: it.key || "", sep: !!it.sep };
    })
  }));
  let status = [];
  if (spec.status instanceof Element) status = spec.status._props.segments || [];
  else if (Array.isArray(spec.status)) status = spec.status;
  status = status.map((s) => ({ id: s.id || "", text: s.text || "" }));
  let ws = null;
  const tree = abi.workspace.open({ id: spec.id || "", title: spec.title, menus, panes: paneOf(spec.panes, els), status, keymap }, (e) => ws && ws._event(e));
  ws = new Workspace(tree);
  ws.elements.push(...els);
  for (const el of els) el._mount(tree);
  return ws;
}

// src/index.ts
var features = {};
var api = {
  version,
  abi: abiVersion,
  reducedMotion,
  Bar,
  Toggle,
  Log,
  Textport,
  Graph,
  Slider,
  Joystick,
  Lights,
  Viewscreen,
  anim,
  CairnError,
  CairnUnsupported,
  features,
  wm,
  Stack,
  Grid,
  Split,
  Tabs,
  Frame,
  Console,
  Label,
  Gauge,
  Button,
  Input,
  List,
  Tree,
  Table,
  Map: Map_,
  Radar,
  Image,
  Scene,
  Editor,
  Menubar,
  Statusbar,
  Elbow,
  Band,
  computed,
  verb,
  data,
  themes,
  workspace,
  from,
  flush,
  Element,
  Container,
  Window,
  Screen,
  Theme,
  WindowManager
};
abi.install(api);
export {
  AnimHandle,
  Band,
  Bar,
  Button,
  CairnError,
  CairnUnsupported,
  Computed,
  Console,
  ConsoleElement,
  Container,
  EASINGS,
  EFFECTS,
  Editor,
  Elbow,
  Element,
  Frame,
  Gauge,
  Graph,
  Grid,
  Image,
  Input,
  Joystick,
  Label,
  Lights,
  List,
  Log,
  Map_,
  Menubar,
  Radar,
  Scene,
  Screen,
  Slider,
  Split,
  Stack,
  Statusbar,
  Table,
  Tabs,
  Textport,
  Theme,
  Toggle,
  Tree,
  Verb,
  Viewscreen,
  Window,
  WindowManager,
  Workspace,
  abiVersion,
  anim,
  computed,
  data,
  ease,
  effect,
  features,
  flush,
  from,
  parallel,
  reducedMotion,
  requiresEngine,
  sequence,
  themes,
  tween,
  verb,
  version,
  wm,
  workspace
};
