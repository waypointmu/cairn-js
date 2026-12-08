# mud3d

Source: `src/mud3d.ts`.

## `ModelInfo`

*interface*

What the host says a model holds.


```ts
export interface ModelInfo {
```

## `Look`

*interface*

How a ship looks; `false` puts one back to the host's default.


```ts
export interface Look {
```

## `ViewSpec`

*interface*

What `mud3d.view` and `stage.add` take, besides element props and layout hints.


```ts
export interface ViewSpec extends Omit<Look, "size"> {
```

## `View`

*class*

One ship on screen. Make one with `mud3d.view`, or `stage.add`.


```ts
export class View extends Element {
```

### `View.update`

Changes how the ship looks. On a stage `size` is in the stage's units.


```ts
update(
```

### `View.turn`

Turns the ship: `heading` 0 is seen from ahead, 90 from starboard; `elevation` 90 from above.


```ts
turn(
```

### `View.move`

Moves a ship on its stage to (`x`, `y`), its centre. Nothing is drawn again.


```ts
move(
```

### `View.resize`

Sets the ship's width: on a stage in its units, else in screen pixels.


```ts
resize(
```

### `View.destroy`

Removes the ship and lets go of its model.


```ts
destroy(
```

## `StageSpec`

*interface*

What `mud3d.stage` takes, besides element props and layout hints.


```ts
export interface StageSpec {
```

## `Stage`

*class*

A flat space with ships in it. Each ship is a node of its own, so moving one, or panning them all, only places
pictures that are already drawn. Make one with `mud3d.stage`.


```ts
export class Stage extends Container {
```

### `Stage.add`

Puts a ship on the stage: `x` and `y` (its centre) and `size` (its width) in the stage's units.


```ts
add(
```

### `Stage.remove`

Takes a ship off the stage.


```ts
remove(
```

### `Stage.look`

Shows another part of the stage. A change of `width` is a zoom, which changes the ships' size on screen.


```ts
look(
```

### `Stage.pan`

Moves what is shown. No ship is drawn or placed again.


```ts
pan(
```

### `Stage.screen`

Says how wide the stage now is on screen, in pixels.


```ts
screen(
```

### `Stage.destroy`

Removes the stage and every ship on it.


```ts
destroy(
```

## `Model`

*class*

A model a script holds on to, so that it stays loaded while no ship shows it. Make one with `mud3d.model`.


```ts
export class Model {
```

### `Model.hash`

The content's hash, as the host gave it.


```ts
readonly hash:
```

### `Model.info`

What the model holds, as the host read it.


```ts
info(
```

### `Model.release`

Lets go. Safe to call twice.


```ts
release(
```

## `available`

*function*

Whether this host has a 3D renderer.


```ts
export function available(): boolean {
```

## `view`

*function*

A ship to put in any window or container.


```ts
export function view(spec: ViewSpec): View {
```

## `stage`

*function*

A stage for many ships.


```ts
export function stage(spec: StageSpec = {}): Stage {
```

## `model`

*function*

Holds a model, by its path in the package or the file's text.


```ts
export function model(source: string): Model {
```

## `limit`

*function*

Asks the host to limit its cached drawings to `bytes`; nothing (or 0) is no limit, which is the default.


```ts
export function limit(bytes?: number | null): void {
```

## `configure`

*function*

Passes drawing settings to the host: `budget` (ms of drawing a tick) and `interval` (ms between ticks).


```ts
export function configure(opts: { budget?: number; interval?: number }): void {
```

## `stats`

*function*

What this library holds: models loaded and ships on screen.


```ts
export function stats(): { models: number; views: number } {
```

## `release`

*function*

Frees everything: every ship is destroyed and every model let go.


```ts
export function release(): void {
```

## `mud3d`

*const*

The `cairn.mud3d` namespace.


```ts
export const mud3d = { available, view, stage, model, limit, configure, stats, release, View, Stage, Model };
```
