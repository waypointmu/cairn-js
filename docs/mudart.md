# Compiled art (`.mudart`)

The format is the gmcpkg standard, document 14. `art/<name>.mudart` is what is shipped and loaded; the SVG it
was made from stays with the author.

## Using it

```js
const a = cairn.mudart.load("art/bridge.mudart").show(window);   // or cairn.mudart.show(path, window)
a.part("alert_edge", { stroke: "#cc2222" });
a.repeat("blip", [{ key: "a", clickable: true, parts: [{ ref: "blip_name", attrs: { text: "Kestrel" } }] }]);
a.hit("nav2", { value: "engineering" }, (e) => {});              // e.value: ref, key, value, x, y
a.setState("red_alert"); a.clearState("red_alert");
const stop = a.play("pulse");
a.remove();
```

Layouts and widget definitions name the file in `<art src="art/<name>.mudart"/>`; `anchor` and `ref` are layer
ids. The element is the same one (`cairn.layout.ArtElement`), with the same methods. An older name ending `.svg`
means the `.mudart` beside it. `part` and `hit` also take `tag:<name>`. `opts.read(path)` (of `mudart.load` and of
`cairn.layout.load`) gives the host the drawing's text; without it the host reads the path from the package.

## Who draws

cairn-js reads no art itself.

1. A host that draws art itself (`abi.art.available`) gets the path as the `src` of an `art` node and the
   `abi.art` calls.
2. Otherwise a host with `abi.canvas` and `abi.mudart` gets a `canvas` node, whose content the host's reader works
   out. WaypointMU's graphical client is this case.
3. Otherwise (WaypointMU in a terminal) the element is an empty stack, a package-drawn widget uses its fallback,
   and what was asked for is reported once.

A drawing that cannot be read raises `BAD_ART` from `mudart.load`. A layout logs it and goes on without it.

| Host entry | |
|---|---|
| `abi.canvas` | true when the client shows pictures at places (`wpmu.ui._raw.canvas()`) |
| `abi.mudart.frame(source, state)` | `{ viewBox, layers, hits, boxes, skipped?, fonts? }` for the text or path of a drawing |
| `abi.mudart.info(source)` | optional: `{ viewBox, ids, tags, states, animations, fonts }`; without it states and animations are reported |

`layers`, `hits` and `boxes` go to the canvas as they are; `fonts` goes with the first drawing only. The host runs
animations and honours reduced motion.

## Differences from cairn-lua

cairn-lua also has its own reader (for Mudlet), runs animations itself there, and has `cairn.svg` for a script's
own SVG. cairn-js has none of these. `repeat` is the method's name here; `repeatGroup`, cairn-lua's name, also works.

## Animations that start by themselves, and effects

An animation with `start = "load"` runs when the drawing is first shown; one with `start = "click"` runs when its
target is clicked: the host's click area lists the ids in `play`, and cairn plays them. `stop` stops either.

A standard effect on a part (`groupEffect`, a layout's `<animate>`) is an animation of the part's opacity, the same
keys as cairn-lua. When cairn can get the drawing's text (`opts.read`, a drawing given as text, or the host's
`abi.read`) it adds the animation to it and the host runs it. Otherwise cairn sets the opacity from a timer, ten
times a second.

## Terminals and scripted animation

A terminal host (`abi.cells`) gets a drawing's character grids (`cells`), and a package-drawn widget carries its
fallback inside for when none fits. `art.target(ref).animate(to, opts)`, `cairn.anim.tween` and `effect`,
`art.define(spec)`, `art.run(id)`, `art.stop(id)` and `cairn.anim.sequence` / `parallel` (handles, or functions
that start when their turn comes) work as in cairn-lua; see its `docs/mudart.md`.
