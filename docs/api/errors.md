# errors

Source: `src/errors.ts`.

## `CairnError`

*class*

An error raised by cairn, with a stable `code` a package can test for.

```js
try { cairn.ease("nope", 0.5); } catch (e) { if (e.code === "UNKNOWN_EASING") { ... } }
```

```ts
export class CairnError extends Error {
```

### `CairnError.code`

A stable machine-readable code, such as `"UNKNOWN_EASING"` or `"UNSUPPORTED"`.


```ts
readonly code:
```

### `CairnError.reason`

The reason name from GMCP+ section 3.3.11 (Appendix D of the protocol), or null. Set on
`ABI_MISMATCH`, whose reason is `abi_mismatch`.


```ts
readonly reason:
```

## `CairnUnsupported`

*class*

Raised by a raising stub: a call that returns a value or changes state a package reads back,
on a host that does not implement it. The package may catch it. See GMCP+ section 3.2.10.

```js
try { value = host.thing(); } catch (e) { if (e.code === "UNSUPPORTED") { value = null; } }
```

```ts
export class CairnUnsupported extends CairnError {
```

### `CairnUnsupported.cairnName`

The cairn name that is not supported, such as `"anim.progress"`. Also the error's `name`.


```ts
readonly cairnName:
```

### `CairnUnsupported.feature`

The feature set the name belongs to, such as `"animation"` (section 3.2.11).


```ts
readonly feature:
```
