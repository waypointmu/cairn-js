# window

Source: `src/window.ts`.

## `Surface`

*type*

```ts
export type Surface = "tile" | "dock" | "float" | "tab" | "overlay" | "fullscreen" | "window";
```

## `WindowOptions`

*interface*

```ts
export interface WindowOptions {
```

## `specOf`

*function*

```ts
export function specOf(o: WindowOptions): any {
```

## `Window`

*class*

A window: a container with a surface, z-order and focus, managed by the WindowManager.

```ts
export class Window extends Container {
```

## `windows`

*const*

```ts
export const windows = new Map<string, Window>();
```
