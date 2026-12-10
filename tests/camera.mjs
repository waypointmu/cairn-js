// The camera and magnification functions (src/mud3dcamera.ts) against the engine's vectors, and the shipped mesh path.
// Run: node tests/camera.mjs     (the vectors are in tests/vectors/camera; the mesh is /Users/rock/mush/plans/m3b-test-vectors)
import { readFileSync } from "node:fs";
import { runCamera } from "./camera.ts";
import { runShipped } from "./golden.ts";

const camText = readFileSync(new URL("vectors/camera/camera_vectors.json", import.meta.url), "utf8");
const magText = readFileSync(new URL("vectors/camera/magnify_vectors.json", import.meta.url), "utf8");
const cam = JSON.parse(runCamera(camText, magText));

const V = process.env.M3B_VECTORS ?? "/Users/rock/mush/plans/m3b-test-vectors";
const shipped = JSON.parse(runShipped(new Uint8Array(readFileSync(`${V}/solid-intrepid.m3b`))));

let checks = cam.checks, failed = 0;
for (const f of cam.failures) { failed++; console.log("FAIL " + f); }
console.log(`camera: ${cam.checks} checks, ${cam.failures.length} failed`);
console.log(`shipped path, intrepid level 0 three-quarter: ${shipped.covered} covered pixels, ${shipped.glows} glows, ${shipped.triangles} triangles`);
checks++;
if (shipped.covered <= 500) { failed++; console.log("FAIL the shipped mesh draws too little"); }
checks++;
if (shipped.glows !== 7) { failed++; console.log("FAIL seven lights expected, " + shipped.glows); }
checks++;
if (shipped.covered !== 886) { failed++; console.log("FAIL covered " + shipped.covered + ", the Lua smoke test has 886"); }
console.log(`js camera and shipped: ${checks} checks, ${failed} failed`);
if (failed > 0) process.exit(1);
