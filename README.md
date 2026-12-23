# cairn-js

The cairn UI library for JavaScript: windows, screens, themes, widgets, containers and
workspaces, for a host that provides the cairn ABI.

Version 0.9.10 (`cairn.version`).

- `src/` is the library. It is host-neutral and calls only the object `abi`.
- `hosts/` holds one host ABI file per host, named `cairn.<host>.js`. `cairn.wpmu.js` is
  WaypointMU's. A port adds a file here and changes the import in `src/host.ts`.
- `dist/` holds built bundles.
- `docs/` is the documentation set. Start at `docs/README.md`.

`cairn.widget` builds a widget in a few lines (`docs/widget.md`): `cairn.widget.log({id, title, dock, match})`.

Build and check:

```sh
go run ./tools/build wpmu                 # dist/cairn.wpmu.js (set GOWORK=off inside a Go workspace)
tsc -p tsconfig.json                      # type check
for t in tests/*.mjs; do case $t in *harness*) ;; *) node $t ;; esac; done
```

Licence: GPL-3.0-or-later (see LICENCE). Language: js (see LANG).
