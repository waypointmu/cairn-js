# anim

Source: `src/anim.ts`.

## `EFFECTS`

*const*

The six standard effects a theme may name (section 3.2.17, theme kinds).


```ts
export const EFFECTS = ["sweep", "pulse", "blink", "scan", "shimmer", "flicker"] as const;
```

## `TweenOptions`

*interface*

Options for a tween.


```ts
export interface TweenOptions {
```

## `EffectOptions`

*interface*

Options for a standard effect.


```ts
export interface EffectOptions {
```

## `ArtTargetLike`

*interface*

A part of a compiled drawing (`art.target(ref)`): the drawing moves it. @internal


```ts
export interface ArtTargetLike {
```

## `Tweenable`

*interface*

An element that can take a tween: a node, or an anchored group.


```ts
export interface Tweenable {
```

## `AnimHandle`

*class*

A running animation. Degraded animations are already done when returned.

```js
const h = el.animate({ opacity: 0 }, { ms: 300 });
h.onDone(() => el.dispose());
```

```ts
export class AnimHandle {
```

### `AnimHandle.done`

True once the animation has finished or been stopped.


```ts
done =
```

### `AnimHandle.kind`

The kind of animation: `"tween"`, `"effect"`, `"sequence"` or `"parallel"`.


```ts
readonly kind:
```

### `AnimHandle.onDone`

Calls `fn` once the animation finishes or stops. If it already has, `fn` is called now.

- `fn`: The listener.
- Returns: This handle, for chaining.

```ts
onDone(
```

### `AnimHandle.stop`

Stops the animation. With `finish`, it jumps to its end state first.

- `opts`: `finish: true` to jump to the end state.

```ts
stop(
```

### `AnimHandle.pause`

Pauses a running animation. A host that cannot pause degrades to a no-op.


```ts
pause(
```

### `AnimHandle.resume`

Resumes a paused animation.


```ts
resume(
```

## `reducedMotion`

*function*

Whether the player asks for less motion. The host reports it in its window-manager info
(`reducedMotion`); a host that does not report it gives false.

- Returns: True when transitions and effects should not animate.
```js
if (cairn.reducedMotion()) { ... }
```

```ts
export function reducedMotion(): boolean {
```

## `tween`

*function*

Animates the properties of a node from their current values to `to`. The renderer steps the
animation; no script runs per frame.

- `target`: The node to animate.
- `to`: The property values to reach, by name.
- `opts`: Timing and easing.
- Returns: The handle.
- Throws: {CairnError} `UNKNOWN_EASING` or `LIMIT_EXCEEDED`.
```js
anim.tween(el, { y: 410 }, { ms: 350, ease: "outBack" });
```

```ts
export function tween(target: Tweenable, to: Record<string, unknown>, opts: TweenOptions = {}): AnimHandle {
```

## `effect`

*function*

Plays one of the six standard effects on a node until it is stopped, or for `ms`.

- `target`: The node.
- `name`: One of {@link EFFECTS}.
- `opts`: The period, the total time and a done listener.
- Returns: The handle.
- Throws: {CairnError} `UNKNOWN_EFFECT` for a name outside the standard six.

```ts
export function effect(target: Tweenable, name: string, opts: EffectOptions = {}): AnimHandle {
```

## `AnimStep`

*type*

A step of `sequence` or `parallel`: a handle, or a function that starts something and returns its handle.


```ts
export type AnimStep = AnimHandle | (() => AnimHandle | void);
```

## `sequence`

*function*

Returns a handle that finishes when every given step has finished, one after another in
the order given. A step that is a function is called when its turn comes. Stopping the sequence stops the
step that runs and starts no more.

- `steps`: The handles or functions, in order.
- Returns: The combined handle.

```ts
export function sequence(...steps: AnimStep[]): AnimHandle {
```

## `parallel`

*function*

Returns a handle that finishes when every given handle has finished. Stopping it stops them all.

- `steps`: The handles, or functions that start something and return its handle.
- Returns: The combined handle.

```ts
export function parallel(...steps: AnimStep[]): AnimHandle {
```

## `play`

*function*

Runs one of a compiled drawing's animations, declared or defined, as a handle: the same as `art.run(id, opts)`.

- `art`: The drawing.
- `id`: The animation.
- `opts`: `onDone`.
- Returns: Done when it has played through; one that repeats is done when stopped.

```ts
export function play(art: { _run(id: string, h: AnimHandle): void }, id: string, opts: { onDone?: (h: AnimHandle) => void } = {}): AnimHandle {
```

## `ease`

*function*

Evaluates an easing curve.

- `name`: An easing name from the vocabulary.
- `t`: Progress from 0 to 1.
- Returns: The eased value.
- Throws: {CairnError} `UNKNOWN_EASING`.

```ts
export function ease(name: string, t: number): number {
```

## `stop`

*function*

Stops an animation. With `finish`, it jumps to its end state first.

- `handle`: The handle.
- `opts`: `finish: true` to jump to the end state.

```ts
export function stop(handle: AnimHandle, opts: { finish?: boolean } = {}): void {
```

## `pause`

*function*

Pauses an animation. A host that cannot pause degrades to a no-op.

- `handle`: The handle.

```ts
export function pause(handle: AnimHandle): void {
```

## `resume`

*function*

Resumes a paused animation.

- `handle`: The handle.

```ts
export function resume(handle: AnimHandle): void {
```

## `anim`

*const*

Animation as a namespace: `cairn.anim.tween(...)`, the same names in JavaScript and Lua.


```ts
export const anim = { tween, effect, play, sequence, parallel, ease, stop, pause, resume, EFFECTS };
```
