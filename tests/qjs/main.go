// Command qjsm3b runs cairn-js's .m3b reader (src/m3b.ts, bundled here with esbuild) inside modernc.org/quickjs,
// the engine's JavaScript runtime, and checks it against the shared vectors.
package main

import (
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/evanw/esbuild/pkg/api"
	"modernc.org/quickjs"
)

const driver = `
function hexBytes(h) {
  var n = h.length / 2, b = new Uint8Array(n);
  for (var i = 0; i < n; i++) b[i] = parseInt(h.substr(i * 2, 2), 16);
  return b;
}
function runRaster(latText, expText, palText, refHex) { return G.runGolden(latText, expText, palText, hexBytes(refHex)); }
function errOf(e) { return { error: String(e && e.message ? e.message : e) }; }
// run(hex, op, arg) -> JSON text
function run(hex, op, arg) {
  var b = hexBytes(hex), out;
  try {
    if (op === "parse") { // parse and check, with the whole-file and section hashes
      var f = M3B.parse(b, { verify: true });
      f.check();
      out = { ok: true, views: f.views().length, meshes: f.meshes().length };
    } else if (op === "mesh") {
      var m = M3B.parse(b, { verify: true }).mesh(-1);
      out = { ok: true, vertices: m.vertices, triangles: m.triangles, index0: m.indices[0], index8: m.indices[8],
        p0: m.positions[0], p1: m.positions[1], p2: m.positions[2], slot0: m.slot[0], zone0: m.zone[0] };
    } else if (op === "fast") { // the default parse: structure and manifest CRC, no hashes; then the default check
      var t0 = Date.now(); var f2 = M3B.parse(b); var t1 = Date.now(); f2.check(); var t2 = Date.now();
      out = { ok: true, parseMs: t1 - t0, checkMs: t2 - t1 };
    } else if (op === "sha") {
      out = { ok: true, sha: M3B.sha256(hexBytes(arg)) };
    } else if (op === "views") {
      var fv = M3B.parse(b, { verify: true }), v = fv.views(), first = fv.view(v[0].name);
      out = { ok: true, format: first.format, n: v.length };
    }
  } catch (e) { out = errOf(e); }
  return JSON.stringify(out);
}
`

