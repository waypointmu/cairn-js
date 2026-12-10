// SPDX-License-Identifier: GPL-3.0-or-later
// mesh_raster: draws a baked model mesh (the .m3b "mesh" section, level 0) with flat shading, for a script with no
// engine and no WebGL. The same rasteriser as cairn-lua's src/mesh_raster.lua: the flat-min picture of the Go
// depth-buffer renderer (waypointmu ui/mud3d zbuf.go): face normals, no outline, no creases, glows as the Go code draws them.
// Self-contained: no dependencies, no DOM, no typed-array features beyond the basics, so it runs in QuickJS too.
//
// Input (arrays of numbers, colours as [r, g, b] 0..255; all indices 0-based):
//   vertices   x0, y0, z0, x1, ...      model units
//   triangles  a0, b0, c0, ...          vertex indexes
//   normals    nx0, ny0, nz0, ...       one face normal per triangle (flat shading)
//   slots      s0, s1, ...              colour slot per triangle
//   ramps      ramps[slot] = [highlight, mid, shadow, line]
//   glows      [{ at: [x,y,z], r, colour: [r,g,b], dir: [x,y,z] }, ...]   (colour already resolved)
// Options: W, H (pixels), heading, elevation (degrees), radius (default: the largest vertex distance from the origin).
// Output: { w, h, rgba } with rgba a flat array of 4*W*H bytes, top row first, straight alpha.
//
// The camera is the old one (NoFit): the origin in the middle, scale 0.46 * min(W, H*4/3) / radius.

export interface Mesh {
  vertices: number[];
  triangles: number[];
  normals: number[];
  slots: number[];
  ramps: Record<string, number[][]>;
  glows?: { at: number[]; r: number; colour: number[]; dir: number[] }[];
  /** base variant: per triangle, the smooth normal of each of its three corners (9 numbers) */
  cornerNormals?: number[];
  /** base variant: per triangle, the polygon it fans from (triangles of one polygon share it) */
  polygon?: number[];
  /** base variant: per triangle, the group the polygon was made as (smoothing and creases) */
  group?: number[];
  /** base variant: per triangle, the cosine of the crease angle of its part */
  creaseCos?: number[];
}

export interface Options {
  W: number;
  H: number;
  heading: number;
  elevation: number;
  radius?: number;
  /** "flat" (face normals, the flat-min picture) or "smooth" (the corner normals: the base picture) */
  shading?: "flat" | "smooth";
  /** a band of the line colour round each shape that has something behind it (zbuf.go outline) */
  outline?: boolean;
  /** a line where two pieces meet or a surface turns past the crease angle (zbuf.go creases) */
  creases?: boolean;
}

export interface Picture {
  w: number;
  h: number;
  rgba: number[];
}

const PI = 3.141592653589793;

/** The camera for a heading and elevation: right, up, dir (towards the viewer), the light and the scale of a W x H picture. */
export function camera(W: number, H: number, heading: number, elevation: number, radius: number) {
  const a = (heading * PI) / 180, e = (elevation * PI) / 180;
  const ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(e), se = Math.sin(e);
  const right = [sa, -ca, 0];
  const up = [-se * ca, -se * sa, ce];
  const dir = [ce * ca, ce * sa, se];
  let light = [0, 0, 0];
  for (let i = 0; i < 3; i++) light[i] = -0.42 * right[i] + 0.6 * up[i] + 0.68 * dir[i];
  const ll = Math.sqrt(light[0] * light[0] + light[1] * light[1] + light[2] * light[2]);
  light = [light[0] / ll, light[1] / ll, light[2] / ll];
  const s = (0.46 * Math.min(W, (H * 4) / 3)) / radius;
  return { right, up, dir, light, s, cx: W / 2, cy: H / 2 };
}

// The 17 band colours of a slot's ramp: step 0..16, t = clamp(0.5 + (step-8)/16, 0, 1); below t 0.5 the shadow and the
// mid colour, above it the mid and the highlight (zbuf.go buildTables and rampPoint).
function bands(ramp: number[][]): number[][] {
  const out: number[][] = [];
  for (let step = 0; step <= 16; step++) {
    const t = Math.max(0, Math.min(1, 0.5 + (step - 8) / 16));
    let a: number[], b: number[], k: number;
    if (t < 0.5) { a = ramp[2]; b = ramp[1]; k = t * 2; } else { a = ramp[1]; b = ramp[0]; k = (t - 0.5) * 2; }
    out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
  }
  return out;
}

