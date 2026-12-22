# core

Source: `src/core.ts`.

## `pending`

*const*



*Internal: not part of the public API.*

```ts
export const pending = new Map<string, any[]>();
```

## `scheduled`

*let*



*Internal: not part of the public API.*

```ts
export let scheduled = false;
```

## `queue`

*function*



*Internal: not part of the public API.*

```ts
export function queue(tree: string, ...ps: any[]): void {
```

## `batch`

*function*

Runs fn and sends the changes it queues as one patch per tree when the outermost batch ends (the
twin of cairn-lua's `cairn.batch`; batches nest). A throw still sends what was queued.

- `fn`: The changes to make.
```js
cairn.batch(() => { label.text = "a"; gauge.value = 3; });
```

```ts
export function batch(fn: () => void): void {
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

Makes a verb, a command sent as typed input when pressed.

- `template`: The command template, with `{name}` placeholders.
- `args`: Values for the placeholders.
- Returns: The verb.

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

An event from a node: its tree and node ids, the event name, and its value.


```ts
export interface UIEvent {
```

## `Handler`

*type*



*Internal: not part of the public API.*

```ts
export type Handler = (e: any) => void;
```

## `Off`

*type*

Removes a listener. Returned by `on` methods.


```ts
export type Off = () => void;
```

## `uiToApi`

*const*



*Internal: not part of the public API.*

```ts
export const uiToApi: Record<string, string> = { click: "click", pick: "pick", select: "select", change: "change", submit: "submit", toggle: "toggle", resize: "resize", key: "key", link: "link" };
```

## `apiToUi`

*const*



*Internal: not part of the public API.*

```ts
export const apiToUi: Record<string, string> = { press: "click" };
```

## `dispatcherId`

*let*



*Internal: not part of the public API.*

```ts
export let dispatcherId: string | null = null;
```

## `dispatcher`

*function*



*Internal: not part of the public API.*

```ts
export function dispatcher(): string {
```

## `catalogue`

*let*



*Internal: not part of the public API.*

```ts
export let catalogue: Record<string, string[]> | null = null;
```

## `eventsOf`

*function*



*Internal: not part of the public API.*

```ts
export function eventsOf(widget: string): string[] {
```

## `byNode`

*const*



*Internal: not part of the public API.*

```ts
export const byNode = new Map<string, Element>(); // "tree|node" -> element
```

## `registry`

*const*



*Internal: not part of the public API.*

```ts
export const registry = new Map<string, Element>(); // user and generated ids -> element (this package only)
```

## `onUIEvent`

*function*



*Internal: not part of the public API.*

```ts
export function onUIEvent(e: { tree: string; node: string; name: string; value: unknown }): void {
```

## `dispatchEvent`

*function*



*Internal: not part of the public API.*

```ts
export function dispatchEvent(start: Element | null, evt: UIEvent): void {
```

## `hooks`

*const*

Filled in by the modules that own these: label by widgets, wm by wm.


```ts
export const hooks: { label: any; wm: any } = { label: null, wm: null };
```
