# mudart

Source: `src/mudart.ts`.

## `ArtRead`

*type*

Reads a file of the package: used to give the host a drawing's text instead of its path.


```ts
export type ArtRead = (path: string) => string;
```

## `ArtDoc`

*interface*

A compiled drawing the host reads: its text or its path in the package, and the names it declares
(`info` is absent on a host that cannot say).

*Internal: not part of the public API.*

```ts
export interface ArtDoc {
```

## `nativeArt`

*function*

True when the host draws art with named groups itself (`abi.art`). @internal


```ts
export function nativeArt(): boolean {
```

## `compiledArt`

*function*

The compiled drawing `src` names, for a host that draws pictures but not parts; undefined when there is none
to be had. Art is shipped compiled only; an older name ending `.svg` means the one beside it.

*Internal: not part of the public API.*

```ts
export function compiledArt(src: unknown, read?: ArtRead): ArtDoc | undefined {
```

## `ArtAnimation`

*interface*

An animation a script made; a key of only a time stands for the part's own value (the host works it out).


```ts
export interface ArtAnimation {
```

## `ArtElement`

*class*

A drawing, a container: its children are placed on the drawing's named groups (a child with an `anchor` takes
that group's bounds). On a host that draws art (`abi.art.available`) the host is told of every change. Else, on
a host that shows pictures and reads compiled art (`abi.canvas` and `abi.mudart`), the `.mudart` is drawn on a
canvas. Without either it is a plain stack, the drawing is not shown, and each part, hit and effect is kept and
reported once (`feature art`, reason `not_implemented`).


```ts
export class ArtElement extends Container {
```

### `ArtElement.native`

True when the host draws the art itself.


```ts
readonly native:
```

### `ArtElement.compiled`

True when a compiled drawing is shown on the host's canvas.


```ts
readonly compiled:
```

### `ArtElement.part`

Sets attributes of the named group `ref`: `fill`, `stroke`, `opacity`, `text`, `x`, `y`, `rotate`, `scale`,
`visible`, `width`, `height`; on a compiled drawing also any slot it has, and `ref` may be `tag:<name>` for
every layer with that tag. The call is remembered, so a part set before the element is mounted is applied
at mount.

- `ref`: The group's id in the drawing.
- `attrs`: The attributes to set.
- Returns: This element.
- **Degrades:** Kept and reported once; nothing is drawn.

```ts
part(
```

### `ArtElement.parts`

The attributes set on a group so far (what `part` remembered).


```ts
parts(
```

### `ArtElement.repeat`

Repeats the group `ref` once per row (the group is the template; it is not drawn itself). Each row
carries its key, its value, the attributes of its clone (`self`), attributes of groups inside the clone
(`parts`), and whether a click on it raises a `hit` event.

- `ref`: The template group's id.
- `rows`: `[{key, value, self, parts: [{ref, attrs}], clickable}]`.
- Returns: This element.
- **Degrades:** Reported once; nothing is drawn.

```ts
repeat(
```

### `ArtElement.repeatGroup`

The same as `repeat`, under the name cairn-lua uses.


```ts
repeatGroup(
```

### `ArtElement.hit`

Makes the group `ref` a clickable region with hover feedback and keyboard operation. The handler gets
the `hit` event: `value` is `{ref, key, value, x, y}` with the click's position in the drawing's units.
A second call for the same `ref` replaces the first. A compiled drawing shows no hover feedback.

- `ref`: The group's id.
- `opts`: `hoverFill`, `downScale`, `name` (the accessible name), `key` (the keyboard letter), `value`
  (the key the hit raises).
- `handler`: Called on a hit.
- Returns: A function that removes the region.
- **Degrades:** The handler is kept, `fire` can run it, and `hit` is reported once as not implemented.

```ts
hit(
```

### `ArtElement.fire`

Runs a hit region's handler as if it was clicked: the way a script (or a keyboard fallback on a host
without art) operates a region.

- `ref`: The group's id.
- `extra`: Extra fields of the event value, such as `x` and `y`.