function clamp8(v: number): number {
  return Math.max(0, Math.min(255, Math.floor(v + 0.5)));
}

/** Draws the mesh. Returns the picture. flat-min is the default: face normals, no outline, no creases. */
export function render(mesh: Mesh, opt: Options): Picture {
  const W = opt.W, H = opt.H;
  const V = mesh.vertices, T = mesh.triangles, N = mesh.normals;
  const smooth = opt.shading === "smooth" && !!mesh.cornerNormals;
  let radius = opt.radius ?? 0;
  if (!radius) {
    radius = 1e-3;
    for (let i = 0; i + 2 < V.length; i += 3) {
      const d = Math.sqrt(V[i] * V[i] + V[i + 1] * V[i + 1] + V[i + 2] * V[i + 2]);
      if (d > radius) radius = d;
    }
  }
  const cam = camera(W, H, opt.heading, opt.elevation, radius);
  const { right, up, dir, light, s, cx, cy } = cam;

  // project the vertices: screen x, screen y and depth (bigger is nearer)
  const nv = Math.floor(V.length / 3);
  const sx: number[] = new Array(nv), sy: number[] = new Array(nv), sz: number[] = new Array(nv);
  for (let v = 0; v < nv; v++) {
    const x = V[3 * v], y = V[3 * v + 1], z = V[3 * v + 2];
    sx[v] = cx + s * (right[0] * x + right[1] * y + right[2] * z);
    sy[v] = cy - s * (up[0] * x + up[1] * y + up[2] * z);
    sz[v] = dir[0] * x + dir[1] * y + dir[2] * z;
  }

  const n = W * H;
  const zb: number[] = new Array(n), col: (number[] | null)[] = new Array(n);
  const fidPoly: number[] = new Array(n), fidTri: number[] = new Array(n);
  for (let i = 0; i < n; i++) { zb[i] = -1e30; col[i] = null; fidPoly[i] = -1; fidTri[i] = -1; }
  const bandsOf: Record<string, number[][]> = {};
  const nt = Math.floor(T.length / 3);
  for (let t = 0; t < nt; t++) {
    const nx = N[3 * t], ny = N[3 * t + 1], nz = N[3 * t + 2];
    if (nx * dir[0] + ny * dir[1] + nz * dir[2] <= 0.0005) continue; // front faces only
    const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2];
    const x0 = sx[a], y0 = sy[a], x1 = sx[b], y1 = sy[b], x2 = sx[c], y2 = sy[c];
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(area) < 1e-6) continue;
    const slot = String(mesh.slots[t]);
    let bs = bandsOf[slot];
    if (!bs) { bs = bands(mesh.ramps[slot]); bandsOf[slot] = bs; }
    const poly = mesh.polygon ? mesh.polygon[t] : t;
    // the normal at each corner: the face normal (flat) or the smooth corner normal
    const cn = smooth ? mesh.cornerNormals! : null;
    const flatBand = (ax: number, ay: number, az: number): number => {
      const nl = (ax * light[0] + ay * light[1] + az * light[2]) / Math.sqrt(ax * ax + ay * ay + az * az + 1e-12);
      return Math.max(0, Math.min(16, Math.floor((nl - 0.66) * 12.8 + 0.5) + 8));
    };
    const band0 = flatBand(nx, ny, nz);
    const cc = bs[band0];
    const colour = [clamp8(cc[0]), clamp8(cc[1]), clamp8(cc[2])];

    const z0 = sz[a], z1 = sz[b], z2 = sz[c];
    const minx = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
    const maxx = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)));
    const miny = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
    const maxy = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)));
    const inv = 1 / area;
    // barycentric weights of the pixel centre (px, py): w0, w1 and w2 = 1 - w0 - w1
    for (let y = miny; y <= maxy; y++) {
      const py = y + 0.5;
      const row = y * W;
      for (let x = minx; x <= maxx; x++) {
        const px = x + 0.5;
        const w0 = ((x2 - x1) * (py - y1) - (y2 - y1) * (px - x1)) * inv;
        const w1 = ((x0 - x2) * (py - y2) - (y0 - y2) * (px - x2)) * inv;
        const w2 = 1 - w0 - w1;
        if (w0 >= -1e-4 && w1 >= -1e-4 && w2 >= -1e-4) {
          const z = w0 * z0 + w1 * z1 + w2 * z2;
          const i = row + x;
          if (z > zb[i]) {
            zb[i] = z;
            fidPoly[i] = poly;
            fidTri[i] = t;
            if (cn) {
              const ix = interp(cn, t, w0, w1, w2);
              const band = flatBand(ix[0], ix[1], ix[2]);
              col[i] = [clamp8(bs[band][0]), clamp8(bs[band][1]), clamp8(bs[band][2])];
            } else {
              col[i] = colour;
            }
          }
        }
      }
    }
  }

  if (opt.outline) outlineBand(W, H, zb, fidPoly, fidTri, col, 3.5 / s, mesh);
  if (opt.creases) creaseLines(W, H, zb, fidPoly, fidTri, col, 2.5 / s, mesh, bandsOf);

  // to bytes: covered pixels are opaque
  const rgba: number[] = new Array(4 * n);
  for (let i = 0; i < n; i++) {
    const c = col[i];
    const o = 4 * i;
    if (c) {
      rgba[o] = c[0]; rgba[o + 1] = c[1]; rgba[o + 2] = c[2]; rgba[o + 3] = 255;
    } else {
      rgba[o] = 0; rgba[o + 1] = 0; rgba[o + 2] = 0; rgba[o + 3] = 0;
    }
  }

  // glows: over the picture, unless they face away or lie behind a surface (zbuf.go glows)
  for (const g of mesh.glows ?? []) {
    const gd = g.dir;
    if (gd[0] * dir[0] + gd[1] * dir[1] + gd[2] * dir[2] < -0.3) continue;
    const at = g.at;
    const x = cx + s * (right[0] * at[0] + right[1] * at[1] + right[2] * at[2]);
    const y = cy - s * (up[0] * at[0] + up[1] * at[1] + up[2] * at[2]);
    const z = dir[0] * at[0] + dir[1] * at[1] + dir[2] * at[2];
    const bx = Math.floor(x), by = Math.floor(y);
    if (!(bx >= 0 && by >= 0 && bx < W && by < H)) continue;
    if (zb[by * W + bx] > z + radius * 0.02) continue;
    const rad = Math.max(1.5, g.r * s * 0.9);
    const c = g.colour;
    for (let yy = Math.floor(y - rad); yy <= Math.floor(y + rad); yy++) {
      for (let xx = Math.floor(x - rad); xx <= Math.floor(x + rad); xx++) {
        if (!(xx >= 0 && yy >= 0 && xx < W && yy < H)) continue;
        const dx = xx + 0.5 - x, dy = yy + 0.5 - y;
        const d = Math.sqrt(dx * dx + dy * dy) / rad;
        if (d >= 1) continue;
        let r: number, gg: number, b: number, a: number;
        if (d < 0.28) {
          const k = d / 0.28;
          r = 255 + (c[0] - 255) * k;
          gg = 255 + (c[1] - 255) * k;
          b = 255 + (c[2] - 255) * k;
          a = 1 - 0.05 * k;
        } else {
          r = c[0]; gg = c[1]; b = c[2];
          a = 0.95 * (1 - (d - 0.28) / 0.72);
        }
        if (!(a > 0)) continue;
        a = Math.min(a, 1);
        const o = 4 * (yy * W + xx);
        const under = (rgba[o + 3] / 255) * (1 - a);
        const out = a + under;
        if (out > 0) {
          rgba[o] = clamp8((r * a + rgba[o] * under) / out);
          rgba[o + 1] = clamp8((gg * a + rgba[o + 1] * under) / out);
          rgba[o + 2] = clamp8((b * a + rgba[o + 2] * under) / out);
        }
        rgba[o + 3] = Math.min(255, Math.floor(out * 255 + 0.5));
      }
    }
  }
  return { w: W, h: H, rgba };
}

