# services

Source: `src/services.ts`.

## `log`

*function*

Writes a line to the client's log.

- `level`: `"info"`, `"warn"` (or `"warning"`) or `"error"`.
- `text`: The line.
```js
cairn.log("warn", "no exits in this room");
```

```ts
export function log(level: string, text: string): void {
```

## `timer`

*const*

The client's timers, in milliseconds.


```ts
export const timer = {
```

## `Abilities`

*interface*

What a client can do (a key of `client.info().abilities`).


```ts
export interface Abilities {
```

## `ClientInfo`

*interface*

What `client.info()` returns.


```ts
export interface ClientInfo {
```

## `client`

*const*

The client this script runs in. Ask about abilities in preference to names.
A JavaScript package runs in the engine's own sandbox, so `load` and `contain` are false here.


```ts
export const client = {
```

## `fs`

*const*

Files of the package, in the folder the client keeps for it. Paths use `/`. Every call returns a Promise
(cairn-lua's `cairn.fs` returns values, as the Lua host's calls wait).


```ts
export const fs = {
```

## `store`

*const*

The package's key/value store (`wpmu.store.kv`). Values are JSON-able. Every call returns a Promise.

```js
await cairn.store.set("settings", { wide: true });
const s = await cairn.store.get("settings");
```

```ts
export const store = {
```

## `TriggerEvent`

*interface*

The event given to a trigger's function.


```ts
export interface TriggerEvent { line: string; groups: string[] | null; named: Record<string, string> | null; all?: string[][]; open?: true }
```

## `TriggerSpec`

*interface*

A trigger, as `wpmu.triggers.add` takes it.


```ts
export interface TriggerSpec {
```

## `triggers`

*const*

Triggers and aliases on the game's lines and the player's typed lines (`wpmu.triggers`). The spec is the host's.

```js
const h = cairn.triggers.add({ pattern: "^You are hungry", style: "regex", fn: () => cairn.log("info", "hungry") });
cairn.triggers.remove(h);
```

```ts
export const triggers = {
```

## `line`

*const*

