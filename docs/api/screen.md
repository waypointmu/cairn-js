# screen

Source: `src/screen.ts`.

## `Screen`

*class*

A named arrangement, like a space: an optional frame and a tiling root.


```ts
export class Screen {
```

### `Screen.frame`

The screen's frame: themed chrome around its panels, or null.


```ts
get frame(
```

### `Screen.frame`

Sets the screen's frame.

- `f`: The frame, or null to remove it.

```ts
set frame(
```

### `Screen.tile`

Sets the tiling root: windows in a row or a column (the console may be one of them).


```ts
tile(
```

### `Screen.windows`

The windows on this screen, in order.


```ts
get windows(
```

### `Screen.dispose`

Clears the screen's frame. The windows on the screen are not closed: close each with its
`Window.close()`.


```ts
dispose(
```
