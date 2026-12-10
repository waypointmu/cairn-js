// SPDX-License-Identifier: GPL-3.0-or-later
// The camera and magnification functions (src/mud3dcamera.ts) against the engine's vectors, shared by tests/camera.mjs
// (node) and the QuickJS harness. Tolerance 1e-9 relative (absolute 1e-9 near zero); AutoMag steps compared exactly.
import * as cam from "../src/mud3dcamera.ts";

const TOL = 1e-9;
const near = (a: number | undefined, b: number): boolean => {
  if (a === undefined || !Number.isFinite(a)) return false;
  return Math.abs(a - b) <= TOL * Math.max(1, Math.abs(b));
};

/** Runs every check; returns JSON { checks, failures: [..] }. */
export function runCamera(camText: string, magText: string): string {
  const failures: string[] = [];
  let checks = 0;
  const check = (ok: boolean, what: string): void => {
    checks++;
    if (!ok) failures.push(what);
  };
  const rows = JSON.parse(camText) as { mode: string; own: number[]; target: number[]; ok: boolean; view: number[] }[];
  check(rows.length === 28, "28 camera rows (" + rows.length + ")");
  rows.forEach((r, i) => {
    const label = "camera_for " + (i + 1) + " " + r.mode;
    const v = cam.cameraFor(r.mode, { bearing: r.own[0], mark: r.own[1], roll: r.own[2] }, { bearing: r.target[0], mark: r.target[1], size_m: r.target[2] });
    if (!r.ok) {
      check(v === null, label + ": free keeps the orbit");
      return;
    }
    check(v !== null, label + ": a view");
    if (v) {
      check(near(v.bearing, r.view[0]), label + " bearing");
      check(near(v.mark, r.view[1]), label + " mark");
      check(near(v.roll, r.view[2]), label + " roll");
      check(near(v.frame_m, r.view[3]), label + " frame_m");
      check(near(v.fov_h, r.view[4]), label + " fov_h");
    }
  });
  const mag = JSON.parse(magText) as {
    mag_fov: { base: number; mag: number; fov: number }[];
    auto_mag: { size: number; distance: number; current: number; mag: number }[];
    apparent_px: { w: number; size: number; distance: number; fov: number; px: number | null }[];
  };
  for (const c of mag.mag_fov) check(near(cam.magFov(c.base, c.mag), c.fov), "mag_fov " + c.base + " " + c.mag);
  mag.auto_mag.forEach((c, i) => {
    check(cam.autoMag(c.size, c.distance, 0.25, null, c.current) === c.mag, "auto_mag " + (i + 1));
  });
  mag.apparent_px.forEach((c, i) => {
    const got = cam.apparentPx(c.w, c.size, c.distance, c.fov);
    if (c.px === null) check(got === Infinity, "apparent_px " + (i + 1) + " is Infinity where the file has null");
    else check(near(got, c.px), "apparent_px " + (i + 1));
  });
  // the switch: the engine's answer is used when bound, and the local one when not
  let asked = 0;
  cam.bind({ mag_fov: () => { asked++; return 42; } });
  check(cam.bound() && cam.magFov(90, 2) === 42 && asked === 1, "bound: the engine answers");
  cam.bind(null);
  check(!cam.bound() && near(cam.magFov(90, 2), 53.13010235415598), "unbound: the local formula answers");
  let current: cam.Prims | null = null;
  cam.bind(() => current);
  check(!cam.bound(), "a function source with nothing yet is unbound");
  current = { mag_fov: () => 7 };
  check(cam.bound() && cam.magFov(90, 2) === 7, "a function source answers once it has a table");
  cam.bind(null);
  return JSON.stringify({ checks, failures });
}