// the smooth normal at a point of a triangle: the corner normals weighted by the barycentric weights
function interp(cn: number[], t: number, w0: number, w1: number, w2: number): number[] {
  const o = 9 * t;
  return [
    w0 * cn[o] + w1 * cn[o + 3] + w2 * cn[o + 6],
    w0 * cn[o + 1] + w1 * cn[o + 4] + w2 * cn[o + 7],
    w0 * cn[o + 2] + w1 * cn[o + 5] + w2 * cn[o + 8],
  ];
}

// The outline (zbuf.go outline): a band of the slot's line colour round each shape that has something farther behind it,
// judged against the slope of the surface so a smooth shell draws no outline. Band of one pixel, as at 1x.
function outlineBand(W: number, H: number, zb: number[], fidPoly: number[], fidTri: number[], col: (number[] | null)[],
  T: number, mesh: Mesh): void {
  const drawn = (i: number): boolean => fidPoly[i] >= 0;
  const edge: number[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const f = fidPoly[i];
      if (f < 0) continue;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) { edge.push(i); continue; }
      const z = zb[i];
      for (const d of [-1, 1, -W, W]) {
        const q = i + d;
        const fq = fidPoly[q];
        if (fq < 0) { edge.push(i); break; }
        if (fq === f) continue;
        let g = 0;
        const p = i - d;
        if (drawn(p)) {
          g = z - zb[p];
          if (g > 8 * T || g < -8 * T) g = 0;
        }
        const ag = Math.abs(g);
        if (z + g - zb[q] > T + 0.5 * ag) { edge.push(i); break; }
      }
    }
  }
  const stampZ: number[] = new Array(W * H).fill(-1e30);
  const stampC: (number[] | null)[] = new Array(W * H).fill(null);
  const band = 1, rr = band * band + 1;
  for (const i of edge) {
    const y = Math.floor(i / W), x = i % W;
    const z = zb[i];
    const rim = mesh.ramps[String(mesh.slots[fidTri[i]])][3];
    for (let dy = -band; dy <= band; dy++) {
      const py = y + dy;
      if (py < 0 || py >= H) continue;
      for (let dx = -band; dx <= band; dx++) {
        if (dx * dx + dy * dy > rr) continue;
        const px = x + dx;
        if (px < 0 || px >= W) continue;
        const p = py * W + px;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        if (d === 0) continue;
        if (drawn(p) && z - zb[p] <= T * d) continue; // not behind this shape
        if (z > stampZ[p]) { stampZ[p] = z; stampC[p] = rim; }
      }
    }
  }
  for (let i = 0; i < W * H; i++) {
    if (stampC[i]) col[i] = stampC[i];
  }
}

