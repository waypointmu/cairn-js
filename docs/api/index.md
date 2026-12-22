# index

Source: `src/index.ts`.

## `features`

*const*

The feature sets this build claims (GMCP+ section 3.2.11). A set is claimed only when every part
of it is implemented and checked. None is claimed yet.


```ts
export const features: Record<string, string> = {};
```

## `svg`

*const*

```ts
export const svg = layout.svg;
```
