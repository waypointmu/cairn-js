# theme

Source: `src/theme.ts`.

## `ThemeSpec`

*interface*

The description of a theme: its name, roles, fonts, shapes, sounds and states.


```ts
export interface ThemeSpec {
```

## `Theme`

*class*

A theme: role colours, fonts, shapes, sounds and named states ("normal", "red").


```ts
export class Theme {
```

### `Theme.roles`

The theme's colour roles, such as `p` and `bg`.


```ts
get roles(
```

### `Theme.fonts`

The theme's fonts, by role.


```ts
get fonts(
```

### `Theme.shapes`

The theme's named shapes.


```ts
get shapes(
```

### `Theme.sounds`

The theme's sound cues, by event.


```ts
get sounds(
```

### `Theme.states`

The theme's named states, such as `normal` and `red`.


```ts
get states(
```

### `Theme.state`

The world's theme state; setting it swaps the palette everywhere at once (red alert).


```ts
get state(
```

### `Theme.state`

Sets the world's theme state, which swaps the palette everywhere at once.

- `s`: The state name, such as `red`.

```ts
set state(
```

### `Theme.extend`

A new theme with parts of this one replaced.


```ts
extend(
```

## `themes`

*const*

The built-in themes, and `register` to add one.


```ts
export const themes = {
```
