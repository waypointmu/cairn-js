// SPDX-License-Identifier: GPL-3.0-or-later
// mud3dcamera: the viewscreen's camera and magnification maths for cairn.mud3d (SPEC section 10). The same functions and
// rules as cairn-lua's src/mud3dcamera.lua and the engine's ui/mud3d (camera.go, magnify.go).
//
// One switch. On the WaypointMU host the engine answers (the wpmu.ui._raw.mud3d.* primitives, bound with bind); with
// no host the functions below answer. Angles are degrees, distances metres. A view is { bearing, mark, roll, frame_m, fov_h }.
// Self-contained: no dependencies.

export interface View {
  bearing: number;
  mark: number;
  roll: number;
  frame_m: number;
  fov_h: number;
}

/** The engine's primitives: the same names as the functions here, as the host has them. */
export interface Prims {
  camera_for?: (mode: string, own: unknown, target: unknown) => View | null;
  camera_from_feed?: (bearing: number, mark: number, fov: number) => View;
  mag_fov?: (base: number, mag: number) => number;
  auto_mag?: (size: number, dist: number, frac: number, steps: number[] | null, current: number) => number;
  apparent_px?: (w: number, size: number, dist: number, fov: number) => number | null;
  vertical_fov?: (fov: number, w: number, h: number) => number;
}

// The engine's rule: positive roll is the starboard wing down.
const ROLL_RIGHT = -1.0;
// The engine's magnification steps (1 to 1e8), used when no steps are given.
export const MAG_STEPS = [1, 3, 10, 30, 100, 300, 1e3, 3e3, 1e4, 3e4, 1e5, 3e5, 1e6, 3e6, 1e7, 3e7, 1e8];
const DEFAULT_FOV = 90;
/** A marker is drawn instead of a model under this many pixels. */
export const MARKER_PX = 4;

let source: Prims | (() => Prims | null | undefined) | null = null;

/** Binds the engine's primitives. A function is asked at each call. null unbinds. */
export function bind(prims: Prims | (() => Prims | null | undefined) | null): void {
  source = prims;
}

function host(): Prims | null {
  const h = typeof source === "function" ? source() : source;
  return h && typeof h === "object" ? h : null;
}

/** True when the engine answers the calls. */
export function bound(): boolean {
  return host() !== null;
}

const rad = (d: number): number => (d * Math.PI) / 180;
const deg = (r: number): number => (r * 180) / Math.PI;

function wrap360(d: number): number {
  let r = d % 360;
  if (r < 0) r += 360;
  return r;
}

/** The own ship's nose, starboard and up vectors in the stage frame (bearing 0 is +X, counter-clockwise; mark up). */
function basis(bearing: number, mark: number, roll: number): [number[], number[], number[]] {
  const b = rad(bearing), m = rad(mark), r = rad(roll) * ROLL_RIGHT;
  const sb = Math.sin(b), cb = Math.cos(b), sm = Math.sin(m), cm = Math.cos(m);
  const nose = [cm * cb, cm * sb, sm];
  const s0 = [sb, -cb, 0];
  const u0 = [-sm * cb, -sm * sb, cm];
  const sr = Math.sin(r), cr = Math.cos(r);
  const star: number[] = [], up: number[] = [];
  for (let i = 0; i < 3; i++) {
    star.push(s0[i] * cr + u0[i] * sr);
    up.push(u0[i] * cr - s0[i] * sr);
  }
  return [nose, star, up];
}

function anglesOf(d: number[]): [number, number] {
  const bearing = wrap360(deg(Math.atan2(d[1], d[0])));
  const s = Math.max(-1, Math.min(1, d[2]));
  return [bearing, deg(Math.asin(s))];
}

function frameFor(sizeM: number, follow: boolean): number {
  if (!(sizeM > 0)) return 0;
  return follow ? 0.75 * sizeM : 0.6 * sizeM;
}

