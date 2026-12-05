# ease

Source: `src/ease.ts`.

## `EaseFn`

*type*

An easing curve: maps progress t from 0 to 1 to an eased value.


```ts
export type EaseFn = (t: number) => number;
```

## `EASINGS`

*const*

Every named easing in the version-1 vocabulary, mapped to its curve.


```ts
export const EASINGS: Record<string, EaseFn> = { linear: (t) => t, smooth: (t) => t * t * (3 - 2 * t) };
```

## `DEFAULT_EASE`

*const*

The default easing (section 3.2.17).


```ts
export const DEFAULT_EASE = "outCubic";
```

## `easeFn`

*function*

Returns the curve for a name, or throws. Accepts the names of {@link EASINGS} plus
`steps(n)` (n from 1 to 100) and `cubic(x1,y1,x2,y2)`.

- `name`: An easing name.
- Returns: The curve.
- Throws: {CairnError} `UNKNOWN_EASING` for a name outside the vocabulary.

```ts
export function easeFn(name: string | undefined): EaseFn {
```
