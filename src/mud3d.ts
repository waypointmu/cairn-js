// SPDX-License-Identifier: GPL-3.0-or-later
// mud3d: 3D models on screen (experimental: .mud3d and .m3b are not part of any package standard and may change).
//
// A thin binding to WaypointMU's renderer (`abi.mud3d`, docs/mud3d.md "Host ABI"), which is the engine's: cairn-js
// reads no model and draws nothing. It holds each model once, makes a `mud3d` node for each ship, sends only what
// changes, places ships on a stage without drawing them again, and lets go of everything. On an engine without the
// renderer the calls raise `UNSUPPORTED`; what a terminal shows for a ship is the engine's business. The names are
// cairn-lua's, which can also draw by itself for clients that have no renderer.
import { registry } from "./core";
import { Container, Element } from "./element";
import { CairnError, CairnUnsupported } from "./errors";
import { abi } from "./host";

declare function queueMicrotask(fn: () => void): void;

const host = abi as any;

/** What the host says a model holds. */
export interface ModelInfo {
  name: string; title: string; zones: string[]; palettes: string[]; faces: number; vertices: number;
  view: { heading: number; elevation: number };
}

// One for each path or text in use: the host is asked to load it once.
interface Entry { source: string; refs: number; info: (ModelInfo & { id: unknown; hash: string }) | null }

const entries = new Map<string, Entry>();
const mounted = new Set<View>();
const handles = new Set<Model>();

function badModel(why: string): never {
  throw new CairnError("BAD_MODEL", why);
}

function need(name: string): void {
  if (!host.mud3d) throw new CairnUnsupported(name, "mud3d");
}

function resolve(source: unknown): Entry {
  if (source instanceof Model && source._entry) return source._entry;
  if (typeof source !== "string") badModel("a model is a path, a file's text or a mud3d.model");
  return entries.get(source) ?? { source, refs: 0, info: null };
}

function acquire(entry: Entry): Entry {
  let shared = entries.get(entry.source);
  if (!shared) {
    let info: any;
    try {
      info = host.mud3d.load(entry.source);
    } catch (e) {
      badModel(String((e as Error).message ?? e));
    }
    if (!info || info.id === undefined || info.id === null) badModel("the host did not load the model");
    entry.info = info;
    shared = entry;
    entries.set(entry.source, entry);
  }
  shared.refs++;
  return shared;
}

function drop(entry: Entry): void {
  entry.refs--;
  if (entry.refs > 0) return;
  entries.delete(entry.source);
  if (entry.info) {
    try {
      host.mud3d.unload(entry.info.id);
    } catch {
      // the host keeps it
    }
    entry.info = null;
  }
}

/** How a ship looks; `false` puts one back to the host's default. */
export interface Look {
  heading?: number | false; elevation?: number | false; size?: number | false; palette?: string | false;
  damage?: string[] | false; lod?: number | false; step?: number | false;
  /** Pictures all round kept ready: cairn-lua's own renderer only, a host's keeps what it keeps. */
  ring?: boolean;
  /** -1000 to 1000: on a stage a higher ship is painted over a lower one. */
  depth?: number | false;
}

function finite<T>(v: unknown, or: T): number | T {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return n === n && n <= 1e9 && n >= -1e9 ? n : or;
}

const isName = (v: unknown): v is string => typeof v === "string" && v.length <= 64 && /^[A-Za-z0-9_.-]+$/.test(v);

function zones(v: unknown): string[] | undefined {
  const out: string[] = [];
  if (Array.isArray(v)) for (const z of v) if (isName(z) && !out.includes(z) && out.length < 64) out.push(z);
  return out.length ? out.sort() : undefined;
}

const OWN = ["model", "heading", "elevation", "size", "palette", "damage", "lod", "step", "ring", "depth", "x", "y"];
const CHANGES = ["heading", "elevation", "size", "palette", "damage", "lod", "step", "ring", "depth"];
const near = (v: unknown): number => Math.max(-1000, Math.min(1000, finite(v, 0)));

/** What `mud3d.view` and `stage.add` take, besides element props and layout hints. */
export interface ViewSpec extends Omit<Look, "size"> {
  model: string | Model;
  size?: number;
  x?: number;
  y?: number;
  [prop: string]: unknown;
}

/** One ship on screen. Make one with `mud3d.view`, or `stage.add`. */
export class View extends Element {
  /** @internal */ _entry!: Entry;
  /** @internal */ _stage!: Stage | null;
  /** @internal */ _ask!: Record<string, any>;
  /** @internal */ _x!: number;
  /** @internal */ _y!: number;
  /** @internal */ _across!: number;
  /** @internal */ _depth!: number;
  /** @internal */ _held!: boolean;
  /** @internal */ _dead!: boolean;

