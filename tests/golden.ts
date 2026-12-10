// SPDX-License-Identifier: GPL-3.0-or-later
// The golden flat-min check of src/mesh_raster.ts, shared by tests/mesh_raster.mjs (node) and the QuickJS harness
// (tests/qjs): the same inputs, the same metric, so both runtimes give the same numbers. Reads nothing itself: the
// caller passes the file texts and the reference picture's bytes.
import { inflate } from "../src/m3b.ts";
import { render } from "../src/mesh_raster.ts";
import type { Mesh, Picture } from "../src/mesh_raster.ts";

/** A PNG, 8-bit RGBA, not interlaced: { w, h, rgba } (flat bytes, top row first). */
export function decodePNG(s: Uint8Array): Picture {
  const be32 = (i: number): number => ((s[i] * 256 + s[i + 1]) * 256 + s[i + 2]) * 256 + s[i + 3];
  for (let i = 0; i < 8; i++) if (s[i] !== [137, 80, 78, 71, 13, 10, 26, 10][i]) throw new Error("not a PNG");
  let pos = 8, w = 0, h = 0;
  const parts: Uint8Array[] = [];
  let total = 0;
  while (pos < s.length) {
    const len = be32(pos);
    const typ = String.fromCharCode(s[pos + 4], s[pos + 5], s[pos + 6], s[pos + 7]);
    const data = s.subarray(pos + 8, pos + 8 + len);
    if (typ === "IHDR") {
      w = be32(pos + 8);
      h = be32(pos + 12);
      if (data[8] !== 8 || data[9] !== 6) throw new Error("need 8-bit RGBA");
    } else if (typ === "IDAT") {
      parts.push(data);
      total += data.length;
    }
    pos += 12 + len;
  }
  const joined = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { joined.set(p, at); at += p.length; }
  const raw = inflate(joined, 16777216);
  const stride = w * 4;
  const out: number[] = new Array(w * h * 4);
  let prev: number[] = new Array(stride).fill(0);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const base = y * (stride + 1) + 1;
    const cur: number[] = new Array(stride);
    for (let x = 0; x < stride; x++) {
      let v = raw[base + x];
      const a = x >= 4 ? cur[x - 4] : 0;
      const b = prev[x];
      const c = x >= 4 ? prev[x - 4] : 0;
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += Math.floor((a + b) / 2);
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      v &= 255;
      cur[x] = v;
      out[y * stride + x] = v;
    }
    prev = cur;
  }
  return { w, h, rgba: out };
}

const hexRGB = (c: string): number[] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

/** The golden triangles of a ship at level 0 in the form the rasteriser takes. */
export function goldenMesh(lod: any, expected: any, palettes: any, ship: string): Mesh {
  const mesh: Mesh = { vertices: [], triangles: [], normals: [], slots: [], ramps: {}, glows: [] };
  for (const v of lod.vertices) mesh.vertices.push(v[0], v[1], v[2]);
  lod.triangles.forEach((tri: number[], t: number) => {
    for (let k = 0; k < 3; k++) mesh.triangles.push(tri[k]);
    const poly = lod.polygons[lod.triangle_polygon[t]];
    for (let k = 0; k < 3; k++) mesh.normals.push(poly.n[k]);
    mesh.slots.push(poly.slot);
  });
  for (const sl of lod.slots) mesh.ramps[String(sl.index)] = [0, 1, 2, 3].map((k) => hexRGB(sl.ramp[k]));
  const vael = palettes.vael;
  const levels = expected.ships[ship].levels;
  const glows: any[] = (levels[0] && levels[0].glows) || [];
  for (const g of glows) {
    let col: string = g.colour;
    if (col.charAt(0) === "@") col = vael[col.slice(1)];
    mesh.glows!.push({ at: g.at, r: g.radius, dir: g.dir, colour: hexRGB(col) });
  }
  return mesh;
}

/** Silhouette IoU and mean colour difference over covered pixels. */
export function score(ours: Picture, ref: Picture): { iou: number; diff: number; covered: number } {
  let both = 0, either = 0, diff = 0, n = 0;
  for (let i = 0; i < ours.w * ours.h; i++) {
    const a = ours.rgba[4 * i + 3] > 0, b = ref.rgba[4 * i + 3] > 0;
    if (a && b) {
      both++;
      for (let k = 0; k < 3; k++) diff += Math.abs(ours.rgba[4 * i + k] - ref.rgba[4 * i + k]);
      n += 3;
    }
    if (a || b) either++;
  }
  return { iou: both / Math.max(1, either), diff: n > 0 ? diff / n : 0, covered: either };
}

/** The main case (romulan-scout, level 0, three-quarter 38,22, 96x72, flat-min) and three nearby poses as controls. */
export function runGolden(latText: string, expText: string, palText: string, refBytes: Uint8Array): string {
  const lod = JSON.parse(latText), exp = JSON.parse(expText), pal = JSON.parse(palText);
  const mesh = goldenMesh(lod, exp, pal, "romulan-scout");
  const ref = decodePNG(refBytes);
  const t0 = Date.now();
  const ours = render(mesh, { W: 96, H: 72, heading: 38, elevation: 22 });
  const ms = Date.now() - t0;
  const r = score(ours, ref);
  const controls = [36, 40, 45].map((h) => {
    const s = score(render(mesh, { W: 96, H: 72, heading: h, elevation: 22 }), ref);
    return { heading: h, iou: s.iou, diff: s.diff };
  });
  return JSON.stringify({ size: [ref.w, ref.h], iou: r.iou, diff: r.diff, covered: r.covered, ms, controls });
}
