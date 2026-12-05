# cairn-js

The cairn UI library for JavaScript: windows, screens, themes, widgets, containers and
workspaces, for a host that provides the cairn ABI.

- `src/` is the library. It is host-neutral and calls only the object `abi`.
- `hosts/` holds one host ABI file per host, named `cairn.<host>.js`. `cairn.wpmu.js` is
  WaypointMU's. A port adds a file here and changes the import in `src/host.ts`.
- `dist/` holds built bundles.
- `docs/` is the documentation set. Start at `docs/README.md`.

Licence: GPL-3.0-or-later (see LICENCE). Language: js (see LANG).
