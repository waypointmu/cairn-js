# Architecture

Three layers, from the host up:

1. **The host ABI** (`hosts/cairn.<host>.js`). The only file that names a host. It exposes
   the object `abi` (see [abi.md](abi.md)).
2. **The host seam** (`src/host.ts`). One line that chooses the ABI file. Every library module
   imports `abi` from here.
3. **The library** (`src/`). Host-neutral. It builds windows, screens, themes, widgets,
   containers and workspaces on `abi`, and publishes its public API with `abi.install`.

Modules in `src/`, in dependency order: `errors` (CairnError, CairnUnsupported), `ease` (the easing vocabulary),
`anim` (tweens, effects, handles, sequence and parallel, with the degrading path), `core` (the batch queue, the element registry, the
event dispatch and the host hooks), `data`, `element` (lengths, `Element`, `Container`),
`containers`, `widgets`, `window`, `screen`, `theme`, `wm` (the window manager and its single
instance), `workspace`, `from` (plain object trees). `index` re-exports the public names and
installs them.

The modules form no import cycles. Two cross-module calls go through `hooks` in `core`, set
when their owners load: `hooks.label` (widgets) and `hooks.wm` (wm).

Build: `go run ./tools/build wpmu` writes `dist/cairn.wpmu.js`. The test is
`node tests/smoke.mjs` (after the build). The API reference is `python3 tools/apidoc.py`.
