# template

Source: `src/template.ts`.

## `TemplateValue`

*interface*

A filtered binding or a template of the compiled form. @internal


```ts
export interface TemplateValue {
```

## `BASE_FUNCTIONS`

*const*

The functions of the expression language every host has (waypointmu/ui/expr.go). @internal


```ts
export const BASE_FUNCTIONS = ["min", "max", "round", "floor", "ceil", "abs", "pct", "str", "upper", "lower", "len"];
```

## `isTemplate`

*const*

True for a value that is a filtered binding or a template. @internal


```ts
export const isTemplate = (v: any): boolean =>
```

## `valueText`

*function*

The text of a data value, as the reference prints it: integers without a decimal point, true and false,
arrays joined with ", ", objects as JSON with sorted keys, a missing value as "".

*Internal: not part of the public API.*

```ts
export function valueText(v: unknown): string {
```

## `siFormat`

*function*

The reference's SI format: scale by 1000 up to P, one decimal with a trailing ".0" dropped, then
`value prefix+unit`: 6.4e9 with "W" is "6.4 GW", 150 is "150 W".

*Internal: not part of the public API.*

```ts
export function siFormat(x: number, unit: string): string {
```

## `applyFilter`

*function*

Applies one filter to a value's text.

- `f`: The filter.
- `v`: The text so far.
- `present`: False when the bound value was missing.
- Returns: The new text.
*Internal: not part of the public API.*

```ts
export function applyFilter(f: string, v: string, present: boolean): string {
```

## `filtered`

*function*

Applies filters to a value that was read: its text, then each filter in order.

*Internal: not part of the public API.*

```ts
export function filtered(raw: unknown, filters: string[] = []): string {
```

## `render`

*function*

Evaluates a filtered binding or a template in script.

- `v`: The compiled value.
- `read`: Reads `(pkg, path)` from the data; undefined when missing.
- Returns: The text.
*Internal: not part of the public API.*

```ts
export function render(v: TemplateValue, read: (pkg: string, path: string) => unknown): string {
```

## `nativeExpr`

*function*

Builds the native expression of a filtered binding or a template, or null when it needs a function the host's
expression language does not have (the caller then evaluates in script).

| filter | expression, with `E` the value so far |
|---|---|
| `upper`, `lower` | `upper(E)`, `lower(E)` |
| `%d` | `fmt(E, 0)`; without `fmt`, `str(round(E))` |
| `%.Nf` | `fmt(E, N)` (needs `fmt`) |
| `si:U` | `si(E, 'U')` (needs `si`) |
| `default:T` | `(E == null \|\| E == '' ? 'T' : E)` |

A template joins quoted literals and filtered operands with `+`, starting with `'' +` when it begins with a
binding so that two numbers are never added. Each distinct binding is one var `v1`, `v2`, ... .

- `v`: The compiled value.
- `funcs`: The functions the host's expression language has.
- `source`: Turns `(pkg, path)` into a binding source (`gmcp:...` or `data:...`).
- Returns: `{expr, vars}` for `computed`, or null.
*Internal: not part of the public API.*

```ts
export function nativeExpr(v: TemplateValue, funcs: string[], source: (pkg: string, path: string) => string): { expr: string; vars: Record<string, string> } | null {
```
