// SPDX-License-Identifier: GPL-3.0-or-later
// ease: the easing vocabulary of GMCP+ section 3.2.17. Every cairn port gives these values.
import { CairnError } from "./errors";

/** An easing curve: maps progress t from 0 to 1 to an eased value. */
export type EaseFn = (t: number) => number;

const C1 = 1.70158;
const C2 = C1 * 1.525;
const C3 = C1 + 1;
const C4 = (2 * Math.PI) / 3;
const C5 = (2 * Math.PI) / 4.5;

const outBounce: EaseFn = (t) => {
  const n = 7.5625;
  const d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};

/** The base curves: the "in" form of each family. */
const IN: Record<string, EaseFn> = {
  Quad: (t) => t * t,
  Cubic: (t) => t * t * t,
  Quart: (t) => t ** 4,
  Quint: (t) => t ** 5,
  Sine: (t) => 1 - Math.cos((t * Math.PI) / 2),
  Expo: (t) => (t === 0 ? 0 : 2 ** (10 * t - 10)),
  Circ: (t) => 1 - Math.sqrt(1 - t * t),
  Back: (t) => C3 * t * t * t - C1 * t * t,
  Elastic: (t) => (t === 0 || t === 1 ? t : -(2 ** (10 * t - 10)) * Math.sin((t * 10 - 10.75) * C4)),
  Bounce: (t) => 1 - outBounce(1 - t),
};

/** The "out" form of a family, the mirror of its "in" curve. */
const OUT: Record<string, EaseFn> = {
  Quad: (t) => 1 - (1 - t) * (1 - t),
  Cubic: (t) => 1 - (1 - t) ** 3,
  Quart: (t) => 1 - (1 - t) ** 4,
  Quint: (t) => 1 - (1 - t) ** 5,
  Sine: (t) => Math.sin((t * Math.PI) / 2),
  Expo: (t) => (t === 1 ? 1 : 1 - 2 ** (-10 * t)),
  Circ: (t) => Math.sqrt(1 - (t - 1) * (t - 1)),
  Back: (t) => 1 + C3 * (t - 1) ** 3 + C1 * (t - 1) * (t - 1),
  Elastic: (t) => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * C4) + 1),
  Bounce: outBounce,
};

/** The "in-out" form of a family. */
const INOUT: Record<string, EaseFn> = {
  Quad: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  Cubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  Quart: (t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2),
  Quint: (t) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2),
  Sine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  Expo: (t) => (t === 0 ? 0 : t === 1 ? 1 : t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2),
  Circ: (t) => (t < 0.5 ? (1 - Math.sqrt(1 - (2 * t) ** 2)) / 2 : (Math.sqrt(1 - (-2 * t + 2) ** 2) + 1) / 2),
  Back: (t) =>
    t < 0.5 ? ((2 * t) ** 2 * ((C2 + 1) * 2 * t - C2)) / 2 : ((2 * t - 2) ** 2 * ((C2 + 1) * (t * 2 - 2) + C2) + 2) / 2,
  Elastic: (t) =>
    t === 0 || t === 1
      ? t
      : t < 0.5
        ? -(2 ** (20 * t - 10) * Math.sin((20 * t - 11.125) * C5)) / 2
        : (2 ** (-20 * t + 10) * Math.sin((20 * t - 11.125) * C5)) / 2 + 1,
  Bounce: (t) => (t < 0.5 ? (1 - outBounce(1 - 2 * t)) / 2 : (1 + outBounce(2 * t - 1)) / 2),
};

/** Every named easing in the version-1 vocabulary, mapped to its curve. */
export const EASINGS: Record<string, EaseFn> = { linear: (t) => t, smooth: (t) => t * t * (3 - 2 * t) };
for (const family of Object.keys(IN)) {
  EASINGS["in" + family] = IN[family];
  EASINGS["out" + family] = OUT[family];
  EASINGS["inOut" + family] = INOUT[family];
}

/** The default easing (section 3.2.17). */
export const DEFAULT_EASE = "outCubic";

/**
 * Returns the curve for a name, or throws. Accepts the names of {@link EASINGS} plus
 * `steps(n)` (n from 1 to 100) and `cubic(x1,y1,x2,y2)`.
 *
 * @param name An easing name.
 * @returns The curve.
 * @throws {CairnError} `UNKNOWN_EASING` for a name outside the vocabulary.
 */
export function easeFn(name: string | undefined): EaseFn {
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

/** A cubic Bézier easing with the given control points. */
function cubicBezier(x1: number, y1: number, x2: number, y2: number): EaseFn {
  const bx = (s: number) => 3 * (1 - s) * (1 - s) * s * x1 + 3 * (1 - s) * s * s * x2 + s * s * s;
  const by = (s: number) => 3 * (1 - s) * (1 - s) * s * y1 + 3 * (1 - s) * s * s * y2 + s * s * s;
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
