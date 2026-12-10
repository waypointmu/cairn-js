// The .m3b container reader (src/m3b.ts) against the shared vectors: every valid file, every plan, every mesh decode
// check, and every corrupt or future file refused with the "m3b: " prefix. The same checks as cairn-lua's tests/m3b.lua.
// Run: node tests/m3b.mjs      (the vectors: $M3B_VECTORS, default /Users/rock/mush/plans/m3b-test-vectors)
// Node runs the TypeScript source directly (type stripping, Node 22.18+): no build step.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { m3b, parse, planFromHeader, inflate, sha256, crc32 } from "../src/m3b.ts";

const V = process.env.M3B_VECTORS ?? "/Users/rock/mush/plans/m3b-test-vectors";
const bytesOf = (name) => new Uint8Array(readFileSync(`${V}/${name}`));
const manifest = JSON.parse(readFileSync(`${V}/manifest.json`, "utf8"));

const CLIENTS = {
  "our-client": { recipe3d: true, recipe_level: 3, mesh: true, mesh_level: 3, views: true, text: true },
  "js-with-webgl": { mesh: true, mesh_level: 3, views: true, text: true },
  "js-no-webgl": { mesh: true, mesh_level: 0, views: true, text: true },
  "vector-art": { views: true, text: true },
  "text-only": { text: true },
};

let checks = 0, failed = 0;
function check(ok, what) {
  checks++;
  if (!ok) {
    failed++;
    console.log("FAIL " + what);
  }
}
function refuses(fn, what) {
  try {
    fn();
  } catch (e) {
    check(String(e.message).startsWith("m3b: "), what + ": " + e.message);
    return;
  }
  check(false, what + " was accepted");
}
const b64 = (s) => [...Buffer.from(s, "base64")];
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// the primitives first: the standard test values
check(sha256(new TextEncoder().encode("abc")) === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "sha256 abc");
check(crc32(new TextEncoder().encode("123456789")) === 0xcbf43926, "crc32 check value");
{
  // a stored zlib stream: header 78 01, one final stored block of 3 bytes "abc", then the Adler-32 (ignored here)
  const stored = Uint8Array.from([0x78, 0x01, 0x01, 0x03, 0x00, 0xfc, 0xff, 0x61, 0x62, 0x63, 0, 0, 0, 0]);
  check(new TextDecoder().decode(inflate(stored, 16)) === "abc", "inflate a stored block");
}