```ts
fire(
```

### `ArtElement.dispose`

Removes the drawing, and stops its effects.


```ts
dispose(
```

### `ArtElement.groupEffect`

Plays a standard effect on the group `ref` (`pulse`, `blink`, ...). Named `groupEffect` because `effect`
plays an effect on the element itself.

- `ref`: The group's id.
- `name`: One of the six standard effects.
- `opts`: `period` in milliseconds.
- Returns: A function that stops the effect.
On a compiled drawing the effect is an animation of the part's opacity.
- **Degrades:** Reported once on a host that draws no art; nothing plays.

```ts
groupEffect(
```

### `ArtElement.setState`

Sets one of a compiled drawing's own states: all its changes at once, over what `part` set, in the order
states were set.

- `name`: The state.
- `on`: False clears it instead.
- Returns: This element.
- **Degrades:** Reported once on a drawing that is not compiled art the host can describe.

```ts
setState(
```

### `ArtElement.clearState`

Clears a state.


```ts
clearState(
```

### `ArtElement.states`

The states that are set, in the order they were set.


```ts
states(
```

### `ArtElement.play`

Runs one of a compiled drawing's own animations from its start; the host runs it. One that does not repeat
stays on its last key until `stop`.

- `id`: The animation.
- Returns: A function that stops it.
- **Degrades:** Reported once where the host cannot animate.

```ts
play(
```

### `ArtElement.stop`

Stops an animation, or with no `id` all of them; what it moved goes back to what it was.

- `id`: The animation.
- Returns: This element.

```ts
stop(
```

### `ArtElement.define`

Makes an animation of the drawing, in the form a compiled file declares them. `play`, `run` and `stop` take
its id; one with the id of a declared animation takes its place. At most 64 per drawing, with the tweens
and effects running, and 256 keys each.

- `spec`: The animation.
- Returns: Its id.
- Throws: {CairnError} `BAD_ART` for what is not one, `LIMIT_EXCEEDED` beyond the limits.
- **Degrades:** Reported once where the host takes no definitions.
```js
a.define({ id: "spin", target: "tag:fan", slot: "rotate", keys: [[0, 0], [800, 360]], loop: true });
```

```ts
define(
```

### `ArtElement.undefine`

Removes an animation made with `define`.


```ts
undefine(
```

### `ArtElement.run`

Runs an animation and says when it is over: `play` as a handle, for `sequence` and `parallel`.


```ts
run(
```

### `ArtElement.target`

A part of the drawing (a group's id, or `tag:<name>`) as something to animate: it takes `animate` and
`effect` as an element does, and `cairn.anim.tween` and `cairn.anim.effect`.

```js
a.target("needle").animate({ rotate: 90 }, { ms: 600, ease: "outBack" });
```

```ts
target(
```

### `ArtElement.show`

Adds the drawing to a container.


```ts
show(
```

### `ArtElement.remove`

With a child, removes that child; with none, removes the drawing itself.


```ts
remove(
```

## `load`

*function*

Loads a drawing.

- `source`: The path of a `.mudart` file in the package, its JSON text, or the decoded object.
- `opts`: `read(path)` (default: the host reads the file), `alt`, `id` and layout hints.
- Returns: The drawing, not yet shown.
- Throws: {CairnError} `BAD_ART` when it cannot be read.
- **Degrades:** Where the client draws no pictures: an empty element, and its changes are reported.
```js
cairn.mudart.load("art/bridge.mudart").show(win);
```

```ts
export function load(source: string | object, opts: Record<string, any> = {}): ArtElement {
```

## `show`

*function*

Loads a drawing, if it is not one already, and adds it to a container.

- `source`: As for `load`, or a loaded drawing.
- `target`: A window, container or slot.
- `opts`: As for `load`.
- Returns: The drawing.

```ts
export function show(source: string | object | ArtElement, target: Container, opts: Record<string, any> = {}): ArtElement {
```

## `mudart`

*const*

The namespace `cairn.mudart`.


```ts
export const mudart = { load, show };
```
