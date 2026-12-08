# cairn.mud3d: 3D models (experimental)

Ships and other solids seen from any angle. **Neither `.mud3d` (the source) nor `.m3b` (what a package ships) is part
of any package standard**; the formats, these calls and the host ABI may change. Give a model by its path in the
package: the engine reads either form, and a `.mud3d` that is not there is the `.m3b` beside it.

cairn-js is a thin binding to the host's renderer: it reads no model and draws nothing. It needs `abi.mud3d`, which
no WaypointMU release has yet, so today `view`, `stage` and `model` raise `UNSUPPORTED` (`mud3d.available()` is
false). A script that must draw models now uses cairn-lua.

```js
import * as cairn from "cairn";
const m3 = cairn.mud3d;

const ship = m3.view({ model: "models/cruiser.mud3d", heading: 40, elevation: 20, size: 420 });
cairn.wm.window({ id: "target", title: "Target" }, ship);
ship.turn(55);
ship.update({ damage: ["port_nacelle"], palette: "karath" });

const stage = m3.stage({ width: 1000, height: 750, pixels: 800 });
cairn.wm.window({ id: "tactical" }, stage);
const raider = stage.add({ model: "models/karath-raider.mud3d", x: 300, y: 200, size: 120, heading: 210 });
raider.move(320, 205);   // one `boxes` patch; the host draws nothing again
stage.pan(50, 0);        // four numbers
raider.destroy();
```

## What it does

- Loads each path (or file text) once however many ships use it, and unloads it when the last ship and handle let go.
- Makes one `mud3d` node for each ship and sends only the props that change.
- Places ships on a stage with the canvas's `boxes` and `viewBox`, so moving and panning draw nothing.
- Frees everything when a window closes, a ship is destroyed, or `release()` is called.

The calls are cairn-lua's (`view`, `stage`, `model`, `preload`, `release`, `limit`, `configure`, `stats`,
`available`; `view.depth(z)`, `stage.backdrop(spec)`, `model.ready(fn)`); `limit` and `configure` are passed to the
host. `view.ring(on)` is accepted and does nothing: it belongs to cairn-lua's own renderer. `cairn.Canvas` makes a
canvas of a script's own pictures. `svg` and `quantise` are cairn-lua's alone. See cairn-lua's
`docs/mud3d.md` for each.

## Host ABI

What a host implements to draw models itself. WaypointMU would offer it as `wpmu.ui._raw.mud3d`; `hosts/cairn.wpmu.*`
passes it on as `abi.mud3d` when `load` and `unload` are functions. `tests/vectors/mud3d/host.json` is the script
both libraries run against a test double of it.

**`load(source) -> info`**. `source` is a path in the calling package, or the file's content: a `.mud3d`'s text (it
starts with `{`) or a `.m3b`'s bytes (they start `89 4D 33 42`). A path ending `.mud3d` that is not there means the
`.m3b` beside it.
Returns `{ id, hash, name, title, zones, palettes, faces, vertices, view = { heading, elevation } }`: `id` a string
naming this load, `hash` the content's, `zones` and `palettes` sorted names. Raises (message starting `mud3d:`) for
a file that is missing or is not a model within the limits above; cairn-lua's `tests/vectors/mud3d/behaviour.json` lists files
that must be refused. The host keeps **one parsed model for each content across the whole client**, so packages and
windows share it, and counts loads; it may parse lazily if it can still refuse a bad file here.

**`unload(id)`**. Gives up one load. The model and its drawings may be freed when no load of that content is left. An
unknown id does nothing. Everything a package loaded is unloaded when it stops.

**`configure(options)`** (optional). `limit` (bytes of cached drawings, 0 for none), `budget`, `interval`. The last
two are for a renderer that works in the script's ticks; another ignores them.

**The `mud3d` widget**: one node is one ship. The host adds it to its catalogue (no events needed). Props:

| Prop | | Absent |
|---|---|---|
| `model` | the `id` from `load` | nothing is drawn: show `alt` |
| `heading`, `elevation` | degrees, any number | 35, 28 |
| `pixels` | the width the ship should expect on screen; chooses the level of detail | 320 |
| `palette` | a name; one the model lacks is ignored | the model's own |
| `damage` | sorted zone names; unknown ones are ignored | none |
| `lod` | 0 to 3 | the host chooses |
| `step` | 1 to 45 degrees angles are rounded to | the host chooses |
| `alt` | alternative text, and what a terminal shows | |

The host must:

1. Draw each node as its own picture in a 4:3 box fitted into the node. Never put several ships in one picture.
2. Round angle and detail itself, and draw again only when the rounded angle, level, palette or damage changes. cairn
   sends `lod` and `step` only when the script set them, and then they are followed (cairn-lua's `quantise` is the rule:
   its `behaviour.json` "quantise"). Otherwise the choice is the host's: one fast enough draws full detail to the degree,
   which looks better than cairn-lua's own levels and steps.
3. Draw on demand, cache by (content hash, rounded view, level, palette, damage) and share between nodes.
4. Keep the previous picture until the new one is ready, off the interface thread, coalescing changes.
5. Move and scale without drawing: ships on a stage are children of a `canvas` node, placed by its `boxes` and each
   child's `layout.anchor`; a pan changes the canvas's `viewBox`. (The canvas does this today; the `mud3d` widget
   only has to fill the box it is given.)
6. Free a node's state when the node is removed.

When several ships wait, draw the nearest first: the higher depth, then the larger `pixels`.

**The stage's canvas** carries two things more:

- **Depth**: a box may have a fifth number, `{ x, y, w, h, z }`. Children with a higher `z` are painted over those with
  a lower one; without it `z` is 0, and equal ones keep the order of the children. A change of `z` alone draws nothing.
- **Backdrop**: the canvas's own `layers`, below the children, as for any canvas: `{ key = "backdrop", x, y, w, h,
  svg | png }` in stage units. A `fixed` one is sent again with the new rectangle when the stage pans or zooms.

A ring is not part of the ABI: `ring` stays in the script.

Not specified: how the picture is made (SVG, a bitmap, the GPU). cairn-lua's renderer and `render.json` are a
reference for what it looks like, not a requirement.