// The creases (zbuf.go creases): a line where two pieces meet, and where a surface turns past the part's crease angle at
// about the same depth. The line is the slot's shadow colour times 0.55.
function creaseLines(W: number, H: number, zb: number[], fidPoly: number[], fidTri: number[], col: (number[] | null)[],
  T: number, mesh: Mesh, bandsOf: Record<string, number[][]>): void {
  const crease = (t: number): number[] => {
    const sh = mesh.ramps[String(mesh.slots[t])][2];
    return [clamp8(sh[0] * 0.55), clamp8(sh[1] * 0.55), clamp8(sh[2] * 0.55)];
  };
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const f = fidPoly[i];
      if (f < 0) continue;
      for (const d of [1, W]) {
        const j = i + d;
        const g = fidPoly[j];
        if (g < 0 || g === f) continue;
        let slope = 0;
        const p = i - d;
        if (fidPoly[p] >= 0) {
          slope = Math.abs(zb[i] - zb[p]);
          if (slope > 8 * T) slope = 0;
        }
        const dz = Math.abs(zb[i] - zb[j]);
        if (dz > T + 1.5 * slope) continue;
        const ta = fidTri[i], tb = fidTri[j];
        const na = [mesh.normals[3 * ta], mesh.normals[3 * ta + 1], mesh.normals[3 * ta + 2]];
        const nb = [mesh.normals[3 * tb], mesh.normals[3 * tb + 1], mesh.normals[3 * tb + 2]];
        const ga = mesh.group ? mesh.group[ta] : 0, gb = mesh.group ? mesh.group[tb] : 0;
        const cosA = mesh.creaseCos ? mesh.creaseCos[ta] : -1;
        if (ga !== gb || na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2] < cosA) {
          col[i] = crease(ta);
          break;
        }
      }
    }
  }
}
