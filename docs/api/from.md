# from

Source: `src/from.ts`.

## `factories`

*const*



*Internal: not part of the public API.*

```ts
export const factories: Record<string, (p: any, ...c: Child[]) => Element> = {
```

## `from`

*function*

Builds objects from a plain object tree ({ window: {...}, children: [...] }) and returns the root.


```ts
export function from(spec: any): Element | Window {
```
