# containers

Source: `src/containers.ts`.

## `Stack`

*function*

A stack: children in a column, or in a row with `dir: "row"`.

- `props`: Layout and style props, plus `dir`.
- `c`: The children.
- Returns: The container.

```ts
export function Stack(props: Record<string, any> = {}, ...c: Child[]): Container {
```

## `Grid`

*function*

A grid: children flow into columns.

- `props`: Layout and style props, plus `cols` (a count, or a template string).
- `c`: The children.
- Returns: The container.

```ts
export function Grid(props: Record<string, any> = {}, ...c: Child[]): Container {
```

## `Split`

*function*

Two children side by side or stacked, with a divider between them.

- `props`: Props, including `dir` (`row` or `column`).
- `a`: The first child.
- `b`: The second child.
- Returns: The container.

```ts
export function Split(props: Record<string, any>, a: Child, b: Child): Container {
```

## `Canvas`

*function*

Pictures at places: `viewBox` and `layers` (`{ key, x, y, w, h, svg | png }`), `hits` and `boxes`; change them with `set`.


```ts
export function Canvas(props: Record<string, any> = {}, ...c: Child[]): Container {
```

## `Tabs`

*function*

Pages of which one is shown at a time.

- `props`: Props.
- `pages`: The pages, in order.
- Returns: The container.

```ts
export function Tabs(props: Record<string, any> = {}, ...pages: Child[]): Container {
```

## `Frame`

*function*

Themed chrome around a screen: LCARS elbows, bands and nav pills, or a plain border.
Strings in top/bottom are templates: {name} reads the frame's vars (bind("vars", ...)).


```ts
export function Frame(props: Record<string, any> = {}, ...c: Child[]): Container {
```
