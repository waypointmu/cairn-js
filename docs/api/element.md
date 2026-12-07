# element

Source: `src/element.ts`.

## `STATES`

*const*

The element states of GMCP+ section 3.2.17.


```ts
export const STATES = ["hover", "down", "focus", "selected"] as const;
```

## `Length`

*type*



*Internal: not part of the public API.*

```ts
export type Length = number | string;
```

## `Size`

*interface*



*Internal: not part of the public API.*

```ts
export interface Size {
```

## `len`

*function*



*Internal: not part of the public API.*

```ts
export function len(v: Length | undefined): string | undefined {
```

## `layoutKeys`

*const*



*Internal: not part of the public API.*

```ts
export const layoutKeys = ["size", "min", "max", "grow", "gap", "pad", "overflow", "collapse", "order"];
```

## `seq`

*let*



*Internal: not part of the public API.*

```ts
export let seq = 0;
```

## `nextSeq`

*function*

The next number in the shared id sequence.


```ts
export function nextSeq(): number {
```

## `Element`

*class*

The shared base of everything inside a window.


```ts
export class Element {
```

### `Element.id`

The node's identifier. Unique within its tree.


```ts
readonly id:
```

### `Element.kind`

The element kind the host draws, such as `label` or `gauge`.


```ts
readonly kind:
```

### `Element.widget`

The catalogue widget the kind renders as.


```ts
readonly widget:
```

### `Element.parent`

The container this node is in, or null at the top.


```ts
parent:
```

### `Element.set`

Sets several properties in one patch. (Typed `any` so a slider, joystick and lights can set a value.)


```ts
set(
```

### `Element.bind`

Binds a property to live data ("gmcp:Char.Vitals.hp", "data:ops.target", "var:x", "cmcp:...")
or a computed value; it is evaluated natively whenever the data changes.


```ts
bind(
```

### `Element.unbind`

Removes a binding from a property.

- `prop`: The property name.
- Returns: This node.

```ts
unbind(
```

### `Element.on`

Listens to an event (chainable); events bubble from the element through its containers to the
window and the WindowManager. off(ev, fn) removes the listener.


```ts
on(
```

### `Element.off`

Removes an event listener.

- `ev`: The event name.
- `fn`: The listener to remove.
- Returns: This node.

```ts
off(
```

### `Element.state`

Sets the property overrides for one state of this element (GMCP+ section 3.2.17). On a host that
draws states (`abi.el.setState` is present), the host applies them. Otherwise hover is emulated: the
overrides are applied on hover and the previous values are restored on leave, through the same
setter as `el.<prop>`. `down`, `focus` and `selected` have no effect without host support.

- `name`: One of `hover`, `down`, `focus`, `selected`.
- `props`: The property values the state sets, by name.
- Returns: This node.
- Throws: {CairnError} `UNKNOWN_STATE` for another name.
```js
btn.state("hover", { style: { fill: "accent" } });
```

```ts
state(
```

### `Element.variants`

Per-display adaptations: { tui: {...}, reader: {...}, narrow: {...}, gui: {...} }, chosen by the engine.


```ts
variants(
```

### `Element.animate`

Animates properties of this node from their current values to the given ones (GMCP+
section 3.2.17). The renderer steps it; no script runs per frame.

The legacy form `animate(prop, value, ms, ease)` is kept for one cairn version.

- `to`: The property values to reach, by name.
- `opts`: Timing and easing (see {@link TweenOptions}).
- Returns: The handle.
- Throws: {CairnError} `UNKNOWN_EASING` or `LIMIT_EXCEEDED`.
```js
el.animate({ opacity: 0 }, { ms: 300, ease: "outCubic" });
```

```ts
animate(
```

### `Element.effect`

Plays a standard effect on this node (GMCP+ section 3.2.17).

- `name`: One of the six standard effects.
- `opts`: The period, the total time and a done listener.
- Returns: The handle.
- Throws: {CairnError} `UNKNOWN_EFFECT`.
```js
el.effect("pulse", { period: 1000 });
```

```ts
effect(
```

### `Element.dispose`

Unmounts and frees the element.


```ts
dispose(
```

## `accessors`

*function*

Defines get/set accessors that read and patch props.


```ts
export function accessors(cls: any, names: string[]): void {
```

## `Child`

*type*



*Internal: not part of the public API.*

```ts
export type Child = Element | string | null | undefined | false;
```

## `toElement`

*function*



*Internal: not part of the public API.*

```ts
export function toElement(c: Child): Element | null {
```

## `Container`

*class*

A container of elements.


```ts
export class Container extends Element {
```

### `Container.children`

The child nodes, in order.


```ts
readonly children:
```

### `Container.add`

Adds children at the end.

- `cs`: The children.
- Returns: This container.

```ts
add(
```

### `Container.insert`

Inserts a child at a position.

- `index`: The position; -1 for the end.
- `c`: The child.
- Returns: This container.

```ts
insert(
```

### `Container.remove`

Removes a child.

- `c`: The child.
- Returns: This container.

```ts
remove(
```

### `Container.clear`

Removes every child.

- Returns: This container.

```ts
clear(
```