  constructor(spec: ViewSpec, stage: Stage | null = null) {
    need("mud3d.view");
    const entry = resolve(spec.model);
    const rest: Record<string, any> = {};
    for (const k of Object.keys(spec)) if (!OWN.includes(k)) rest[k] = spec[k];
    rest.alt = rest.alt ?? entry.info?.title ?? "3D model";
    super("mud3d", "mud3d", rest);
    this._entry = entry;
    this._stage = stage;
    this._ask = {};
    for (const k of CHANGES) this._ask[k] = (spec as any)[k];
    this._depth = near(spec.depth);
    this._held = false;
    this._dead = false;
    if (stage) {
      this._x = finite(spec.x, 0);
      this._y = finite(spec.y, 0);
      this._across = Math.max(0, finite(spec.size, stage._box[2] / 8));
      this._set("anchor", this.id);
    }
  }

  // Sends one prop of the node, only when it changes.
  private _put(prop: string, value: any): void {
    const old = this._props[prop];
    if (Array.isArray(value) && Array.isArray(old) && value.join(",") === old.join(",")) return;
    if (old !== value) this._set(prop, value);
  }

  /** @internal The host rounds the view and picks the level of detail; cairn passes on what was asked. */
  _refresh(): void {
    if (!this._held) return;
    const look = this._ask;
    const size = this._stage ? (this._across * this._stage._pixels) / this._stage._box[2] : finite(look.size, 320);
    const lod = finite(look.lod, null);
    const step = finite(look.step, null);
    this._put("model", this._entry.info!.id);
    this._put("heading", finite(look.heading, undefined));
    this._put("elevation", finite(look.elevation, undefined));
    this._put("pixels", size);
    this._put("palette", isName(look.palette) ? look.palette : undefined);
    this._put("damage", zones(look.damage));
    this._put("lod", lod === null ? undefined : Math.max(0, Math.min(3, Math.floor(lod))));
    this._put("step", step === null ? undefined : Math.max(1, Math.min(45, Math.floor(step))));
  }

  /** Changes how the ship looks. On a stage `size` is in the stage's units. */
  update(changes: Look): this {
    for (const k of CHANGES) {
      let v: any = (changes as any)[k];
      if (v === undefined) continue;
      if (v === false) v = undefined;
      if (k === "size" && this._stage) {
        this._across = Math.max(0, finite(v, this._across));
        this._stage._place();
      } else if (k === "depth") {
        const depth = near(v);
        if (depth !== this._depth) {
          this._depth = depth;
          this._stage?._place();
        }
      } else {
        this._ask[k] = v;
      }
    }
    this._refresh();
    return this;
  }

  /** Turns the ship: `heading` 0 is seen from ahead, 90 from starboard; `elevation` 90 from above. */
  turn(heading?: number, elevation?: number): this {
    return this.update({ heading, elevation });
  }

  /** Moves a ship on its stage to (`x`, `y`), its centre. Nothing is drawn again. */
  move(x: number, y: number): this {
    if (!this._stage) throw new CairnError("BAD_ARGUMENT", "only a ship on a stage can be moved");
    this._x = finite(x, this._x);
    this._y = finite(y, this._y);
    this._stage._place();
    return this;
  }

  /** Sets the ship's width: on a stage in its units, else in screen pixels. */
  resize(size: number): this {
    return this.update({ size });
  }

  /** Says how near a ship on a stage is; a higher one is painted over a lower one. Nothing is drawn again. */
  depth(depth: number): this {
    return this.update({ depth });
  }

  /** cairn-lua keeps pictures all round ready for this ship; a host's renderer is not told. */
  ring(on: boolean): this {
    return this.update({ ring: !!on });
  }

  /** Removes the ship and lets go of its model. */
  destroy(): void {
    this._dead = true;
    this.dispose();
  }

  /** @internal */
  _hold(): void {
    if (this._held || this._dead) return;
    try {
      this._entry = acquire(this._entry);
    } catch (e) {
      abi.log("error", "cairn.mud3d: " + String((e as Error).message));
      return;
    }
    this._held = true;
    mounted.add(this);
    this._refresh();
  }

  _mount(tree: string): void {
    super._mount(tree);
    registry.set(this.id, this);
    this._hold();
  }

