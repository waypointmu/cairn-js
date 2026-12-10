// SPDX-License-Identifier: GPL-3.0-or-later
// m3b: reads the 3D model container (<name>.m3b, gmcpkg mud3de/M3B.md): the recipe, baked views, a mesh, a thumbnail,
// maps and the manifest. The same reader as cairn-lua's src/m3b.lua, held to the same vectors (tests/m3b.mjs).
//
// Self-contained: no dependencies. It has its own CRC-32, SHA-256 and inflate (RFC 1950/1951), because the engine's JS
// runtime and a browser may lack them. It draws nothing. Every refusal throws an Error whose message starts "m3b: ".
// Unknown manifest fields and unknown optional sections are passed over; the SHA-256 of the file and of each section is
// checked only with { verify: true } (it costs time; a host that installed the file from a signed package has checked it).

export const VERSION = 1;
export const RENDER_API = 1;
export const MAX_BYTES = 16 * 1048576;
export const MAX_MANIFEST = 256 * 1024;
export const MAX_SECTIONS = 256;
export const MAX_SECTION = 8 * 1048576;
export const MAX_VIEWS = 64;
export const MAX_MAPS = 64;

const HEADER = 20; // magic 8, version 2, flags 2, manifest length 4, manifest CRC-32 4
const MAGIC = [0x89, 0x4d, 0x33, 0x45, 0x0d, 0x0a, 0x1a, 0x0a];
const MAX_NAMES = 64, MAX_NAME = 80, MAX_RENDER = 16, MAX_MESHES = 4, MAX_GLOWS = 256;
const MESH_ENCODING = "quant16-v1";
const KINDS: Record<string, boolean> = { recipe: true, view: true, thumbnail: true, map: true, mesh: true };

/** The features this reader knows: "1.0" for implemented, "planned" for reserved names. */
export const FEATURES: Record<string, string> = {
  "recipe.mud3de.v1": "1.0", "views.mudart.v1": "1.0", "section.thumbnail": "1.0", "maps.webp": "1.0",
  "planet.recipe": "1.0", "star.recipe": "1.0", "bake.shades": "1.0", "mesh.baked": "1.0",
  "sdf": "planned", "lod-streaming": "planned", "compressed.zstd": "planned",
};

function fail(why: string): never {
  throw new Error("m3b: " + why);
}

function q(v: unknown): string {
  return JSON.stringify(v === undefined ? null : v);
}

/** True when the bytes start as a .m3b does. */
export function isContainer(b: Uint8Array): boolean {
  if (b.length < 8) return false;
  for (let i = 0; i < 8; i++) if (b[i] !== MAGIC[i]) return false;
  return true;
}

export function understands(name: string): boolean {
  const since = FEATURES[name];
  return since !== undefined && since !== "planned";
}

function u16(b: Uint8Array, i: number): number {
  return b[i] | (b[i + 1] << 8);
}

function u32(b: Uint8Array, i: number): number {
  return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)) + b[i + 3] * 0x1000000;
}

// ---- CRC-32 (IEEE) ----------------------------------------------------------------------------------------------
let crcTable: Uint32Array | null = null;

