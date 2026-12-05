# wm

Source: `src/wm.ts`.

## `screens`

*const*



*Internal: not part of the public API.*

```ts
export const screens = new Map<string, Screen>();
```

## `WindowManager`

*class*

One per world, shared by every display.


```ts
export class WindowManager {
```

### `WindowManager.console`

The game text: always present, never removable.


```ts
get console(
```

### `WindowManager.theme`

The current theme.


```ts
get theme(
```

### `WindowManager.setTheme`

Makes a theme current.

- `t`: The theme, or its name.

```ts
setTheme(
```

### `WindowManager.screen`

Creates or returns a screen; build runs once, when it is created.


```ts
screen(
```

### `WindowManager.show`

Switches the visible screen (for one display, or all).


```ts
show(
```

### `WindowManager.current`

The current screen.


```ts
get current(
```

### `WindowManager.window`

Opens a window on the current screen.


```ts
window(
```

### `WindowManager.heads`

The display heads, each with its size.


```ts
get heads(
```

### `WindowManager.on`

WM events (screen, focus, theme, head) and element events that bubbled up.


```ts
on(
```

### `WindowManager.batch`

Runs fn and sends its changes as one batch now (every handler already is one).


```ts
batch(
```

## `wm`

*const*

The window manager: one per world, shared by every display.


```ts
export const wm = new WindowManager();
```
