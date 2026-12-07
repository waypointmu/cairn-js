# fit

Source: `src/fit.ts`.

## `strict`

*const*

True on a host that refuses what it does not know. @internal


```ts
export const strict = (): boolean => Boolean((abi as any).strictProps);
```

## `Fitted`

*interface*

What an element's reports and mappings need of it. @internal


```ts
export interface Fitted {
```

## `noteOf`

*function*

Reports one thing of an element under a stable code. @internal


```ts
export function noteOf(code: string, el: any, what: string): void {
```

## `fitProp`

*function*

What to send for a prop being set: `[prop, value]`, or undefined for nothing. A colour a widget has no prop for
goes into its style.

*Internal: not part of the public API.*

```ts
export function fitProp(el: Fitted, prop: string, value: any): [string, any] | undefined {
```

## `fitBind`

*function*

The prop to bind, or undefined when the widget has none it can be bound to. @internal


```ts
export function fitBind(el: Fitted, prop: string): string | undefined {
```

## `fitHint`

*function*

A layout hint as the host reads it, or undefined. @internal


```ts
export function fitHint(el: Fitted, key: string, value: any): any {
```

## `fitNode`

*function*

Fits a node about to be sent: what the host requires is filled in, and actions on events the widget does not
have are left out.

*Internal: not part of the public API.*

```ts
export function fitNode(el: Fitted, n: any, events: string[]): any {
```
