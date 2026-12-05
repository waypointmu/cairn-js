# data

Source: `src/data.ts`.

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

Makes a verb, a command sent as typed input when pressed. See `core.verb`.

- `template`: The command template.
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