  _unmount(): void {
    super._unmount();
    registry.delete(this.id);
    if (!this._held) return;
    this._held = false;
    delete this._props.model;
    mounted.delete(this);
    drop(this._entry);
  }
}

/** What `mud3d.stage` takes, besides element props and layout hints. */
export interface StageSpec {
  width?: number;
  height?: number;
  pixels?: number;
  backdrop?: Backdrop;
  [prop: string]: unknown;
}

/** A picture behind a stage's ships: `svg` or `png`, in stage units, or `fixed` to stay still on screen. */
export interface Backdrop {
  svg?: string; png?: string; x?: number; y?: number; w?: number; h?: number; fixed?: boolean;
}

/**
 * A flat space with ships in it. Each ship is a node of its own, so moving one, or panning them all, only places
 * pictures that are already drawn. Make one with `mud3d.stage`.
 */
export class Stage extends Container {
  /** @internal */ _box!: number[];
  /** @internal */ _ratio!: number;
  /** @internal */ _pixels!: number;
  /** @internal */ _placing!: boolean;
  /** @internal */ _size!: number[];
  /** @internal */ _backdrop!: Backdrop | null;

  constructor(spec: StageSpec = {}) {
    const { width: w, height: h, pixels, backdrop, ...rest } = spec;
    const width = Math.max(1, finite(w, 1000));
    const height = Math.max(1, finite(h, 750));
    need("mud3d.stage");
    super("mud3dstage", "canvas", rest);
    this._box = [0, 0, width, height];
    this._ratio = height / width;
    this._pixels = Math.max(1, finite(pixels, width));
    this._placing = false;
    this._set("viewBox", [0, 0, width, height]);
    this._set("boxes", {});
    this._size = [width, height];
    this._backdrop = null;
    if (backdrop) this.backdrop(backdrop);
  }

  private _paintBackdrop(): void {
    const b = this._backdrop;
    if (!b) {
      if (this._props.layers) this._set("layers", []);
      return;
    }
    const r = b.fixed ? this._box : [finite(b.x, 0), finite(b.y, 0), finite(b.w, this._size[0]), finite(b.h, this._size[1])];
    const picture = typeof b.svg === "string" ? { svg: b.svg } : { png: b.png };
    this._set("layers", [{ key: "backdrop", x: r[0], y: r[1], w: r[2], h: r[3], ...picture }]);
  }

  /** A picture behind the ships; nothing removes it. No ship is drawn again. */
  backdrop(spec?: Backdrop | null): this {
    if (spec && typeof spec.svg !== "string" && typeof spec.png !== "string") {
      throw new CairnError("BAD_ARGUMENT", "a backdrop has svg or png");
    }
    this._backdrop = spec ? { ...spec } : null;
    this._paintBackdrop();
    return this;
  }

  /** @internal Sends the ships' places, once for all the changes of a turn. */
  _place(): void {
    if (this._placing) return;
    this._placing = true;
    queueMicrotask(() => {
      this._placing = false;
      const boxes: Record<string, number[]> = {};
      for (const v of this.children) {
        if (v instanceof View && v._stage === this) {
          const w = v._across;
          const h = w * 0.75;
          boxes[v.id] = [v._x - w / 2, v._y - h / 2, w, h];
          // a fifth number is how near it is (canvas contract: higher is painted over lower)
          if (v._depth !== 0) boxes[v.id].push(v._depth);
        }
      }
      this._set("boxes", boxes);
    });
  }

  /** Puts a ship on the stage: `x` and `y` (its centre) and `size` (its width) in the stage's units. */
  add(...what: any[]): any {
    const spec = what[0];
    if (spec instanceof Element || typeof spec === "string") return super.add(...what);
    const view = new View(spec, this);
    super.add(view);
    this._place();
    return view;
  }

  /** Takes a ship off the stage. */
  remove(view: Element): this {
    super.remove(view);
    this._place();
    return this;
  }

  /** Shows another part of the stage. A change of `width` is a zoom, which changes the ships' size on screen. */
  look(x?: number, y?: number, width?: number): this {
    const box = this._box;
    const w = Math.max(1e-3, finite(width, box[2]));
    const zoomed = w !== box[2];
    this._box = [finite(x, box[0]), finite(y, box[1]), w, w * this._ratio];
    this._set("viewBox", [...this._box]);
    if (this._backdrop?.fixed) this._paintBackdrop();
    if (zoomed) for (const v of this.children) if (v instanceof View && v._stage === this) v._refresh();
    return this;
  }