function localCameraFor(mode: string, own: { bearing?: number; mark?: number; roll?: number }, target: { bearing?: number; mark?: number; size_m?: number }): View | null {
  const bearing = own.bearing ?? 0, mark = own.mark ?? 0, roll = own.roll ?? 0;
  const [nose, star] = basis(bearing, mark, roll);
  const neg = (d: number[]): number[] => [-d[0], -d[1], -d[2]];
  let dir: number[];
  switch (mode) {
    case "forward": dir = nose; break;
    case "aft": dir = neg(nose); break;
    case "starboard": dir = star; break;
    case "port": dir = neg(star); break;
    case "track":
    case "follow":
      return { bearing: wrap360(target.bearing ?? 0), mark: target.mark ?? 0, roll, frame_m: frameFor(target.size_m ?? 0, mode === "follow"), fov_h: DEFAULT_FOV };
    default:
      return null; // "free", or an unknown mode: the user keeps their own orbit
  }
  const [b, m] = anglesOf(dir);
  return { bearing: b, mark: m, roll, frame_m: 0, fov_h: DEFAULT_FOV };
}

function localMagFov(base: number, mag: number): number {
  if (!(base > 0)) base = DEFAULT_FOV;
  if (!(mag >= 1)) mag = 1;
  return deg(2 * Math.atan(Math.tan(rad(base) / 2) / mag));
}

function localAutoMag(size: number, dist: number, frac: number, steps: number[] | null, current: number): number {
  const list = steps ?? MAG_STEPS;
  if (list.length === 0) return 1;
  if (!(frac > 0)) frac = 0.25;
  if (!(dist > 0) || !(size > 0)) return list[0];
  const want = Math.max(list[0], (2 * dist * frac) / size);
  if (current >= list[0] && Math.abs(Math.log(current / want)) < Math.log(1.25)) return current;
  let best = list[0];
  for (const s of list) {
    if (Math.abs(Math.log(s / want)) < Math.abs(Math.log(best / want))) best = s;
  }
  return best;
}

function localApparentPx(w: number, size: number, dist: number, fov: number): number {
  if (!(dist > 0)) return Infinity;
  if (!(fov > 0)) fov = DEFAULT_FOV;
  return (w * (size / dist)) / (2 * Math.tan(rad(fov) / 2));
}

function localVerticalFov(fov: number, w: number, h: number): number {
  if (!(w > 0) || !(h > 0) || !(fov > 0)) return 0;
  return deg(2 * Math.atan((Math.tan(rad(fov) / 2) * h) / w));
}

// The one switch: each call goes to the engine when bound, else to the local formula.
function pick<A extends unknown[], R>(name: keyof Prims, fallback: (...a: A) => R): (...a: A) => R {
  return (...a: A): R => {
    const h = host();
    const f = h ? (h[name] as unknown as ((...x: unknown[]) => R) | undefined) : undefined;
    if (typeof f === "function") return f.apply(h, a as unknown[]);
    return fallback(...a);
  };
}

/** The view of a mode for an own ship and a target (absolute bearing and mark, size in metres). null for "free". */
export const cameraFor = pick("camera_for", (mode: string, own: any, target: any): View | null => localCameraFor(mode, own ?? {}, target ?? {}));

/** The view the viewscreen feed gives (view_bearing, view_mark and fov, the horizontal field). */
export const cameraFromFeed = pick("camera_from_feed", (bearing: number, mark: number, fov: number): View => ({
  bearing: wrap360(bearing ?? 0), mark: mark ?? 0, roll: 0, frame_m: 0, fov_h: fov ?? 0,
}));

/** The horizontal field at a magnification: 2*atan(tan(base/2)/mag). */
export const magFov = pick("mag_fov", localMagFov);

/** The magnification for a target that fills frac of the width (steps null is the engine's 17). */
export const autoMag = pick("auto_mag", localAutoMag);

/** Width in pixels of an object (diameter, metres) at a distance; Infinity at a distance of 0 or less (the engine's null). */
export function apparentPx(w: number, size: number, dist: number, fov: number): number {
  const h = host();
  if (h && typeof h.apparent_px === "function") {
    const px = h.apparent_px(w, size, dist, fov);
    return px === null || px === undefined ? Infinity : px;
  }
  return localApparentPx(w, size, dist, fov);
}

/** The vertical field for a horizontal one on a w by h picture (the renderer takes the vertical). */
export const verticalFov = pick("vertical_fov", localVerticalFov);
