# element

Source: `src/element.ts`.

## `Length`

*type*

```ts
export type Length = number | string;
```

## `Size`

*interface*

```ts
export interface Size {
```

## `len`

*function*

```ts
export function len(v: Length | undefined): string | undefined {
```

## `layoutKeys`

*const*

```ts
export const layoutKeys = ["size", "min", "max", "grow", "gap", "pad", "overflow", "collapse", "order"];
```

## `seq`

*let*

```ts
export let seq = 0;
```

## `nextSeq`

*function*

The next number in the shared id sequence.

```ts
export function nextSeq(): number {
```

## `Element`

*class*

The shared base of everything inside a window.

```ts
export class Element {
```

## `accessors`

*function*

Defines get/set accessors that read and patch props.

```ts
export function accessors(cls: any, names: string[]): void {
```

## `Child`

*type*

```ts
export type Child = Element | string | null | undefined | false;
```

## `toElement`

*function*

```ts
export function toElement(c: Child): Element | null {
```

## `Container`

*class*

A container of elements.

```ts
export class Container extends Element {
```
