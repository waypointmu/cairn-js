// SPDX-License-Identifier: GPL-3.0-or-later
// cairn.wpmu.js: the cairn host ABI for WaypointMU (the WaypointMU Client and wpmu).
//
// This is the only file in cairn that touches the host. The library in src/ calls the object
// `abi` and never the host directly. A port to another host replaces this file, keeps the
// same object shape, and changes the import in src/host.ts. See docs/abi.md for the contract.

const host = globalThis.wpmu;
const raw = host.ui._raw;

// Every entry forwards its arguments unchanged (rest parameters), so the host sees exactly
// the calls the library made before this layer existed.
export const abi = {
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
      set: (...a) => raw.wm.data.set(...a),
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
      state: (...a) => raw.wm.theme.state(...a),
    },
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
    done: (...a) => raw.anim.done(...a),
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
    ...(typeof host.ui.el?.setState === "function" ? { setState: (...a) => host.ui.el.setState(...a) } : {}),
  },
  // art: named groups of an SVG drawing (amendments A4, A5, A7). Optional, like `anim`: available is
  // false when the host has no `ui.art`, and cairn.layout degrades (docs/layout.md, "Host ABI additions").
  art: {
    available: typeof host.ui.art === "object" && host.ui.art !== null,
    // part(name, ref, attrs): set attributes of the group `ref` of the art element `name`.
    part: (...a) => host.ui.art.part(...a),
    // repeat(name, ref, rows): clone the group `ref` once per row and apply each row's attributes.
    repeat: (...a) => host.ui.art.repeat(...a),
    // hit(name, ref, opts, callbackId): make the group `ref` clickable; the host sends a `hit` event.
    hit: (...a) => host.ui.art.hit(...a),
    // effect(name, ref, effect, opts): play a standard effect on a group; returns an id.
    effect: (...a) => host.ui.art.effect(...a),
    // stop(id): stop an effect started with effect.
    stop: (...a) => host.ui.art.stop(...a),
  },
  // strictProps: the engine refuses a whole window for one prop that a widget does not have (cairn-lua's rule:
  // an engine with the canvas query does).
  strictProps: typeof raw.canvas === "function",
  // canvas: whether the client shows a canvas node's layers (pictures at places with click areas); a
  // terminal does not. mudart: the client's compiled-art reader. frame(source, state) takes a .mudart's
  // text or its path in the package and returns {viewBox, layers, hits, boxes, skipped?, fonts?}; info(source)
  // returns {viewBox, ids, tags, states, animations, fonts} (API version 20; a host with it reads compiled art 0.2
  // and runs its animations). Both optional.
  get canvas() { return typeof raw.canvas === "function" && raw.canvas() === true; },
  // cells: a terminal whose engine draws a drawing's character art (a canvas given the frame's `cells`).
  get cells() { return typeof raw.canvas === "function" && raw.canvas() !== true && typeof raw.mudart?.info === "function"; },
  mudart: raw.mudart ? {
    frame: (...a) => raw.mudart.frame(...a),
    ...(typeof raw.mudart.info === "function" ? { info: (...a) => raw.mudart.info(...a) } : {}),
  } : undefined,
  // mud3d: the host's own 3D renderer (docs/mud3d.md, "Host ABI"): load(path or text) gives a handle and what the
  // model holds, unload(handle) lets go; a ship is a `mud3d` node. Optional, and in no WaypointMU release yet.
  mud3d: typeof raw.mud3d?.load === "function" && typeof raw.mud3d?.unload === "function" ? {
    load: (...a) => raw.mud3d.load(...a),
    unload: (...a) => raw.mud3d.unload(...a),
    ...(typeof raw.mud3d.configure === "function" ? { configure: (...a) => raw.mud3d.configure(...a) } : {}),
  } : undefined,
  // read(path): a file of the calling package as text, or null. Optional; used to give compiled art's reader a
  // drawing with effects added to it.
  read: typeof raw.read === "function" ? (...a) => raw.read(...a) : undefined,
  // xml: the host's own XML parser, layer 1 of the layout loader (cairn.xml.parse). Optional: absent when the host
  // has none, and cairn reads XML with its portable scanner. parse(text) returns the neutral DOM
  // {name, attrs, attrOrder, children, text, line, col} (docs/layout.md) or throws an error with line and col.
  xml: typeof host.xml === "object" && host.xml !== null && typeof host.xml.parse === "function"
    ? { parse: (...a) => host.xml.parse(...a) } : undefined,
  // layout: the host's own layout reader. Optional. parse(xml) returns the compiled layout (an object or JSON
  // text) exactly as the layout compiler would; WaypointMU's engine already reads layout XML (wpmu.ui.load).
  // It lives with the other raw primitives (ui._raw), because the library installs its own `layout` on wpmu.ui.
  layout: typeof raw.layout === "object" && raw.layout !== null && typeof raw.layout.parse === "function"
    ? { parse: (...a) => raw.layout.parse(...a) } : undefined,
  // expr: which functions the host's native expression language (computed, "=<expr>") has. Optional: absent
  // means the base set of waypointmu/ui/expr.go (min max round floor ceil abs pct str upper lower len). A host
  // that also has fmt, si, has or coalesce lists them, and cairn.layout then emits them for filters (A11).
  expr: Array.isArray(raw.expr?.functions) ? { functions: [...raw.expr.functions] } : undefined,
  workspace: {
    // open(spec, onEvent): open a workspace; returns its tree id.
    open: (...a) => raw.workspace.open(...a),
    // call(tree, operation, ...args): an operation on an open workspace.
    call: (...a) => raw.workspace.call(...a),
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
    cancel: (...a) => host.timer.cancel(...a),
  },
  // gmcp.supportReport(pkg, items): report what cairn degraded (GMCP+ 3.3.11). pkg "" is the client
  // as a whole. Without a host report, the call does nothing (the degrade keeps the end state). The report
  // is advisory: the engine refuses it without GMCP or the permission, and that must not stop a window.
  gmcp: {
    supportReport: typeof host.gmcp?.supportReport === "function"
      ? (...a) => { try { return host.gmcp.supportReport(...a); } catch { return undefined; } }
      : () => undefined,
  },
  // log(level, text): write to the host's log. level is "error", "warn" or "info".
  log: (level, text) => host.log[level](text),
  // install(api): publish the library's public API on the host global (wpmu.ui).
  install: (api) => Object.assign(host.ui, api),
};