func must(err error) {
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

// bundle compiles src/m3b.ts (the reader) to one script that defines the global M3B.
func bundle(src string) string { return bundleFile(src, "M3B") }

func bundleFile(src, global string) string {
	r := api.Build(api.BuildOptions{
		EntryPoints:   []string{src},
		Bundle:        true,
		Write:         false,
		Format:        api.FormatIIFE,
		GlobalName:    global,
		Target:        api.ES2020,
		LegalComments: api.LegalCommentsNone,
	})
	if len(r.Errors) > 0 {
		must(fmt.Errorf("bundle: %s", r.Errors[0].Text))
	}
	return string(r.OutputFiles[0].Contents)
}

type run struct{ OK bool; Error string; Views, Meshes, Vertices, Triangles int; Index0, Index8, Slot0, Zone0 float64; P0, P1, P2 float64; Format float64; Sha string; N int }

func main() {
	repo := os.Args[1]   // cairn-js worktree
	vec := os.Args[2]    // m3b vectors
	src := filepath.Join(repo, "src", "m3b.ts")
	script := bundle(src)

	vm, err := quickjs.NewVM()
	must(err)
	defer vm.Close()
	_, err = vm.Eval(script, quickjs.EvalGlobal)
	must(err)
	_, err = vm.Eval(driver, quickjs.EvalGlobal)
	must(err)
	golden := bundleFile(filepath.Join(repo, "tests", "golden.ts"), "G")
	_, err = vm.Eval(golden, quickjs.EvalGlobal)
	must(err)
	_, err = vm.Eval("function runRaster(a,b,c,d){ return G.runGolden(a,b,c,hexBytes(d)); }", quickjs.EvalGlobal)
	must(err)

	callRun := func(hexs, op, arg string) (run, time.Duration) {
		t0 := time.Now()
		v, err := vm.Call("run", hexs, op, arg)
		d := time.Since(t0)
		must(err)
		var r run
		s, _ := v.(string)
		var raw map[string]any
		must(json.Unmarshal([]byte(s), &raw))
		if e, ok := raw["error"].(string); ok {
			r.Error = e
			return r, d
		}
		r.OK = true
		fill := func(k string, dst *float64) {
			if f, ok := raw[k].(float64); ok {
				*dst = f
			}
		}
		var vf, tf float64
		fill("vertices", &vf)
		fill("triangles", &tf)
		r.Vertices, r.Triangles = int(vf), int(tf)
		fill("index0", &r.Index0)
		fill("index8", &r.Index8)
		fill("slot0", &r.Slot0)
		fill("zone0", &r.Zone0)
		fill("p0", &r.P0)
		fill("p1", &r.P1)
		fill("p2", &r.P2)
		fill("format", &r.Format)
		if s, ok := raw["sha"].(string); ok {
			r.Sha = s
		}
		return r, d
	}

	var man struct {
		Valid []struct {
			File   string `json:"file"`
			Meshes []struct {
				DecodedVertices  int     `json:"decoded_vertices"`
				DecodedTriangles int     `json:"decoded_triangles"`
				FirstIndices     []int   `json:"first_indices"`
				FirstPositions   [][]float64 `json:"first_positions"`
			} `json:"meshes"`
		} `json:"valid"`
		Corrupt []struct {
			File  string `json:"file"`
			Parse string `json:"parse"`
			Check string `json:"check"`
		} `json:"corrupt"`
	}
	mb, err := os.ReadFile(filepath.Join(vec, "manifest.json"))
	must(err)
	must(json.Unmarshal(mb, &man))

	fails, checks := 0, 0
	fail := func(f string, a ...any) { fails++; fmt.Printf("FAIL "+f+"\n", a...) }
	check := func(ok bool, f string, a ...any) { checks++; if !ok { fail(f, a...) } }
	read := func(name string) string {
		b, err := os.ReadFile(filepath.Join(vec, name))
		must(err)
		return hex.EncodeToString(b)
	}

	// SHA-256 of "abc" (the standard vector), computed by the reader in QuickJS
	r, _ := callRun("", "sha", hex.EncodeToString([]byte("abc")))
	check(r.OK && r.Sha == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "sha256 in QuickJS: %+v", r)

	var timing time.Duration
	for _, v := range man.Valid {
		hx := read(v.File)
		r, d := callRun(hx, "parse", "")
		check(r.OK, "%s parse+check in QuickJS: %s", v.File, r.Error)
		if v.File == "solid-intrepid.m3b" {
			timing = d
		}
		if len(v.Meshes) > 0 && r.OK {
			mr, _ := callRun(hx, "mesh", "")
			want := v.Meshes[0]
			check(mr.OK && mr.Vertices == want.DecodedVertices && mr.Triangles == want.DecodedTriangles,
				"%s mesh counts: %+v", v.File, mr)
			if len(want.FirstIndices) >= 9 {
				check(mr.Index0 == float64(want.FirstIndices[0]) && mr.Index8 == float64(want.FirstIndices[8]), "%s mesh indices", v.File)
			}
			if len(want.FirstPositions) > 0 {
				p := want.FirstPositions[0]
				check(abs(mr.P0-p[0]) < 2e-3 && abs(mr.P1-p[1]) < 2e-3 && abs(mr.P2-p[2]) < 2e-3, "%s first position: %v %v %v vs %v", v.File, mr.P0, mr.P1, mr.P2, p)
			}
		}
	}

	for _, c := range man.Corrupt {
		hx := read(c.File)
		r, _ := callRun(hx, "parse", "")
		ok := !r.OK && strings.HasPrefix(r.Error, "m3b: ")
		check(ok, "%s refused with m3b: (got ok=%v %q)", c.File, r.OK, r.Error)
	}

	// the default parse (no hashes) of the same file, for the time it costs on screen
	{
		hx := read("solid-intrepid.m3b")
		var fp struct{ ParseMs, CheckMs float64 }
		v, err := vm.Call("run", hx, "fast", "")
		must(err)
		var raw map[string]any
		must(json.Unmarshal([]byte(v.(string)), &raw))
		fp.ParseMs, fp.CheckMs = raw["parseMs"].(float64), raw["checkMs"].(float64)
		fmt.Printf("default parse (structure and manifest CRC) of solid-intrepid in QuickJS: %.0f ms; its default check: %.0f ms\n", fp.ParseMs, fp.CheckMs)
	}

	// the golden flat-min rasterisation in QuickJS: IoU, colour difference, render time
	{
		gd := filepath.Join(os.Getenv("GOLDEN_DIR"))
		if gd == "" {
			gd = "/Users/rock/mush/plans/mud3de-golden-vectors"
		}
		readText := func(p string) string { b, err := os.ReadFile(filepath.Join(gd, p)); must(err); return string(b) }
		refHex := func(p string) string { b, err := os.ReadFile(filepath.Join(gd, p)); must(err); return hex.EncodeToString(b) }
		v, err := vm.Call("runRaster", readText("json/romulan-scout.lod0.json"), readText("expected.json"),
			readText("palettes/palettes.json"), refHex("renders/romulan-scout/lod0/three-quarter.flat-min.png"))
		must(err)
		var rr struct {
			Size     []float64
			Iou      float64 `json:"iou"`
			Diff     float64 `json:"diff"`
			Covered  float64 `json:"covered"`
			Ms       float64 `json:"ms"`
		}
		must(json.Unmarshal([]byte(v.(string)), &rr))
		check(rr.Iou >= 0.97, "raster IoU in QuickJS %.4f", rr.Iou)
		check(rr.Diff <= 10, "raster colour diff in QuickJS %.2f", rr.Diff)
		fmt.Printf("romulan-scout lod0 three-quarter flat-min in QuickJS: IoU %.4f, mean colour diff %.2f, covered %.0f, render %.0f ms\n", rr.Iou, rr.Diff, rr.Covered, rr.Ms)
	}

	fmt.Printf("qjs m3b: %d checks, %d failed\n", checks, fails)
	fmt.Printf("solid-intrepid.m3b parse+verify+check in QuickJS: %v (%.0f ms)\n", timing, float64(timing.Microseconds())/1000)
	if fails > 0 {
		os.Exit(1)
	}
}

func abs(x float64) float64 {
	if x < 0 {
		return -x
	}
	return x
}
