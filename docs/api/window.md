# window

Source: `src/window.ts`.

## `Surface`

*type*



*Internal: not part of the public API.*

```ts
export type Surface = "tile" | "dock" | "float" | "tab" | "overlay" | "fullscreen" | "window";
```

## `WindowOptions`

*interface*



*Internal: not part of the public API.*

```ts
export interface WindowOptions {
```

## `specOf`

*function*



*Internal: not part of the public API.*

```ts
export function specOf(o: WindowOptions): any {
```

## `Window`

*class*

A window: a container with a surface, z-order and focus, managed by the WindowManager.


```ts
export class Window extends Container {
```

### `Window.windowId`

The window's id in the window manager.


```ts
windowId:
```

### `Window.title`

Sets the window's title.

- `t`: The title.
- Returns: This window.

```ts
get title(
```

### `Window.title`

Sets the window's title.

- `t`: The title.

```ts
set title(
```

### `Window.surface`

Sets or gets the window's surface (tile, dock, float, tab, overlay, fullscreen or window).

- `s`: The surface, when setting.
- Returns: This window when setting.

```ts
get surface(
```

### `Window.surface`

Sets the window's surface.

- `s`: The surface: tile, dock, float, tab, overlay, fullscreen or window.

```ts
set surface(
```

### `Window.z`

The window's stacking order.


```ts
get z(
```

### `Window.minimise`

Minimises the window.

- Returns: This window.

```ts
minimise(
```

### `Window.restore`

Restores a minimised or maximised window.

- Returns: This window.

```ts
restore(
```

### `Window.maximise`

Maximises the window.

- Returns: This window.

```ts
maximise(
```

### `Window.raise`

Raises the window above the others.

- Returns: This window.

```ts
raise(
```

### `Window.focus`

Gives the window the focus on a head.

- `head`: The head, optional.
- Returns: This window.

```ts
focus(
```

### `Window.dockTo`

Docks the window to an edge of its screen.

- `edge`: `left`, `right`, `top` or `bottom`.
- Returns: This window.

```ts
dockTo(
```

### `Window.float`

Floats the window at a position.

- `at`: The position: `{x, y}`, or null to float where it is.
- Returns: This window.

```ts
float(
```

### `Window.tabWith`

Puts the window in a tab group with another window.

- `other`: The other window.
- Returns: This window.

```ts
tabWith(
```

### `Window.close`

Closes the window.


```ts
close(
```

### `Window.variants`

Window variants change its surface, dock or size per display.


```ts
variants(
```

## `windows`

*const*



*Internal: not part of the public API.*

```ts
export const windows = new Map<string, Window>();
```