export function crc32(b: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[i] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < b.length; i++) crc = crcTable[(crc ^ b[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// ---- SHA-256 ----------------------------------------------------------------------------------------------------
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** The SHA-256 of bytes, as 64 lower-case hex digits. */
export function sha256(b: Uint8Array): string {
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const bitLen = b.length * 8;
  const padLen = ((b.length + 9 + 63) >> 6) << 6;
  const m = new Uint8Array(padLen);
  m.set(b);
  m[b.length] = 0x80;
  const hi = Math.floor(bitLen / 0x100000000), lo = bitLen >>> 0;
  m[padLen - 8] = hi >>> 24; m[padLen - 7] = (hi >>> 16) & 0xff; m[padLen - 6] = (hi >>> 8) & 0xff; m[padLen - 5] = hi & 0xff;
  m[padLen - 4] = lo >>> 24; m[padLen - 3] = (lo >>> 16) & 0xff; m[padLen - 2] = (lo >>> 8) & 0xff; m[padLen - 1] = lo & 0xff;
  const w = new Uint32Array(64);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) {
      const p = off + 4 * i;
      w[i] = ((m[p] << 24) | (m[p + 1] << 16) | (m[p + 2] << 8) | m[p + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15], y = w[i - 2];
      const s0 = (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) >>> 0;
      const s1 = (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10)) >>> 0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h[0], bb = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
    for (let i = 0; i < 64; i++) {
      const S1 = (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = (((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) >>> 0;
      const maj = ((a & bb) ^ (a & c) ^ (bb & c)) >>> 0;
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = bb; bb = a; a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + bb) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
  }
  let out = "";
  for (let i = 0; i < 8; i++) out += h[i].toString(16).padStart(8, "0");
  return out;
}

function hexOf(b: Uint8Array): string {
  let out = "";
  for (let i = 0; i < b.length; i++) out += b[i].toString(16).padStart(2, "0");
  return out;
}

// ---- inflate (RFC 1950 zlib, RFC 1951 deflate) ------------------------------------------------------------------
const LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

interface Huff { count: number[]; symbol: number[] }
interface BitState { s: Uint8Array; pos: number; buf: number; cnt: number }

function bits(st: BitState, n: number): number {
  while (st.cnt < n) {
    if (st.pos >= st.s.length) fail("a compressed section ends too soon");
    st.buf |= st.s[st.pos++] << st.cnt;
    st.cnt += 8;
  }
  const v = st.buf & ((1 << n) - 1);
  st.buf >>>= n;
  st.cnt -= n;
  return v;
}

function huffman(lengths: number[]): Huff {
  const count: number[] = new Array(16).fill(0);
  for (const l of lengths) count[l]++;
  let left = 1;
  for (let l = 1; l < 16; l++) {
    left = left * 2 - count[l];
    if (left < 0) fail("a compressed section has a bad code");
  }
  const offs: number[] = new Array(16).fill(0);
  for (let l = 1; l < 15; l++) offs[l + 1] = offs[l] + count[l];
  const symbol: number[] = [];
  for (let i = 0; i < lengths.length; i++) {
    const l = lengths[i];
    if (l !== 0) symbol[offs[l]++] = i;
  }
  return { count, symbol };
}

function decodeSym(st: BitState, h: Huff): number {
  let code = 0, first = 0, index = 0;
  for (let l = 1; l < 16; l++) {
    code |= bits(st, 1);
    const count = h.count[l];
    if (code - count < first) return h.symbol[index + (code - first)];
    index += count;
    first = (first + count) << 1;
    code <<= 1;
  }
  fail("a compressed section has a bad code");
}

let fixedTables: [Huff, Huff] | null = null;
function fixed(): [Huff, Huff] {
  if (!fixedTables) {
    const l: number[] = [];
    for (let i = 0; i < 144; i++) l.push(8);
    for (let i = 144; i < 256; i++) l.push(9);
    for (let i = 256; i < 280; i++) l.push(7);
    for (let i = 280; i < 288; i++) l.push(8);
    fixedTables = [huffman(l), huffman(new Array(30).fill(5))];
  }
  return fixedTables;
}

/** Inflates zlib data. `max` is the most bytes it may produce. Throws "m3b: ..." for bad data. */
export function inflate(s: Uint8Array, max: number = MAX_SECTION): Uint8Array {
  if (s.length < 2 || (s[0] & 0x0f) !== 8 || ((s[0] << 8) | s[1]) % 31 !== 0 || (s[1] & 0x20) !== 0) {
    fail("a compressed section is not zlib data");
  }
  const st: BitState = { s, pos: 2, buf: 0, cnt: 0 };
  let n = 0;
  // a growable output, bounded by max: the reference decoder's limit is what matters
  let sink = new Uint8Array(Math.min(max, 65536));
  const emit = (v: number): void => {
    if (n >= max) fail("a compressed section is longer than it says");
    if (n >= sink.length) {
      const g = new Uint8Array(Math.min(max, sink.length * 2));
      g.set(sink);
      sink = g;
    }
    sink[n++] = v;
  };
  const codes = (lc: Huff, dc: Huff): void => {
    for (;;) {
      const sym = decodeSym(st, lc);
      if (sym < 256) {
        emit(sym);
      } else if (sym === 256) {
        return;
      } else {
        const si = sym - 257;
        if (si > 28) fail("a compressed section has a bad length");
        const len = LBASE[si] + bits(st, LEXT[si]);
        const ds = decodeSym(st, dc);
        if (ds > 29) fail("a compressed section has a bad distance");
        const dist = DBASE[ds] + bits(st, DEXT[ds]);
        if (dist > n) fail("a compressed section reaches back too far");
        if (n + len > max) fail("a compressed section is longer than it says");
        for (let i = 0; i < len; i++) emit(sink[n - dist]);
      }
    }
  };
  let last = 0;
  do {
    last = bits(st, 1);
    const kind = bits(st, 2);
    if (kind === 0) {
      st.buf = 0;
      st.cnt = 0;
      const p = st.pos;
      if (p + 4 > s.length) fail("a compressed section ends too soon");
      const len = s[p] | (s[p + 1] << 8);
      const nlen = s[p + 2] | (s[p + 3] << 8);
      if (len !== (~nlen & 0xffff)) fail("a compressed section has a bad stored block");
      st.pos = p + 4;
      if (st.pos + len > s.length) fail("a compressed section ends too soon");
      if (n + len > max) fail("a compressed section is longer than it says");
      for (let i = 0; i < len; i++) emit(s[st.pos + i]);
      st.pos += len;
    } else if (kind === 1) {
      const [lc, dc] = fixed();
      codes(lc, dc);
    } else if (kind === 2) {
      const nlen = bits(st, 5) + 257, ndist = bits(st, 5) + 1, ncode = bits(st, 4) + 4;
      if (nlen > 286 || ndist > 30) fail("a compressed section has a bad table");
      const lengths: number[] = new Array(19).fill(0);
      for (let i = 0; i < ncode; i++) lengths[ORDER[i]] = bits(st, 3);
      const lencode = huffman(lengths);
      const all: number[] = [];
      while (all.length < nlen + ndist) {
        const sym = decodeSym(st, lencode);
        if (sym < 16) {
          all.push(sym);
        } else {
          let len = 0, rep = 0;
          if (sym === 16) {
            if (all.length === 0) fail("a compressed section has a bad table");
            len = all[all.length - 1];
            rep = 3 + bits(st, 2);
          } else if (sym === 17) {
            rep = 3 + bits(st, 3);
          } else {
            rep = 11 + bits(st, 7);
          }
          if (all.length + rep > nlen + ndist) fail("a compressed section has a bad table");
          for (let i = 0; i < rep; i++) all.push(len);
        }
      }
      if (all[256] === 0) fail("a compressed section has a bad table");
      codes(huffman(all.slice(0, nlen)), huffman(all.slice(nlen)));
    } else {
      fail("a compressed section has a bad block");
    }
  } while (last !== 1);
  return sink.slice(0, n);
}

// ---- the container ----------------------------------------------------------------------------------------------
export interface Section {
  kind: string;
  name?: string;
  version?: number;
  optional?: boolean;
  codec?: string;
  offset: number;
  length: number;
  raw?: number;
  sha256?: string;
  heading?: number;
  elevation?: number;
  palette?: string;
  width?: number;
  height?: number;
  locked?: boolean;
  type?: string;
  mesh?: MeshInfo;
  [key: string]: unknown;
}

export interface MeshInfo {
  encoding: string;
  recipe_sha256?: string;
  tessellator?: string;
  level?: number;
  vertices: number;
  triangles: number;
  index_bits: number;
  normals?: boolean;
  crease_deg?: number;
  glows?: number;
  bounds: number[];
}

export interface Manifest {
  format: string;
  version: number;
  minor?: number;
  requires?: string[];
  optional?: string[];
  render?: Record<string, { api?: number }>;
  styles?: Record<string, unknown>;
  name?: string;
  title?: string;
  alt?: string;
  kind?: string;
  size_m?: number;
  view?: number[];
  zones?: string[];
  palettes?: string[];
  slots?: string[];
  sections: Section[];
  [key: string]: unknown;
}

export interface View {
  name: string;
  heading: number;
  elevation: number;
  palette: string;
  width?: number;
  height?: number;
  locked: boolean;
  index: number;
}

export interface MeshData {
  info: MeshInfo;
  vertices: number;
  triangles: number;
  positions: number[];
  normals: number[] | null;
  slot: number[];
  zone: number[];
  indices: number[];
  ramps: unknown;
  colours: unknown;
  glows: unknown[];
}

export interface OpenOptions {
  /** Check the SHA-256 of the file now and of each section when opened (slow). */
  verify?: boolean;
  /** Function(name) for the features the reader knows; the library's own by default. */
  understands?: (name: string) => boolean;
}

function splitFeature(e: string): [string, string] {
  const at = e.indexOf("@");
  return at < 0 ? [e, ""] : [e.slice(0, at), e.slice(at + 1)];
}

function checkFeatures(man: Manifest, know: (name: string) => boolean): void {
  for (const kind of ["requires", "optional"] as const) {
    const list = man[kind];
    if (list !== undefined && !Array.isArray(list)) fail(kind + " is not a list");
    const items = list ?? [];
    if (items.length > MAX_NAMES) fail(items.length + " names in " + kind + "; the limit is " + MAX_NAMES);
    for (const e of items) {
      if (typeof e !== "string" || e === "" || e.length > MAX_NAME) fail("a feature in " + kind + " is " + q(e));
    }
  }
  for (const e of man.requires ?? []) {
    const [name, since] = splitFeature(e);
    if (!know(name)) {
      const reg = FEATURES[name];
      if (reg === "planned") fail("needs feature " + q(name) + " (reserved for a later version of the format; no reader has it yet)");
      if (reg) fail("needs feature " + q(name) + " (added in m3b " + reg + ")");
      if (since !== "") fail("needs feature " + q(name) + " (added in m3b " + since + ")");
      fail("needs feature " + q(name) + " (from a newer version of the format)");
    }
  }
  const render = man.render ?? {};
  const keys = Object.keys(render);
  for (const k of keys) {
    const h = render[k];
    if (k === "" || k.length > MAX_NAME || typeof h !== "object" || h === null || typeof h.api !== "number" || h.api < 0) {
      fail("the render hint " + q(k) + " is not right");
    }
  }
  if (keys.length > MAX_RENDER) fail(keys.length + " techniques in render; the limit is " + MAX_RENDER);
}

/** UTF-8 bytes to a string; throws on a malformed sequence (no TextDecoder: the engine's QuickJS may lack it). */
function utf8(b: Uint8Array): string {
  let out = "";
  for (let i = 0; i < b.length;) {
    const c = b[i];
    let cp: number, n: number;
    if (c < 0x80) { cp = c; n = 1; }
    else if (c >= 0xc2 && c < 0xe0) { cp = c & 0x1f; n = 2; }
    else if (c >= 0xe0 && c < 0xf0) { cp = c & 0x0f; n = 3; }
    else if (c >= 0xf0 && c < 0xf5) { cp = c & 0x07; n = 4; }
    else throw new Error("bad utf-8");
    if (i + n > b.length) throw new Error("bad utf-8");
    for (let k = 1; k < n; k++) {
      if ((b[i + k] & 0xc0) !== 0x80) throw new Error("bad utf-8");
      cp = (cp << 6) | (b[i + k] & 0x3f);
    }
    out += String.fromCodePoint(cp);
    i += n;
  }
  return out;
}

function parseJSON(bytes: Uint8Array, what: string): unknown {
  try {
    return JSON.parse(utf8(bytes));
  } catch {
    fail(what + " is not JSON");
  }
}

function header(b: Uint8Array, whole: boolean): number {
  if (b.length < HEADER || !isContainer(b)) fail("not a .m3b file");
  const version = u16(b, 8), flags = u16(b, 10);
  if (version !== VERSION) {
    fail("container version " + version + "; this reader knows version " + VERSION +
      " (a different major version changes the layout: use a reader written for it)");
  }
  const need = flags & 0xff; // the low byte is required; the high byte is advisory and ignored
  if (need !== 0) fail("needs header flag 0x" + need.toString(16).padStart(4, "0") + " (not defined)");
  const mlen = u32(b, 12);
  if (mlen <= 0 || mlen > MAX_MANIFEST || (whole && HEADER + mlen + 32 > b.length)) fail("the manifest is " + mlen + " bytes");
  if (HEADER + mlen > b.length) fail("the file ends inside the manifest");
  return mlen;
}

function manifestOf(b: Uint8Array, mlen: number): Manifest {
  const mb = b.subarray(HEADER, HEADER + mlen);
  if (u32(b, 16) !== crc32(mb)) fail("the manifest is damaged");
  const man = parseJSON(mb, "the manifest") as Manifest;
  if (typeof man !== "object" || man === null) fail("the manifest is not JSON");
  if (man.format !== "m3b" || man.version !== VERSION) fail("the manifest says " + q(man.format) + " version " + String(man.version));
  return man;
}

/** A read container: its manifest, and its sections opened one at a time. */
export class File {
  readonly manifest: Manifest;
  readonly size: number;
  readonly flags: number;
  readonly verify: boolean;
  readonly skipped: Record<number, string>;
  private readonly data: Uint8Array;

  constructor(manifest: Manifest, size: number, flags: number, verify: boolean, skipped: Record<number, string>, data: Uint8Array) {
    this.manifest = manifest;
    this.size = size;
    this.flags = flags;
    this.verify = verify;
    this.skipped = skipped;
    this.data = data;
  }

  /** The sections this reader passed over (1-based section number to the reason). */
  skippedSections(): Record<number, string> {
    return { ...this.skipped };
  }

  private find(kind: string, name?: string): number {
    const list = this.manifest.sections;
    for (let i = 0; i < list.length; i++) {
      const sec = list[i];
      if (!this.skipped[i + 1] && sec.kind === kind && (name === undefined || name === "" || sec.name === name)) return i + 1;
    }
    return 0;
  }

  /** Opens section i (counted from 1): its bytes, decompressed and, with verify, checked. */
  open(i: number): Uint8Array {
    const sec = this.manifest.sections[i - 1];
    if (!sec) fail("no section " + i);
    if (this.skipped[i]) fail("section " + (i - 1) + " is not understood by this reader (" + this.skipped[i] + ")");
    const raw = this.data.subarray(sec.offset, sec.offset + sec.length);
    let out: Uint8Array = raw;
    if (sec.codec === "zlib") out = inflate(raw, sec.raw ?? MAX_SECTION);
    if (sec.raw !== undefined && out.length !== sec.raw) fail("section " + (i - 1) + " is " + out.length + " bytes, not the " + sec.raw + " it says");
    if (this.verify && sec.sha256 && sha256(out) !== sec.sha256) {
      fail("section " + (i - 1) + " (" + String(sec.kind) + " " + q(sec.name) + ") is damaged");
    }
    return out;
  }

  /** The recipe (.mud3de text). Throws when the file has none this reader understands. */
  recipe(): Uint8Array {
    const i = this.find("recipe");
    if (!i) fail("the recipe is in a form this reader does not understand");
    return this.open(i);
  }

  /** The thumbnail PNG's bytes, or null. */
  thumbnail(): Uint8Array | null {
    const i = this.find("thumbnail");
    return i ? this.open(i) : null;
  }

  /** The baked views in the file's order. */
  views(): View[] {
    const out: View[] = [];
    this.manifest.sections.forEach((sec, k) => {
      if (!this.skipped[k + 1] && sec.kind === "view") {
        out.push({ name: String(sec.name), heading: sec.heading as number, elevation: sec.elevation as number,
          palette: sec.palette ?? "", width: sec.width, height: sec.height, locked: !!sec.locked, index: k + 1 });
      }
    });
    return out;
  }

  /** The compiled art of the view called `name`, as the decoded document. */
  view(name: string): unknown {
    const i = this.find("view", name);
    if (!i) fail("no view " + q(name));
    return parseJSON(this.open(i), "view " + q(name));
  }

  /** The bytes of the map the recipe names by path. */
  map(path: string): Uint8Array {
    const i = this.find("map", path);
    if (!i) fail("no map " + q(path));
    return this.open(i);
  }

  /** The view closest to a heading and elevation (degrees) in the palette asked for ("" is the model's own). */
  nearest(heading: number, elevation: number, palette: string = ""): View | null {
    let best: View | null = null;
    let bestd = Infinity;
    for (const v of this.views()) {
      const d = Math.abs((((v.heading - heading) % 360) + 360 + 180) % 360 - 180);
      const dist = Math.sqrt(d * d + (v.elevation - elevation) ** 2) + (v.palette === palette ? 0 : 1000);
      if (dist < bestd) { best = v; bestd = dist; }
    }
    return best;
  }

  /** The mesh sections this reader understands, in the file's order. */
  meshes(): { name: string; level: number; info: MeshInfo; index: number }[] {
    const out: { name: string; level: number; info: MeshInfo; index: number }[] = [];
    this.manifest.sections.forEach((sec, k) => {
      if (!this.skipped[k + 1] && sec.kind === "mesh" && sec.mesh) {
        out.push({ name: String(sec.name), level: sec.mesh.level ?? 0, info: sec.mesh, index: k + 1 });
      }
    });
    return out;
  }

  /** The mesh of a level of detail (the lowest the file holds when `level` is negative or undefined), or null. */
  mesh(level?: number): MeshData | null {
    let best: { name: string; level: number; info: MeshInfo; index: number } | null = null;
    for (const m of this.meshes()) {
      if (level === undefined || level < 0) {
        if (!best || m.level < best.level) best = m;
      } else if (m.level === level) {
        best = m;
        break;
      }
    }
    if (!best) return null;
    const man = this.manifest;
    return decodeMesh(this.open(best.index), best.info, (man.slots ?? []).length, (man.zones ?? []).length);
  }

  /** Reads the file as a client would: every section and mesh, a stale mesh, the recipe's maps. Throws "m3b: ..." on
   * the first fault. Returns true. */
  check(): boolean {
    const man = this.manifest;
    for (let i = 1; i <= man.sections.length; i++) if (!this.skipped[i]) this.open(i);
    const ri = this.find("recipe");
    const recipeHash = ri ? man.sections[ri - 1].sha256 : undefined;
    const levels = new Set<number>();
    for (const m of this.meshes()) {
      if (levels.has(m.level)) fail("two meshes of level " + m.level);
      levels.add(m.level);
      if (recipeHash !== undefined && m.info.recipe_sha256 !== recipeHash) {
        fail("the mesh " + q(m.name) + " was made from a different recipe than the one in the file (it is stale: bake it again)");
      }
      try {
        decodeMesh(this.open(m.index), m.info, (man.slots ?? []).length, (man.zones ?? []).length);
      } catch (err) {
        fail(String((err as Error).message).replace(/^m3b: /, "") + " (section " + (m.index - 1) + ", mesh " + q(m.name) + ")");
      }
    }
    if (!ri) {
      if (levels.size > 0) return true; // a file made of a mesh alone
      fail("the recipe is in a form this reader does not understand");
    }
    const doc = parseJSON(this.open(ri), "the recipe") as Record<string, unknown>;
    if (typeof doc !== "object" || doc === null) fail("the recipe is not JSON");
    const body = (typeof doc.planet === "object" && doc.planet) || (typeof doc.star === "object" && doc.star) || {};
    const tex = ((body as Record<string, unknown>).texture ?? {}) as Record<string, unknown>;
    for (const key of ["albedo", "clouds", "lights", "height"]) {
      const name = tex[key];
      if (typeof name === "string" && name !== "" && !this.find("map", name)) {
        fail("the recipe names the map " + q(name) + " and the file does not hold it");
      }
    }
    if (doc.name !== man.name) fail("the manifest names " + String(man.name) + " and the recipe " + String(doc.name));
    return true;
  }

  /** How a client draws this file (see planOf). */
  plan(caps: Caps): Plan {
    return planOf(this.manifest, caps, this.skipped);
  }

  /** Which backend would show this file: { backend, max_level, angles, way }, or null when nothing can be shown. */
  capabilities(caps: Caps = LIBRARY_CAPS): Capabilities | null {
    const p = this.plan(caps);
    const w = p.ways[0];
    if (!w) return null;
    if (w.style === "recipe") return { backend: "recipe", max_level: w.level, angles: "any", way: w };
    if (w.style === "mesh") return { backend: "mesh", max_level: w.level, angles: "any", way: w };
    if (w.style === "views") return { backend: "views", max_level: 0, angles: "baked", way: w };
    return { backend: "text", max_level: 0, angles: "none", way: w };
  }

  /** What a client can show from this file. */
  info(): Record<string, unknown> {
    const m = this.manifest;
    return { name: m.name, title: m.title, kind: m.kind, alt: m.alt, zones: m.zones ?? [], palettes: m.palettes ?? [],
      slots: m.slots ?? [], views: this.views().length, meshes: this.meshes().length, thumbnail: this.find("thumbnail") !== 0,
      size_m: m.size_m, view: m.view, minor: m.minor ?? 0 };
  }
}

function decodeMesh(data: Uint8Array, info: MeshInfo, nslots: number, nzones: number): MeshData {
  if (info.encoding !== MESH_ENCODING) fail("mesh encoding " + q(info.encoding) + " is not known");
  const v = info.vertices, t = info.triangles, bitsz = info.index_bits;
  if (typeof v !== "number" || typeof t !== "number" || v <= 0 || t <= 0 || v > 4194304 || t > 4194304 ||
      (bitsz !== 16 && bitsz !== 32) || (bitsz === 16 && v > 65535)) {
    fail("the mesh says " + String(v) + " vertices, " + String(t) + " triangles, " + String(bitsz) + "-bit indexes");
  }
  if (data.length < 4) fail("the mesh is empty");
  const hl = u32(data, 0);
  if (hl < 2 || hl > data.length - 4) fail("the mesh's colour table is " + hl + " bytes");
  const head = parseJSON(data.subarray(4, 4 + hl), "the mesh's colour table") as Record<string, unknown>;
  const glows = (head.glows as unknown[] | undefined) ?? [];
  if (glows.length !== (info.glows ?? 0) || glows.length > MAX_GLOWS) {
    fail("the mesh says " + String(info.glows) + " lights and holds " + glows.length);
  }
  for (const g of glows as { zone?: unknown }[]) {
    if (typeof g.zone !== "number" || g.zone < -1 || g.zone >= nzones) {
      fail("a light is in zone " + String(g.zone) + "; the file has " + nzones);
    }
  }
  const pad = (n: number): number => n + ((4 - (n % 4)) % 4);
  let off = pad(4 + hl);
  let need = off + pad(6 * v) + pad(v) + pad(v);
  if (info.normals) need += pad(3 * v);
  need += pad((t * 3 * bitsz) / 8);
  if (data.length !== need) fail("the mesh is " + data.length + " bytes, not the " + need + " its counts make");
  const b = info.bounds;
  if (!Array.isArray(b) || b.length !== 6) fail("the mesh has no bounds");
  const step = [(b[3] - b[0]) / 65535, (b[4] - b[1]) / 65535, (b[5] - b[2]) / 65535];
  const positions: number[] = new Array(3 * v);
  for (let i = 0; i < 3 * v; i++) {
    const raw = u16(data, off + 2 * i);
    const qv = raw >= 32768 ? raw - 65536 : raw;
    const a = i % 3;
    positions[i] = b[a] + (qv + 32768) * step[a];
  }
  off += pad(6 * v);
  const slot: number[] = new Array(v), zone: number[] = new Array(v);
  for (let i = 0; i < v; i++) {
    slot[i] = data[off + i];
    zone[i] = data[off + pad(v) + i];
    if (slot[i] >= nslots || zone[i] >= nzones) {
      fail("vertex " + i + " is in slot " + slot[i] + ", zone " + zone[i] + "; the file has " + nslots + " slots and " + nzones + " zones");
    }
  }
  off += pad(v) + pad(v);
  let normals: number[] | null = null;
  if (info.normals) {
    normals = new Array(3 * v);
    for (let i = 0; i < 3 * v; i++) {
      const x = data[off + i];
      normals[i] = (x >= 128 ? x - 256 : x) / 127;
    }
    off += pad(3 * v);
  }
  const indices: number[] = new Array(3 * t);
  for (let i = 0; i < 3 * t; i++) {
    const x = bitsz === 16 ? u16(data, off + 2 * i) : u32(data, off + 4 * i);
    if (x >= v) fail("triangle index " + i + " is " + x + "; the mesh has " + v + " vertices");
    indices[i] = x;
  }
  return {
    info, vertices: v, triangles: t, positions, normals, slot, zone, indices,
    ramps: head.ramps ?? {}, colours: head.colours ?? {}, glows,
  };
}

/**
 * Reads a container. Throws "m3b: ..." for anything that is not a good .m3b.
 * Options: verify (check the SHA-256 of the file and of each section when they are used), understands (the features).
 */
export function parse(bytes: Uint8Array, opts: OpenOptions = {}): File {
  if (!(bytes instanceof Uint8Array)) fail("not a .m3b file");
  if (bytes.length > MAX_BYTES) fail("the file is " + bytes.length + " bytes; the limit is " + MAX_BYTES);
  if (bytes.length < HEADER + 32 || !isContainer(bytes)) fail("not a .m3b file");
  const mlen = header(bytes, true);
  const flags = u16(bytes, 10);
  const body = bytes.subarray(0, bytes.length - 32);
  if (opts.verify && sha256(body) !== hexOf(bytes.subarray(bytes.length - 32))) {
    fail("the file is damaged (its hash does not match)");
  }
  const man = manifestOf(bytes, mlen);
  if (typeof man.minor === "number" && man.minor < 0) fail("minor version " + man.minor);
  checkFeatures(man, opts.understands ?? understands);
  const list = man.sections;
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_SECTIONS) {
    fail((Array.isArray(list) ? list.length : 0) + " sections");
  }
  const blob = bytes.length - 32 - HEADER - mlen;
  const skipped: Record<number, string> = {};
  let recipes = 0, newer = 0, views = 0, maps = 0, meshes = 0;
  list.forEach((sec, k) => {
    const n = k; // the reference counts sections from 0 in its messages
    if (typeof sec !== "object" || sec === null || typeof sec.offset !== "number" || typeof sec.length !== "number" ||
        sec.offset < 0 || sec.length < 0) {
      fail("section " + n + " is not described");
    }
    if (sec.offset + sec.length > blob) {
      fail("section " + n + " (" + String(sec.kind) + " " + q(sec.name) + ") reaches past the end of the file");
    }
    if ((sec.raw ?? 0) > MAX_SECTION) fail("section " + n + " is " + sec.raw + " bytes; the limit is " + MAX_SECTION);
    const ver = sec.version ?? 1;
    let why: string | undefined;
    if (!KINDS[sec.kind]) {
      why = "kind " + q(sec.kind);
    } else if (ver > 1) {
      why = sec.kind + " version " + ver;
    } else if (sec.kind === "mesh" && (typeof sec.mesh !== "object" || sec.mesh === null || sec.mesh.encoding !== MESH_ENCODING)) {
      why = "mesh encoding " + q(typeof sec.mesh === "object" && sec.mesh !== null ? sec.mesh.encoding : "");
    } else if (ver < 0) {
      fail("section " + n + " has version " + ver);
    } else if (sec.codec !== undefined && sec.codec !== "" && sec.codec !== "zlib") {
      why = "codec " + q(sec.codec);
    }
    if (why) {
      if (!sec.optional) fail("needs section " + why + " (section " + n + ", " + q(sec.name) + ")");
      skipped[k + 1] = why;
      if (sec.kind === "recipe") newer++;
    } else if (sec.kind === "recipe") {
      recipes++;
    } else if (sec.kind === "view") {
      views++;
      if (sec.heading === undefined) sec.heading = 0; // an angle of 0 may be left out
      if (sec.elevation === undefined) sec.elevation = 0;
      if (typeof sec.heading !== "number" || typeof sec.elevation !== "number") fail("view " + q(sec.name) + " has no angle");
    } else if (sec.kind === "map") {
      maps++;
    } else if (sec.kind === "mesh") {
      meshes++;
      const lv = sec.mesh?.level ?? 0;
      if (lv < 0 || lv > 3) fail("mesh " + q(sec.name) + " is of level " + lv);
    }
  });
  if (meshes > MAX_MESHES) fail(meshes + " meshes; the limit is " + MAX_MESHES);
  if (recipes > 1 || (recipes + newer === 0 && meshes === 0)) fail("a file holds one recipe, not " + recipes);
  if (views > MAX_VIEWS || maps > MAX_MAPS) fail(views + " views and " + maps + " maps");
  return new File(man, bytes.length, flags, !!opts.verify, skipped, bytes.subarray(HEADER + mlen, bytes.length - 32));
}

// ---- choosing how to draw ---------------------------------------------------------------------------------------
export interface Caps {
  recipe3d?: boolean;
  recipe_level?: number;
  mesh?: boolean;
  mesh_level?: number;
  views?: boolean;
  text?: boolean;
  render_api?: Record<string, number>;
  understands?: (name: string) => boolean;
}

export interface Way { style: string; version: number; level: number; count?: number }
export interface Reason { style: string; feature: string; since: string; why: string }
export interface Plan { kind?: string; ways: Way[]; unusable: Reason[]; error?: string }
export interface Capabilities { backend: string; max_level: number; angles: string; way: Way }

/** What the library's own backends can do with no native ABI: a baked mesh at level 0, baked views, text. */
export const LIBRARY_CAPS: Caps = { recipe3d: false, mesh: true, mesh_level: 0, views: true, text: true };

const TECH: Record<string, string> = { recipe: "3d", mesh: "mesh", views: "mudart" };

function stylesOf(man: Manifest, skipped: Record<number, string>): Record<string, any> {
  if (typeof man.styles === "object" && man.styles !== null) return man.styles as Record<string, any>;
  const st: Record<string, any> = {};
  (man.sections ?? []).forEach((sec, k) => {
    if (skipped[k + 1]) return;
    const v = Math.max(sec.version ?? 1, 1);
    if (sec.kind === "recipe") {
      if (!st.recipe || v > st.recipe.version) st.recipe = { version: v, maps: st.recipe ? st.recipe.maps : 0 };
    } else if (sec.kind === "mesh") {
      st.mesh = st.mesh ?? { version: v, levels: [] };
      st.mesh.version = Math.max(st.mesh.version, v);
      if (sec.mesh) {
        st.mesh.levels.push(sec.mesh.level ?? 0);
        st.mesh.encoding = sec.mesh.encoding;
      }
    } else if (sec.kind === "view") {
      st.views = st.views ?? { version: v, count: 0 };
      st.views.version = Math.max(st.views.version, v);
      st.views.count++;
    } else if (sec.kind === "thumbnail") {
      st.text = st.text ?? {};
      st.text.thumbnail = true;
    } else if (sec.kind === "map") {
      st.recipe = st.recipe ?? { version: 1, maps: 0 };
      st.recipe.maps = (st.recipe.maps ?? 0) + 1;
    }
  });
  if (st.mesh) st.mesh.levels.sort((a: number, b: number) => a - b);
  if (man.alt) {
    st.text = st.text ?? {};
    st.text.alt = true;
  }
  return st;
}

/** How a client draws a manifest (M3B.md, "Choosing how to draw"). Returns the plan; `error` only when nothing at all can be shown. */
export function planOf(man: Manifest, caps: Caps = {}, skipped: Record<number, string> = {}): Plan {
  const st = stylesOf(man, skipped);
  const p: Plan = { kind: man.kind, ways: [], unusable: [] };
  const know = caps.understands ?? understands;
  const minor = man.minor ?? 0;
  const api = (tech: string): [number, number] => {
    const have = caps.render_api ? (caps.render_api[tech] ?? 0) : RENDER_API;
    const need = man.render && man.render[tech] ? (man.render[tech].api ?? 0) : RENDER_API;
    return [have, need];
  };
  let unknown: { feature: string; since: string; why: string } | null = null;
  for (const e of man.requires ?? []) {
    let [name, since] = splitFeature(e);
    if (!know(name)) {
      const reg = FEATURES[name];
      if (reg && reg !== "planned") since = "m3b " + reg;
      else if (since !== "") since = "m3b " + since;
      unknown = { feature: name, since, why: "needs the feature " + q(name) };
      break;
    }
  }
  const no = (style: string, r: { feature: string; since: string; why: string }): void => {
    p.unusable.push({ style, feature: r.feature, since: r.since ?? "", why: r.why });
  };
  for (const style of ["recipe", "mesh", "views"]) {
    const s = st[style];
    const can = style === "recipe" ? caps.recipe3d : style === "mesh" ? caps.mesh : caps.views;
    if (!s || !can) continue;
    const tech = TECH[style];
    const version = Math.max(s.version ?? 1, 1);
    const [have, need] = api(tech);
    if (unknown) {
      no(style, { feature: unknown.feature, since: unknown.since, why: unknown.why });
    } else if (version > 1) {
      no(style, { feature: style + " version " + version, since: "m3b 1." + minor + " or later",
        why: "the " + style + " is in version " + version + "; this reader knows 1" });
    } else if (style === "mesh" && s.encoding && s.encoding !== MESH_ENCODING) {
      no(style, { feature: "mesh encoding " + s.encoding, since: "m3b 1." + minor + " or later", why: "the mesh is stored as " + q(s.encoding) });
    } else if (have < need) {
      no(style, { feature: "renderer api " + need + " for " + tech, since: "renderer api " + need,
        why: "the file needs the " + tech + " renderer at api " + need + "; the client has " + have });
    } else if (style === "recipe") {
      p.ways.push({ style, version, level: Math.min(Math.max(caps.recipe_level ?? 0, 0), 3) });
    } else if (style === "mesh") {
      if (man.kind === "planet" || man.kind === "star") {
        no(style, { feature: "mesh of a " + man.kind, since: "", why: "a " + man.kind + " has no polygons" });
      } else {
        let best = -1;
        for (const l of s.levels ?? []) if (l <= (caps.mesh_level ?? 0) && l > best) best = l;
        if (best < 0) {
          no(style, { feature: "mesh of a level up to " + (caps.mesh_level ?? 0), since: "",
            why: "the file holds mesh levels [" + (s.levels ?? []).join(" ") + "]; the client draws up to level " + (caps.mesh_level ?? 0) });
        } else {
          p.ways.push({ style, version, level: best });
        }
      }
    } else {
      p.ways.push({ style, version, level: 0, count: s.count ?? 0 });
    }
  }
  if (caps.text && st.text && (st.text.alt || st.text.thumbnail)) {
    p.ways.push({ style: "text", version: 1, level: 0 });
  } else if (caps.text) {
    no("text", { feature: "alt text", since: "", why: "the file has no alt text and no thumbnail" });
  }
  if (p.ways.length === 0) p.error = "m3b: nothing in this file can be shown by this client";
  return p;
}

/** The plan from the first 20 + manifest-length bytes alone: no section opened, no hash checked. */
export function planFromHeader(bytes: Uint8Array, caps: Caps = {}): Plan {
  const mlen = header(bytes, false);
  if (bytes.length < HEADER + mlen) fail("the file ends inside the manifest");
  return planOf(manifestOf(bytes, mlen), caps);
}

// ---- the caller's view of the module ----------------------------------------------------------------------------
export const m3b = { parse, planFromHeader, planOf, inflate, sha256, crc32, isContainer, understands, FEATURES, LIBRARY_CAPS };