The line a trigger is handling now (valid only inside a trigger's function).


```ts
export const line = {
```

## `game`

*const*

The game connection: its text, the player's input, and sending. One host subscription serves every listener of an
event, so listeners run in the order they were added and the last `off` leaves nothing behind in the client.
`line` and `prompt` call `fn(text)`; `connect` and `disconnect` call `fn()`; `input` calls `fn(text)` and a string
returned is sent in its place. The host cannot drop a typed line, so `false` leaves it as it is (cairn-lua can drop).


```ts
export const game = {
```

## `command`

*const*

Commands the player can type, handled by the client and not sent to the game.


```ts
export const command = {
```

## `session`

*const*

The game session of this world (`wpmu.session`).


```ts
export const session = {
```

## `sessions`

*const*

Sessions of other worlds (`wpmu.sessions`), for client-level extensions.


```ts
export const sessions = {
```

## `gmcp`

*const*

GMCP: what the game has sent (`wpmu.gmcp`). `on(name, fn)` listens to a package or path; `get(path)` reads the
current value; `supports.add(entry)` asks the game to send a package (it needs the permission).


```ts
export const gmcp = {
```

## `msdp`

*const*

MSDP: the variables the game reports (`wpmu.msdp`; the permission `gmcp:MSDP`).


```ts
export const msdp = {
```

## `pkg`

*const*

The package's own settings window (`wpmu.pkg.settings`).


```ts
export const pkg = {
```

## `events`

*const*

The client's event bus (`wpmu.events`): `world.opened`, `world.connected` and the rest the host names.


```ts
export const events = {
```

## `perm`

*const*

Permissions (`wpmu.perm`).


```ts
export const perm = {
```

## `worlds`

*const*

The player's worlds (`wpmu.worlds`) and what GMCP+ presents in one (`wpmu.world.gplus`).


```ts
export const worlds = {
```

## `screens`

*const*

Pages the client shows for a package (`wpmu.screen`), such as the layouts window.


```ts
export const screens = {
```

## `bar`

*const*

The bar of buttons above the input line (`wpmu.ui.bar`; the permission `ui:bar`).


```ts
export const bar = {
```

## `menu`

*const*

A section of the client's menu (`wpmu.ui.menu.section`; the permission `ui:client`).

Sections also take `order`, `group`, `heading` (the only label a block gets) and `icon` (the brand launcher's From packages); `cairn.menu.section.remove(id)` removes one. `cairn.chrome.commands.set({id, items, hide})` / `.remove(id)` register toolbar, menu and palette commands (`wpmu.ui.commands`, `ui:client`); `cairn.chrome.info()` returns `{platform, titleBar, menuStyle, widthClass, launcher}` (no permission).

Tiers: `ui:client` lets a package add and remove its own items (its block sorts after the built-in blocks); `ui:chrome.arrange` also allows an `order` below 100 and `hide` on `chrome.commands.set`; packages signed for waypointmu/* can additionally `replaces` a built-in command. A call beyond the package's tier raises a permission error. See the engine's docs/guide/abi/chrome.md.


```ts
export const menu = {
```

## `arrangement`

*const*

The arrangement of panels and widgets of a world (`wpmu.ui.arrangement`; the permission `ui:arrangement`).


```ts
export const arrangement = {
```

## `exec`

*const*

Programs the player allowed (`wpmu.exec`).


```ts
export const exec = {
```

## `dialog`

*const*

The system's file panels (`wpmu.dialog`).


```ts
export const dialog = {
```

## `raw`

*function*

The engine's raw window-manager and map-view primitives (`wpmu.ui._raw`: `wm`, `mapview`, `callback`, ...), for a package
that draws with them directly. They belong to the engine and may change; a package names them through this one call.


```ts
export function raw(): any {
```

## `target`

*function*

`ui.target(address)`: the one way to put an item on screen. The result is the host's handle (`put`, `remove`, `list`, `need`).


```ts
export function target(address: string): any {
```

## `native`

*const*

Packages of the client's own format, handed to its own installer. The WaypointMU client has none a script can
reach (a package is installed through the Package Manager), so these raise UNSUPPORTED unless a host provides them.


```ts
export const native = {
```

## `Panel`

*interface*

A small panel of text: `text(s)` changes it, `close()` removes it.


```ts
export interface Panel { text(s: string): void; close(): boolean }
```

## `OverlaySpec`

*interface*

What `overlay` takes: pixels `x`, `y`, `w`, `h`, optional `text`, `align` (`"center"`) and `label`.


```ts
export interface OverlaySpec { x: number; y: number; w: number; h: number; text?: string; align?: "center"; label?: string }
```

## `overlay`

*function*

Shows a small panel of plain text over the client's main view. Markup in the text is shown as typed, never
interpreted. The WaypointMU client has no native panel, so this is a floating window with the label (reported as a
degrade), as in cairn-lua.

- Throws: BAD_ARGUMENT
```js
const p = cairn.overlay({ x: 20, y: 20, w: 300, h: 60 });
p.text("hello");
```

```ts
export function overlay(spec: OverlaySpec): Panel {
```

## `ScopeOptions`

*interface*

Options of `scope`.


```ts
export interface ScopeOptions {
```

## `Scope`

*class*

A group of things one piece of code made, released together. Make one with `cairn.scope(options)`.
It owns the listeners, timers, commands and panels created through it, and `release` removes them all.
Callbacks run one at a time with errors logged; three in ten seconds turn a callback off.


```ts
export class Scope {
```

### `Scope.name`

The name used in messages.


```ts
readonly name:
```

### `Scope.contained`

Whether code is restricted. Always false: a JavaScript host cannot contain code.


```ts
readonly contained =
```

### `Scope.on`

Listens for a game event (`cairn.game.on`). @returns A handle for `off`.


```ts
on(
```

### `Scope.after`

Calls `fn()` once after `ms` milliseconds, at least 50. @returns A handle for `off`.


```ts
after(
```

### `Scope.every`

Calls `fn()` every `ms` milliseconds, at least 50. @returns A handle for `off`.


```ts
every(
```

### `Scope.send`

Sends a command to the game.


```ts
send(
```

### `Scope.command`

Adds a typed command (`cairn.command.add`). @returns A handle for `off`.


```ts
command(
```

### `Scope.overlay`

Shows a panel (`cairn.overlay`), released with the scope. @returns The panel.


```ts
overlay(
```

### `Scope.library`

`scope:library("cairn")`: uncontained code gets the whole library.


```ts
library(
```

### `Scope.load`

Runs source text: a JavaScript host cannot give code an environment of its own. @throws UNSUPPORTED


```ts
load(
```

### `Scope.off`

Removes one thing this scope made. @returns false when it is not this scope's, or is already gone.


```ts
off(
```

### `Scope.release`

Stops the scope: removes everything it made. Safe to call twice. @returns How many things were removed.


```ts
release(
```

## `scope`

*function*

Makes a scope. `contain` (default true) cannot be satisfied by a JavaScript host: pass `contain: false`.

- Throws: UNSUPPORTED when `contain` is wanted and the client cannot contain code.
```js
const s = cairn.scope({ name: "guest", contain: false });
s.on("line", (t) => cairn.log("info", t));
s.release();
```

```ts
export function scope(options?: ScopeOptions): Scope {
```
