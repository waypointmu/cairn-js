// The JavaScript flat-shaded rasteriser (src/mesh_raster.ts) against the golden flat-min picture, as cairn-lua's
// tests/mesh_raster.lua: silhouette IoU >= 0.97 and mean colour difference <= 10 on covered pixels.
// Run: node tests/mesh_raster.mjs     (GOLDEN overrides the vectors, default /Users/rock/mush/plans/mud3de-golden-vectors)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runGolden } from "./golden.ts";

const G = process.env.GOLDEN ?? "/Users/rock/mush/plans/mud3de-golden-vectors";
const read = (p) => readFileSync(`${G}/${p}`, "utf8");
const readBytes = (p) => new Uint8Array(readFileSync(`${G}/${p}`));

const out = JSON.parse(
  runGolden(
    read("json/romulan-scout.lod0.json"),
    read("expected.json"),
    read("palettes/palettes.json"),
    readBytes("renders/romulan-scout/lod0/three-quarter.flat-min.png"),
  ),
);
let checks = 0, failed = 0;
function check(ok, what) {
  checks++;
  if (!ok) { failed++; console.log("FAIL " + what); }
}
console.log(`romulan-scout lod0 three-quarter flat-min: IoU ${out.iou.toFixed(4)}, mean colour diff ${out.diff.toFixed(2)}, covered ${out.covered}, ${out.ms} ms`);
for (const c of out.controls) console.log(`control heading ${c.heading}: IoU ${c.iou.toFixed(4)}, colour diff ${c.diff.toFixed(2)}`);
check(out.size[0] === 96 && out.size[1] === 72, "reference size");
check(out.iou >= 0.97, "silhouette IoU " + out.iou);
check(out.diff <= 10, "mean colour diff " + out.diff);
console.log(`js mesh_raster: ${checks} checks, ${failed} failed`);
if (failed > 0) process.exit(1);
