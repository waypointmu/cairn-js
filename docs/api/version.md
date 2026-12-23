# version

Source: `src/version.ts`.

## `version`

*const*

The cairn version of this build (semver). It changes with the library.


```ts
export const version = "0.9.10";
```

## `abiVersion`

*const*

The host ABI version this library needs (an integer). It changes when any entry of the ABI
changes shape; see docs/abi.md. The host's `abi.version` must equal it, or the library does not load.


```ts
export const abiVersion = 18;
```

## `requiresEngine`

*const*

The engine a host must be at least, as the library record states it (manifest.json).


```ts
export const requiresEngine = ">=0.1.0-beta9";
```
