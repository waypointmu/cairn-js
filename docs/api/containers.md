# containers

Source: `src/containers.ts`.

## `Stack`

*function*

```ts
export function Stack(props: Record<string, any> = {}, ...c: Child[]): Container {
```

## `Grid`

*function*

```ts
export function Grid(props: Record<string, any> = {}, ...c: Child[]): Container {
```

## `Split`

*function*

```ts
export function Split(props: Record<string, any>, a: Child, b: Child): Container {
```

## `Tabs`

*function*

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
