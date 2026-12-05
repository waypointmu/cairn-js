# core

Source: `src/core.ts`.

## `pending`

*const*

```ts
export const pending = new Map<string, any[]>();
```

## `scheduled`

*let*

```ts
export let scheduled = false;
```

## `queue`

*function*

```ts
export function queue(tree: string, ...ps: any[]): void {
```

## `flush`

*function*

Sends every queued patch now, one batch per tree.

```ts
export function flush(): void {
```

## `Computed`

*class*

A computed value: an expression evaluated natively (never JavaScript).

```ts
export class Computed {
```

## `computed`

*function*

computed("hp / maxhp * 100", { hp: "gmcp:Char.Vitals.hp", maxhp: "gmcp:Char.Vitals.maxhp" }). Names
without a source resolve to the element's own props and the vars of its frame or ancestors.

```ts
export function computed(expr: string, vars?: Record<string, string>): Computed {
```

## `Verb`

*class*

A verb: a command sent as player input when pressed. {name} reads args at the moment of the press.

```ts
export class Verb {
```

## `verb`

*function*

```ts
export function verb(template: string, args?: Record<string, unknown>): Verb {
```

## `data`

*const*

Package data, bound with "data:" sources.

```ts
export const data = {
```

## `UIEvent`

*interface*

```ts
export interface UIEvent {
```

## `Handler`

*type*

```ts
export type Handler = (e: any) => void;
```

## `Off`

*type*

```ts
export type Off = () => void;
```

## `uiToApi`

*const*

```ts
export const uiToApi: Record<string, string> = { click: "press", pick: "pick", select: "select", change: "change", submit: "submit", toggle: "toggle", resize: "resize", key: "key", link: "link" };
```

## `apiToUi`

*const*

```ts
export const apiToUi: Record<string, string> = { press: "click" };
```

## `dispatcherId`

*let*

```ts
export let dispatcherId: string | null = null;
```

## `dispatcher`

*function*

```ts
export function dispatcher(): string {
```

## `catalogue`

*let*

```ts
export let catalogue: Record<string, string[]> | null = null;
```

## `eventsOf`

*function*

```ts
export function eventsOf(widget: string): string[] {
```

## `byNode`

*const*

```ts
export const byNode = new Map<string, Element>(); // "tree|node" -> element
```

## `registry`

*const*

```ts
export const registry = new Map<string, Element>(); // user and generated ids -> element (this package only)
```

## `onUIEvent`

*function*

```ts
export function onUIEvent(e: { tree: string; node: string; name: string; value: unknown }): void {
```

## `hooks`

*const*

Filled in by the modules that own these: label by widgets, wm by wm.

```ts
export const hooks: { label: any; wm: any } = { label: null, wm: null };
```