  /** Moves what is shown. No ship is drawn or placed again. */
  pan(dx: number, dy: number): this {
    return this.look(this._box[0] + finite(dx, 0), this._box[1] + finite(dy, 0));
  }

  /** Says how wide the stage now is on screen, in pixels. */
  screen(pixels: number): this {
    this._pixels = Math.max(1, finite(pixels, this._pixels));
    for (const v of this.children) if (v instanceof View && v._stage === this) v._refresh();
    return this;
  }

  /** Removes the stage and every ship on it. */
  destroy(): void {
    for (const v of [...this.children]) if (v instanceof View) v.destroy();
    this.dispose();
  }

  _mount(tree: string): void {
    registry.set(this.id, this);
    super._mount(tree);
  }

  _unmount(): void {
    super._unmount();
    registry.delete(this.id);
  }
}

/** A model a script holds on to, so that it stays loaded while no ship shows it. Make one with `mud3d.model`. */
export class Model {
  /** @internal */ _entry: Entry | null;
  /** The content's hash, as the host gave it. */
  readonly hash: string;

  constructor(entry: Entry) {
    this._entry = entry;
    this.hash = entry.info!.hash;
  }

  /** What the model holds, as the host read it. */
  info(): ModelInfo {
    const i = this._entry?.info;
    if (!i) badModel("the model was released");
    return { name: i.name, title: i.title, zones: [...(i.zones ?? [])], palettes: [...(i.palettes ?? [])],
      faces: i.faces, vertices: i.vertices, view: { ...(i.view ?? { heading: 35, elevation: 28 }) } };
  }

  /** Calls `fn` with `info()`. The host reads models itself, so it is at once. */
  ready(fn: (info: ModelInfo | null, message?: string) => void): this {
    fn(this.info());
    return this;
  }

  /** Lets go. Safe to call twice. */
  release(): void {
    const entry = this._entry;
    if (!entry) return;
    this._entry = null;
    handles.delete(this);
    drop(entry);
  }
}

/** Whether this host has a 3D renderer. */
export function available(): boolean {
  return !!host.mud3d;
}

/** A ship to put in any window or container. */
export function view(spec: ViewSpec): View {
  return new View(spec);
}

/** A stage for many ships. */
export function stage(spec: StageSpec = {}): Stage {
  return new Stage(spec);
}

/** Holds a model, by its path in the package or the file's text. */
export function model(source: string): Model {
  need("mud3d.model");
  const handle = new Model(acquire(resolve(source)));
  handles.add(handle);
  return handle;
}

/** Models loaded ahead and held until `release`. Make one with `mud3d.preload`. */
export class Preload {
  /** The models, in the order asked for; undefined where one was refused. */
  readonly handles: (Model | undefined)[] = [];
  /** Why those were refused. */
  readonly errors: string[] = [];
  /** How many are still to be read: none, as the host loads at once. */
  pending = 0;

  /** Lets go of every model. Safe to call twice. */
  release(): void {
    handles.delete(this as any);
    for (const h of this.handles.splice(0)) h?.release();
  }
}

/** Loads models before they are needed. The host reads them in its own time. */
export function preload(sources: string | string[], opts: { done?: (handles: (Model | undefined)[], errors: string[]) => void } = {}): Preload {
  need("mud3d.preload");
  const group = new Preload();
  for (const source of Array.isArray(sources) ? sources : [sources]) {
    try {
      group.handles.push(model(source));
    } catch (e) {
      group.handles.push(undefined);
      group.errors.push(String((e as Error).message ?? e));
    }
  }
  handles.add(group as any);
  opts.done?.(group.handles, group.errors);
  return group;
}

/** Asks the host to limit its cached drawings to `bytes`; nothing (or 0) is no limit, which is the default. */
export function limit(bytes?: number | null): void {
  host.mud3d?.configure?.({ limit: finite(bytes, 0) });
}

/** Passes drawing settings to the host: `budget` (ms of drawing a tick) and `interval` (ms between ticks). */
export function configure(opts: { budget?: number; interval?: number }): void {
  host.mud3d?.configure?.({ ...opts });
}

/** What this library holds: models loaded and ships on screen. */
export function stats(): { models: number; views: number } {
  return { models: entries.size, views: mounted.size };
}

/** Frees everything: every ship is destroyed and every model let go. */
export function release(): void {
  for (const v of [...mounted]) v.destroy();
  for (const h of [...handles]) h.release();
}

/** The `cairn.mud3d` namespace. */
export const mud3d = { available, view, stage, model, preload, limit, configure, stats, release, View, Stage, Model, Preload };