// valid files
for (const v of manifest.valid) {
  const bytes = bytesOf(v.file);
  let f;
  try {
    f = parse(bytes, { verify: true });
  } catch (e) {
    check(false, v.file + " parses: " + e.message);
    continue;
  }
  check(true, v.file + " parses");
  check(f.check() === true, v.file + " checks");
  const info = f.info();
  check(info.name === v.name && info.alt === v.alt, v.file + " name and alt");
  check(info.zones.length === v.zones.length, v.file + " zones");
  if (f.manifest.sections.some((s, k) => s.kind === "recipe" && !f.skippedSections()[k + 1])) {
    check(String.fromCharCode(f.recipe()[0]) === "{", v.file + " recipe is JSON");
  } else {
    check(v.file.includes("mesh-only") || v.file.includes("nomesh") || v.file.includes("future-optional"), v.file + " has no recipe");
  }
  const views = f.views();
  check(views.length === (v.views ?? []).length, v.file + " view count " + views.length);
  for (const vw of v.views ?? []) {
    const doc = f.view(vw.name);
    check(doc && doc.format === 1, v.file + " view " + vw.name + " is compiled art");
  }
  for (const [key, want] of Object.entries(v.nearest ?? {})) {
    const [h, e, p] = key.split(",");
    const got = f.nearest(Number(h), Number(e), p);
    check(got !== null && got.name === want, v.file + " nearest " + key + " wants " + want + " got " + (got && got.name));
  }
  if ((v.views ?? []).length === 0) check(f.nearest(0, 0, "") === null, v.file + " has no nearest");
  for (const [client, want] of Object.entries(v.plans ?? {})) {
    const p = f.plan(CLIENTS[client]);
    const wantWays = want.ways.map((w) => ({ style: w.style, version: w.version, level: w.level, ...(w.count !== undefined ? { count: w.count } : {}) }));
    const gotWays = p.ways.map((w) => ({ ...w }));
    check(JSON.stringify(gotWays) === JSON.stringify(wantWays), v.file + " plan " + client + " ways");
    check(p.unusable.length === want.unusable.length, v.file + " plan " + client + " unusable");
  }
  // the plan from the first bytes alone agrees with the parsed file
  const mlen = (bytes[12] | (bytes[13] << 8) | (bytes[14] << 16) | (bytes[15] << 24)) >>> 0;
  const head = bytes.subarray(0, 20 + mlen);
  const hp = planFromHeader(head, CLIENTS["our-client"]);
  check(JSON.stringify(hp.ways) === JSON.stringify(f.plan(CLIENTS["our-client"]).ways), v.file + " plan from header");
  for (const mv of v.meshes ?? []) {
    const m = f.mesh(mv.info.level);
    check(m !== null, v.file + " mesh level " + mv.info.level + " decodes");
    if (!m) continue;
    check(m.vertices === mv.decoded_vertices && m.triangles === mv.decoded_triangles, v.file + " mesh counts");
    const bounds = mv.info.bounds;
    const tol = Math.max(...[0, 1, 2].map((a) => (bounds[a + 3] - bounds[a]) / 65535)) + 1e-9;
    mv.first_positions.forEach((p, i) => {
      for (let a = 0; a < 3; a++) check(near(m.positions[3 * i + a], p[a], 2e-4 + tol), v.file + " mesh position " + i + " axis " + a);
    });
    mv.first_indices.forEach((x, i) => check(m.indices[i] === x, v.file + " mesh index " + i));
    const slots = b64(mv.first_slots), zones = b64(mv.first_zones);
    slots.forEach((x, i) => check(m.slot[i] === x, v.file + " mesh slot " + i));
    zones.forEach((x, i) => check(m.zone[i] === x, v.file + " mesh zone " + i));
    check(m.glows.length === mv.info.glows, v.file + " mesh lights " + m.glows.length);
    check(m.glows.length === 0 || m.glows[0].colour === mv.first_glow_colour, v.file + " first light colour");
    check((m.normals !== null) === !!mv.info.normals, v.file + " normals present");
  }
}

// planet: no views, no mesh, a recipe with maps the file holds
{
  const f = parse(bytesOf("planet-class-m.m3b"), { verify: true });
  check(f.views().length === 0 && f.mesh(-1) === null, "planet has no views and no mesh");
  check(f.plan(CLIENTS["our-client"]).ways.some((w) => w.style === "recipe"), "planet's recipe is in the plan");
}

// corrupt and future files: refused with the prefix, or accepted by parse and refused by check
for (const c of manifest.corrupt) {
  const bytes = bytesOf(c.file);
  if (c.parse !== "ok") {
    refuses(() => parse(bytes, { verify: true }), c.file);
  } else {
    let f = null;
    try {
      f = parse(bytes, { verify: true });
    } catch (e) {
      check(false, c.file + " should parse: " + e.message);
      continue;
    }
    refuses(() => f.check(), c.file + " check");
  }
}

// planFromHeader refuses what parse refuses: an unknown required flag, and a major version 2
refuses(() => planFromHeader(bytesOf("future-required-flag.m3b").subarray(0, 4096), CLIENTS["our-client"]), "header: unknown required flag");
refuses(() => planFromHeader(bytesOf("future-major-2.m3b").subarray(0, 4096), CLIENTS["our-client"]), "header: major 2");

console.log(`js m3b: ${checks} checks, ${failed} failed`);
if (failed > 0) process.exit(1);
