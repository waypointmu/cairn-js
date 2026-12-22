# The host ABI

This is the contract between the cairn library (`src/*.ts`) and a host. A developer who
has never seen the library can write a host from this document alone. Every claim here was
checked against `src/`, `hosts/cairn.wpmu.js`, and `docs/conformance.md`.

The library touches the host only through one object, `abi`. `src/host.ts` imports it from
the host file (`hosts/cairn.<host>.js`, here `hosts/cairn.wpmu.js`). Nothing else in `src/`
reads a host global.

**Language.** This is the JavaScript edition. The Lua edition (`cairn-lua/docs/abi.md`) has
the same sections and entries, with Lua types. Where JavaScript distinguishes `undefined` from
`null`, Lua has only `nil`. The points where the two libraries differ are listed under
"Known gaps" in each edition; the differences that change what a host receives are the ones to
read first.

## Index

Every ABI entry this document describes, grouped by host group. Each entry name links to its section. The last group lists the entries the library does not call. Data shapes (S1 to S19) are not entries; see [Data shapes](#data-shapes).

- [Load](#load)
  - [`abi.install`](#abiinstallapi)
- [Logging](#logging)
  - [`abi.log`](#abiloglevel-text)
- [Events and catalogue](#events-and-catalogue)
  - [`abi.callback`](#abicallbackfn)
  - [`abi.catalogue`](#abicatalogue)
- [Window manager](#window-manager)
  - [`abi.wm.on`](#abiwmonhandler)
  - [`abi.wm.info`](#abiwminfo)
  - [`abi.wm.patch`](#abiwmpatchtree-patches)
  - [`abi.wm.focus`](#abiwmfocuswindowid-head)
- [Windows](#windows)
  - [`abi.wm.window`](#abiwmwindowspec-node)
  - [`abi.wm.op`](#abiwmopwindowid-op-arg)
- [Screens](#screens)
  - [`abi.wm.screen`](#abiwmscreenname)
  - [`abi.wm.frame`](#abiwmframescreen-node)
  - [`abi.wm.tile`](#abiwmtilescreen-direction-windowids)
  - [`abi.wm.show`](#abiwmshowscreen-head)
- [Package data](#package-data)
  - [`abi.wm.data.get`](#abiwmdatagetpath)
  - [`abi.wm.data.set`](#abiwmdatasetpath-value)
- [Themes](#themes)
  - [`abi.wm.theme.get`](#abiwmthemegetname)
  - [`abi.wm.theme.set`](#abiwmthemesetname)
  - [`abi.wm.theme.register`](#abiwmthemeregisterspec)
  - [`abi.wm.theme.extend`](#abiwmthemeextendbase-name-overrides)
  - [`abi.wm.theme.state`](#abiwmthemestatename)
- [Animation](#animation)
  - [`abi.anim.available`](#abianimavailable)
  - [`abi.anim.tween`](#abianimtweentargetid-to-opts)
  - [`abi.anim.effect`](#abianimeffecttargetid-name-opts)
  - [`abi.anim.stop`](#abianimstopanimationid-opts)
  - [`abi.anim.pause`](#abianimpauseanimationid-and-abianimresumeanimationid)
  - [`abi.anim.resume`](#abianimpauseanimationid-and-abianimresumeanimationid)
  - [`abi.anim.done`](#abianimdoneanimationid-fn)
- [Element states](#element-states)
  - [`abi.el.set`](#abielsetname-props)
- [Workspaces](#workspaces)
  - [`abi.workspace.open`](#abiworkspaceopenspec-onevent)
  - [`abi.workspace.call`](#abiworkspacecalltree-operation-args)
- [Degradation reports](#degradation-reports)
  - [`abi.gmcp.supportReport`](#abigmcpsupportreportpkg-items)
- [Entries the library does not call](#entries-the-library-does-not-call)
  - [`abi.version`](#abiversion) (read, not called)
  - [`abi.el.setState`](#abielsetstatename-state-on) (presence tested, not called)
  - [`abi.timer.after`](#entries-the-library-does-not-call)
  - [`abi.timer.every`](#entries-the-library-does-not-call)
  - [`abi.timer.cancel`](#entries-the-library-does-not-call)
  - [`abi.el.bind`](#entries-the-library-does-not-call)
  - [`abi.wm.attention`](#entries-the-library-does-not-call)

## How to read an entry

Each entry has a heading with its full path, then a table of arguments (name, type, whether
required, meaning), then three paragraphs:

- **Returns**: the type of the value the library reads, and what it does when the host returns
  nothing or a value outside the documented shape.
- **Errors**: whether the entry may raise, under what condition, and what the library does with
  the error.
- **Degradation**: what the library does when the host lacks the entry, when `abi.anim.available`
  is false, and when the entry returns `undefined` or `null`.

Types are JavaScript types: `string`, `number`, `boolean`, `object`, `array`, `function`,
`undefined`, `null`. "Required" means the library always sends the argument. "Optional" means the
library may omit it; an omitted optional argument is sent as `undefined`.

## Entries

The library uses 34 entries. Two of them are not called: `abi.version` is read once at load, and
`abi.el.setState` is only tested for presence. The other 32 are called. Five entries that appear in
the host file are never used by the library; they are listed under "Entries the library does not call".

Conventions used in the tables below:

- `windowId`, `tree`, `node` and `screen`: strings. A tree id is returned by `abi.wm.window`,
  `abi.wm.frame` and `abi.workspace.open`. A node id is the element's id, unique within the
  package but **not** unique across trees (see Known gaps).
- `head`: a string naming a display head. The library passes `""` when the package gave none.
- Lengths (`w`, `h`, `x`, `y`, `gap`, `pad`, and so on) are strings. A number the package gives is
  converted to `"<n>c"` (cells). A string is passed unchanged, for example `"50%"` or `"1fr"`.

---

## Load

[Back to index](#index)

### `abi.version`

A value, not a function. The library reads it once, when `src/version.ts` loads, before any other
module calls the host.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| (none) | | | `abi.version` is a property. Its value must be the number `18`. |

**Returns.** Not a return value. The library compares with `!==`, so the string `"18"`, `null`
and `undefined` all fail.

**Errors.** The library throws `CairnError` with code `ABI_MISMATCH` and reason `abi_mismatch`
when `abi.version !== 18`. The message names both versions. The library does not load: no
module that calls the host runs.

**Degradation.** None. A host with another value, or without the property, is refused at load.
There is no partial load.

### `abi.install(api)`

Publishes the library's public API on the host's UI object. Called once, last, by `src/index.ts`.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `api` | object | yes | The public names of the library: `version`, `abi`, `reducedMotion`, the widget constructors, `anim`, `wm`, `themes`, `workspace`, `from`, `flush`, the element classes and `features`. See `src/index.ts`. |

**Returns.** Ignored.

**Errors.** Raised by the host call propagates out of `src/index.ts`, so the library fails to load
with that error. A missing `abi.install` is a `TypeError` at load.

**Degradation.** There is none that keeps the API reachable. A host that makes this a no-op still
lets the library load, but packages cannot reach it through the host global. The reference host
copies every key of `api` onto `host.ui` with `Object.assign`.

---

## Logging

[Back to index](#index)

### `abi.log(level, text)`

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `level` | string | yes | `"error"`, `"warn"` or `"info"`. The library itself sends only `"error"`. |
| `text` | string | yes | A message. The library sends `"cairn: " + String(e)` for a failed patch. |

**Returns.** Ignored.

**Errors.** The host may raise (the reference host raises a `TypeError` if `host.log[level]` is
not a function). The library does not catch it. The one call that sends `"error"` is inside the
patch flush's `catch` block, so a raise there escapes the flush.

**Degradation.** A no-op is accepted: a failed patch is then silent. The library does not retry.

---

## Events and catalogue

[Back to index](#index)

### `abi.callback(fn)`

Registers a function with the host and returns an id. The library registers one callback for the
whole package (`dispatcher()` in `src/core.ts`) and puts its id into the `on` map of every node.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `fn` | function | yes | Called by the host with one event object (see the host event shape under Data shapes, S10). The host calls it when an element event fires on a node whose `on` map names this id. |

**Returns.** A string id, non-empty, stored by the library and reused for the package's lifetime.
A `null` or `undefined` return is stored as-is.

**Errors.** Not caught. The call is made lazily when the first node is built (`_node()`), so a
raise surfaces from the package's window or element call.

**Degradation.** If the host returns `undefined`, the library's `dispatcherId` stays `undefined`
and every node gets `callback: undefined`. No event reaches the package, and nothing reports it.

### `abi.catalogue()`

Returns the event catalogue. Read once and cached in `src/core.ts` (`eventsOf`).

| Argument | Type | Required | Meaning |
|---|---|---|---|
| (none) | | | No arguments. |

**Returns.** An object mapping each widget name to an array of event-name strings (shape S15).
The library reads only `catalogue[widget] || []`. Any other key is ignored.

**Errors.** Not caught. A `TypeError` surfaces from the first node build if the return is `undefined`
or `null`.

**Degradation.** A widget missing from the catalogue gets no catalogue events. The node still gets
the lifecycle events `change`, `show` and `hide` (the library's own list, `LIFECYCLE_EVENTS` in
`src/element.ts`). An empty object `{}` is a valid stub: the library then requests only lifecycle
events.

---

## Window manager

[Back to index](#index)

### `abi.wm.on(handler)`

Subscribes to window-manager events and to the element events that bubble up. Called once, at
load, by `wm._subscribe()` in `src/wm.ts`.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `handler` | function | yes | Called with one object per event (shape S11). The library reads `kind`, `detail`, `window` and `head` from the host's event. |

**Returns.** Ignored.

**Errors.** Raised by the host call at load, which fails the library's load. The library does not
catch errors thrown by the handler; they propagate back to the host.

**Degradation.** A no-op is accepted at load, but the library then receives no window-manager
events. Consequences: a window closed by the player is never disposed on the package side (its
`Window` object keeps its `windows` map entry), and `wm.on("window" | "screen" | "focus" | "theme" | "head")`
listeners never fire.

### `abi.wm.info()`

Returns the window manager's state. Read by many getters, so it is called often.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| (none) | | | No arguments. |

**Returns.** An object (shape S12). The library reads `console`, `windows`, `current`, `heads`
and `reducedMotion`. Fields it does not read are ignored.

**Errors.** Not caught. A `TypeError` surfaces from the caller if `console` or `windows` is missing
(see Degradation).

**Degradation.** The library tolerates these cases without error:

- `heads` missing or `undefined`: `wm.heads` returns `[]`.
- `reducedMotion` missing or not `true`: treated as `false`. A `null` info object is also handled by
  `reducedMotion()`.
- `current` missing: `wm.current` builds a `Screen` whose name is `undefined`.

These cases raise a `TypeError` in the package's call:

- `console` missing: `wm.console` fails on first read.
- `windows` missing or not an array: `Window` title, surface and z getters, and `Screen.windows`, fail.

### `abi.wm.patch(tree, patches)`

Applies one batch of patches to a tree. The library queues patches during a turn and sends one
batch per tree (`flush()` in `src/core.ts`). Patch shapes are S5.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `tree` | string | yes | The tree id from `abi.wm.window`, `abi.wm.frame` or `abi.workspace.open`. |
| `patches` | array | yes | The patch operations, in order. Not empty in practice: every call that queues patches adds at least one. Each item is a PatchOp (S5). |

**Returns.** Ignored. The batch is atomic from the library's view: the host applies all of it or
none.

**Errors.** The host may raise. The library catches it in `flush()` (`try`/`catch`), calls
`abi.log("error", "cairn: " + String(e))`, and drops that tree's batch. Nothing is retried. The
host's tree and the library's model then differ with only the log line to show it.

**Degradation.** A no-op draws nothing. The library does not detect it.

### `abi.wm.focus(windowId, head)`

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `windowId` | string | yes | The window id (`Window.windowId`). |
| `head` | string | yes | The head to focus on, or `""` for the default head. |

**Returns.** Ignored.

**Errors.** The host may raise; it propagates from `Window.focus()`.

**Degradation.** A no-op leaves the focus where it is. Nothing is reported.

---

## Windows

[Back to index](#index)

### `abi.wm.window(spec, node)`

Creates a window on the current screen. Called by `Window._open()` in `src/window.ts`.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `spec` | object | yes | The window's options after `specOf` (shape S1). Every key the package gave is forwarded unchanged. |
| `node` | object | yes | The window's root node (shape S3): id `"root:<key>"` (Known gaps, item 8), widget `"stack"`, column layout, and the children. |

**Returns.** An object `{ id: string, tree: string }` (shape S13). The library sets `windowId` to
`id` and mounts the node tree under `tree`.

**Errors.** The host may raise; it propagates from `wm.window()`. A return without `id` or `tree`
makes `r.id` (or the mount) fail with a `TypeError`, which also propagates.

**Degradation.** There is none: a window cannot be created without this entry. A stub that returns
`{ id: spec.id || "", tree: "" }` lets the library run but draws nothing.

### `abi.wm.op(windowId, op, arg)`

One entry for every window operation. The operation name is the second argument. The library
passes no third argument for operations that take none.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `windowId` | string | yes | The window id. |
| `op` | string | yes | One of the operations below. |
| `arg` | depends on `op` | no | The operation's argument. |

The operations the library sends:

| `op` | `arg` | Sent by |
|---|---|---|
| `"title"` | string: the new title | `Window.title` setter |
| `"surface"` | string: `"tile"`, `"dock"`, `"float"`, `"tab"`, `"overlay"`, `"fullscreen"` or `"window"` | `Window.surface` setter |
| `"minimise"`, `"restore"`, `"maximise"`, `"raise"` | (none) | the matching `Window` method |
| `"dock"` | string: `"left"`, `"right"`, `"top"` or `"bottom"` | `Window.dockTo` |
| `"float"` | object `{ x: string, y: string }` (lengths), or `null` to float where it is | `Window.float` |
| `"tab"` | string: the other window's `windowId` | `Window.tabWith` |
| `"close"` | (none) | `Window.close` |
| `"spec"` | object: a WindowSpec (S1) | `Window.variants` |

**Returns.** Ignored.

**Errors.** The host may raise; it propagates from the `Window` call that sent it.

**Degradation.** A no-op changes nothing on the host. `"close"` has a side effect on the library:
`Window.close()` only sends the op. The window is disposed on the package side when the host sends
a window-manager event with `kind: "window"` and `detail: "close"` (see S11). A host that does not
send that event leaves the `Window` in the `windows` map.

---

## Screens

[Back to index](#index)

### `abi.wm.screen(name)`

Creates or selects a screen. Called by `WindowManager.screen()` the first time a name is used.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `name` | string | yes | The screen's name. |

**Returns.** Ignored.

**Errors.** The host may raise; it propagates from `wm.screen()`.

**Degradation.** A no-op is accepted. The library still creates its `Screen` object, so frames and
tiles are then sent for a name the host does not know.

### `abi.wm.frame(screen, node)`

Sets a screen's frame: the chrome around its panels. Called by the `Screen.frame` setter.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `screen` | string | yes | The screen's name. |
| `node` | object or `null` | yes | The frame's node (S3), or `null` to remove the frame. |

**Returns.** A tree id string when a frame is mounted. The library mounts the frame's node under
that tree only when the return is truthy. The return is ignored when `node` is `null`.

**Errors.** The host may raise; it propagates from the `Screen.frame` setter.

**Degradation.** A falsy return means the frame is not mounted: its child elements have no tree,
so later changes to them produce no patches. Nothing reports it.

### `abi.wm.tile(screen, direction, windowIds)`

Arranges windows on a screen as one tiling root.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `screen` | string | yes | The screen's name. |
| `direction` | string | yes | `"row"` or `"column"`. The library sends `"column"` for any value other than `"row"`. |
| `windowIds` | array of string | yes | The window ids, in order. May be empty. |

**Returns.** Ignored.

**Errors.** The host may raise; it propagates from `Screen.tile()`.

**Degradation.** A no-op leaves the windows where they are.

### `abi.wm.show(screen, head)`

Makes a screen the visible one, on one head or on all of them.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `screen` | string | yes | The screen's name. |
| `head` | string | yes | A head name, or `""` for all heads. |

**Returns.** Ignored. The library then sets the `current` prop of every frame to the screen name
itself.

**Errors.** The host may raise; it propagates from `wm.show()`.

**Degradation.** A no-op leaves the visible screen as it is.

---

## Package data

[Back to index](#index)

### `abi.wm.data.get(path)`

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `path` | string | yes | A dotted path into the package's data, such as `ops.target`. |

**Returns.** Any value. The library returns it unchanged. `undefined` is returned as `undefined`.

**Errors.** The host may raise; it propagates from `data.get()`.

**Degradation.** A `undefined` return is passed to the package unchanged.

### `abi.wm.data.set(path, value)`

The library calls `flush()` first, so pending patches reach the host before the data changes.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `path` | string | yes | As for `data.get`. |
| `value` | any | yes | Any value the package sets. The library does not restrict it. |

**Returns.** Ignored.

**Errors.** The host may raise; it propagates from `data.set()`.

**Degradation.** A no-op means the data is not stored and no bound element updates.

---

## Themes

[Back to index](#index)

Theme entries read a theme's shape (S14). `Theme` getters read `roles`, `fonts`, `shapes`,
`sounds` and `states` from `abi.wm.theme.get(name)`, and `current` and `state` from
`abi.wm.theme.get()`.

### `abi.wm.theme.get(name?)`

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `name` | string | no | A theme's name. Omitted for the current theme, when the library reads `current` and `state`. |

**Returns.** An object (S14). With a name: `roles`, `fonts`, `shapes`, `sounds`, `states`. Without:
`current` (string) and `state` (string).

**Errors.** The host may raise. If it returns `undefined`, the library raises a `TypeError` in the
getter that reads it (`wm.theme`, `Theme.roles`, `Theme.state`, and so on).

**Degradation.** A missing field (for example `sounds`) comes back as `undefined` with no error.
A missing `current` makes `wm.theme` a `Theme` named `undefined`.

### `abi.wm.theme.set(name)`

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `name` | string | yes | The theme to make current. |

**Returns.** Ignored.

**Errors.** The host may raise; it propagates from `setTheme()`. The library flushes first.

**Degradation.** A no-op leaves the current theme as it is.

### `abi.wm.theme.register(spec)`

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `spec` | object | yes | A ThemeSpec (S14): `name` (string, required), and optionally `roles`, `fonts`, `shapes`, `sounds`, `states`, `inset`. The library passes it unchanged. |

**Returns.** The new theme's name, a string. The library wraps it as `new Theme(name)`.

**Errors.** The host may raise; it propagates from `themes.register()`.

**Degradation.** An `undefined` return makes a `Theme` whose name is `undefined`. No error is
raised at that point; later reads of it fail.

### `abi.wm.theme.extend(base, name, overrides)`

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `base` | string | yes | The name of the theme to extend. |
| `name` | string | yes | The new theme's name. The library uses `"<base>-<n>"` when the package gives none. |
| `overrides` | object | yes | A partial ThemeSpec (S14). Passed unchanged, including any `name` key. |

**Returns.** The new theme's name, a string.

**Errors.** The host may raise; it propagates from `Theme.extend()`.

**Degradation.** As for `theme.register`.

### `abi.wm.theme.state(name)`

Switches the world's theme state, for example `"red"` for a red alert. The library flushes first.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `name` | string | yes | A state the current theme names in its `states`, such as `"normal"` or `"red"`. |

**Returns.** Ignored.

**Errors.** The host may raise; it propagates from the `Theme.state` setter.

**Degradation.** A no-op keeps the current state.

---

## Animation

[Back to index](#index)

The library reads `abi.anim.available` on every animation call. It does not read it at load.

### `abi.anim.available`

A boolean value, not a function. `abi.anim` itself must be an object.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| (none) | | | A property. The reference host sets it to `typeof raw.anim === "object" && raw.anim !== null`. |

**Returns.** Not a return value. Truthy means the host animates. The library tests truthiness, so
a non-boolean truthy value counts as true.

**Errors.** None. A missing `abi.anim` object makes the read a `TypeError` at the first animation
call.

**Degradation.** Falsy (`false`, `undefined`, `null`) means no animation. `tween` and `effect`
finish at once: the node takes its end state, the returned handle is already done, and the library
reports `feature` `animation` `not_implemented` once per load (entry 34). `stop`, `pause` and
`resume` are not called when the flag is false.

### `abi.anim.tween(targetId, to, opts)`

Starts a tween on a node. Called by `anim.tween()` and `Element.animate()` in `src/anim.ts`.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `targetId` | string | yes | The node's id (`Element.id`). Not qualified by tree. |
| `to` | object | yes | The properties to reach, by name. The library refuses names outside `x`, `y`, `w`, `h`, `opacity`, `scale`, `scaleX`, `scaleY`, `rotation`, `fill`, `stroke`, `glow` before the call. Values are passed unchanged. |
| `opts` | object | yes | The timing options (S7). The library always sends all five fields. |

**Returns.** The host's animation id: a string, stored and passed back to `done`, `stop`, `pause`
and `resume`.

**Errors.** The host may raise. It propagates from the `tween` or `animate` call. The library
raises its own errors before the call: `UNSUPPORTED_PROPERTY` (a name outside the list),
`LIMIT_EXCEEDED` (`ms` outside 0 to 5000, or NaN) and `UNKNOWN_EASING`.

**Degradation.** When the flag is false, or `reducedMotion()` is true (`abi.wm.info().reducedMotion
=== true`), the library does not call this entry: it sets the end state at once. If the host
returns `undefined` or `null`, the library does not call `abi.anim.done`: the handle is finished at
once, as a degraded animation is, and a sequence waiting on it moves on.

### `abi.anim.effect(targetId, name, opts)`

Starts one of the six standard effects on a node until it is stopped, or for `ms`.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `targetId` | string | yes | The node's id. |
| `name` | string | yes | One of `"sweep"`, `"pulse"`, `"blink"`, `"scan"`, `"shimmer"`, `"flicker"`. Others are refused by the library before the call. |
| `opts` | object | yes | `{ period, ms }` (S7). |

**Returns.** The host's animation id, a string. The same rules as `tween` apply to it.

**Errors.** The host may raise. The library raises `UNKNOWN_EFFECT` for an unknown name, and
`LIMIT_EXCEEDED` for `ms` outside 0 to 5000, both before the call.

**Degradation.** As for `tween`. `ms` of `0` means the effect runs until it is stopped.

### `abi.anim.stop(animationId, opts)`

Stops an animation. The library calls `_finish()` itself after the call, so the handle is done
whether or not the host confirms.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `animationId` | string | yes | The id from `tween` or `effect`. Not called before a handle has one. |
| `opts` | object | yes | `{ finish?: boolean }`. With `finish: true` the host should jump to the end state. The library passes the caller's object as given, `{}` when none. |

**Returns.** Ignored.

**Errors.** The host may raise; it propagates from `stop()` on the handle.

**Degradation.** A no-op leaves the node animating on the host while the handle reports done. The
library cannot stop it.

### `abi.anim.pause(animationId)` and `abi.anim.resume(animationId)`

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `animationId` | string | yes | The id from `tween` or `effect`. |

**Returns.** Ignored.

**Errors.** The host may raise; it propagates from `pause()` or `resume()` on the handle.

**Degradation.** A no-op leaves the animation running. A pause requested before the host has an
id is held by the library and sent at start (`_pausedEarly`).

### `abi.anim.done(animationId, fn)`

Registers a function to be called once when the animation finishes or stops.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `animationId` | string | yes | The id from `tween` or `effect`. |
| `fn` | function | yes | The host calls it with no arguments, once, when the animation finishes or stops. The library's `_finish()` ignores repeat calls. |

**Returns.** Ignored.

**Errors.** The host may raise; it propagates from `tween` or `effect`.

**Degradation.** A host that never calls `fn` leaves the handle not done. `onDone` listeners never
run, and a `sequence` waiting on it stalls.

---

## Element states

[Back to index](#index)

These entries carry the states an element draws (`hover`, `down`, `focus`, `selected`). The library
sends states only when the host draws them. Presence of `abi.el.setState` decides which path it takes.

### `abi.el.set(name, props)`

Sets an element's props on the host by node id. Called only when `abi.el.setState` is present,
in a microtask after the node mounts, and again whenever a state changes (`_sendStates` in
`src/element.ts`).

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `name` | string | yes | The node's id. |
| `props` | object | yes | `{ states: StatesMap }` (S8). The library sends the whole `states` map each time. |

**Returns.** Ignored.

**Errors.** The host may raise. The call runs in a microtask, so the library does not catch the
error; it becomes an uncaught error.

**Degradation.** Not called without `abi.el.setState`. A no-op with `setState` present means the
states never reach the host, and the library does not know.

### `abi.el.setState(name, state, on)`

**The library never calls this entry.** It tests only that the property is present:
`abi.el.setState !== undefined`, in `Element.state`, `_mount` and `_node`. Presence decides:

- **Present**: the library sends states through `abi.el.set` (above) and does not emulate hover.
- **Absent** (`undefined`): the library emulates hover with its own `hover` and `leave` events.
  `down`, `focus` and `selected` then have no effect.

The reference host defines it only when `host.ui.el.setState` is a function. The documented
signature `(name, state, on)` is what that host forwards to. Because the library never calls it,
a host can supply the property as a stub with no other effect on behaviour, and the library then
uses `abi.el.set`. A `null` value counts as present, which is the wrong answer; leave the property
out.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `name` | string | not called | The node's id. |
| `state` | string | not called | One of `hover`, `down`, `focus`, `selected`. |
| `on` | boolean | not called | Whether the state holds. |

**Returns, errors, degradation.** Not applicable: the library does not call it.

---

## Workspaces

[Back to index](#index)

A workspace is a full-screen environment with panes, a status line, menus and a keymap.

### `abi.workspace.open(spec, onEvent)`

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `spec` | object | yes | The workspace spec (S16): `id` (`""` when none), `title`, `menus`, `panes`, `status`, `keymap`. |
| `onEvent` | function | yes | Called by the host with an event object `{ name, value }` (S17). `name` begins with `"workspace."`. |

**Returns.** The tree id, a string. The library mounts the pane elements under it and passes it to
every later call.

**Errors.** The host may raise; it propagates from `workspace()`.

**Degradation.** An `undefined` return makes the `Workspace`'s tree `undefined`. Its elements are
not mounted under a real tree, and later calls go to `undefined`. Nothing reports it.

### `abi.workspace.call(tree, operation, ...args)`

One entry for every operation on an open workspace.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `tree` | string | yes | The id from `abi.workspace.open`. |
| `operation` | string | yes | One of the operations below. |
| `...args` | depends | depends | The operation's arguments. |

The operations the library sends:

| `operation` | `args` | Sent by |
|---|---|---|
| `"status"` | `id: string`, `text: string` | `Workspace.status` |
| `"title"` | `text: string` | `Workspace.title` setter |
| `"enable"` | `command: string`, `on: boolean` | `Workspace.enable` |
| `"focus"` | `pane: string` | `Workspace.focus` |
| `"close"` | (none) | `Workspace.close` |
| `"prompt"` | `label: string`, `default: string`, `callback: function(value, ok)` | `Workspace.prompt` |
| `"confirm"` | `text: string`, `callback: function(ok)` | `Workspace.confirm` |

The two callbacks are JavaScript functions passed directly to the host, not registered with
`abi.callback`. `value` is a string; `ok` is `true` when the player accepted. `Workspace.prompt`
resolves `null` when `ok` is false.

**Returns.** Ignored, except for `prompt` and `confirm`: if the host returns `undefined` or `null`
from the call, the library treats the prompt as cancelled at once (`prompt` resolves `null`,
`confirm` resolves `false`). A host that shows a prompt and calls back later must therefore return a
value other than `undefined` or `null`, or the cancel comes first.

**Errors.** The host may raise; it propagates from the `Workspace` method.

**Degradation.** A no-op for `status`, `title`, `enable`, `focus` and `close` is silent. For
`prompt` and `confirm`, a host that returns nothing gets the cancel described above. A host that
cannot show a prompt should call the callback with a cancel (`ok` false) or return nothing.

---

## Degradation reports

[Back to index](#index)

### `abi.gmcp.supportReport(pkg, items)`

Reports a degraded widget or feature to the client (GMCP+ 3.3.11). Each item is reported once per
library load. The library's key is the kind, name and reason.

| Argument | Type | Required | Meaning |
|---|---|---|---|
| `pkg` | string | yes | `""`: the client as a whole. The library sends only `""`. |
| `items` | array | yes | One item per call from `reportDegraded` (S9): `{ kind, name, reason }`. |

**Returns.** Ignored.

**Errors.** The host may raise. The library does not catch it. The calls come from inside widget
constructors (`Joystick`, `Lights`, `Viewscreen`) and from the animation fallback, so the error
reaches package code.

**Degradation.** The library reads `abi.gmcp.supportReport` without a guard, so `abi.gmcp` must
exist when a degrade happens. A no-op is accepted: the end state is still shown, and the client's
record simply lacks the entry. The reference host supplies `() => undefined` when `host.gmcp` has no
`supportReport`.

---

## Data shapes

Each shape lists every field. "Optional" means the library may omit it.

### S1. Window spec (`abi.wm.window` `spec`, `abi.wm.op` `"spec"` `arg`)

Built by `specOf` in `src/window.ts`. Every key the package gives is copied unchanged. The keys the
library itself reads or converts:

| Field | Type | Optional | Meaning |
|---|---|---|---|
| `id` | string | yes | The window id, as the package gave it. Absent when none was given. |
| `title` | string | yes | The title. |
| `surface` | string | yes | `"tile"`, `"dock"`, `"float"`, `"tab"`, `"overlay"`, `"fullscreen"` or `"window"`. |
| `dock` | string | yes | `"left"`, `"right"`, `"top"` or `"bottom"`. |
| `tabGroup` | string | yes | The tab group name. |
| `size` | `{ w?: Length, h?: Length }` | yes | Converted: lengths as strings. |
| `min` | `{ w?: Length, h?: Length }` | yes | As `size`. |
| `max` | `{ w?: Length, h?: Length }` | yes | As `size`. |
| `at` | `{ x: Length, y: Length }` | yes | Converted: lengths as strings. |
| `resizable`, `closable`, `minimisable`, `snap` | boolean | yes | Passed unchanged. |
| `role` | string | yes | Passed unchanged. The library does not read it, and `src/` does not define its meaning. |
| `label` | string | yes | Passed unchanged. Not read by the library. |
| `variants` | object | yes | Each variant maps to a partial WindowSpec, converted the same way. |

### S2. Length

A string, such as `"80c"`, `"50%"` or `"1fr"`. A number is converted to `"<n>c"`. The library
passes the string unchanged; the host parses it.

### S3. Node spec

Built by `_node()` in `src/element.ts`. Containers add `children`.

| Field | Type | Optional | Meaning |
|---|---|---|---|
| `id` | string | no | The element's id, unique within the package. |
| `widget` | string | no | A widget name from the catalogue, such as `"label"`, `"gauge"`, `"button"`, `"stack"`, `"row"`, `"console"`. The library sends only these names (see S15). |
| `props` | object | no | The element's props, by host name (for example `value`, `max`, `text`, `items` renamed to `rows`). Values are the package's. |
| `on` | object | no | Event name to EventBinding (below). |
| `bind` | object | yes | Property name to a source string (S5 `bind`). |
| `layout` | LayoutMap (S4) | yes | Layout, when any is set. |
| `children` | array of NodeSpec | yes | Containers only. |

EventBinding: `{ callback?: string, command?: string, args?: object }`. `callback` is the
`abi.callback` id, given to every catalogue event and to `change`, `show` and `hide`. `command` and
`args` come from a verb: the host runs the command as typed input and substitutes `args` into the
`{name}` placeholders.

### S4. Layout map

Sent as `layout` in S3, and in `set_layout` (S5).

| Field | Type | Meaning |
|---|---|---|
| `hidden` | boolean | `true` when the element is not visible. |
| `w`, `h` | Length | Size. |
| `min_w`, `min_h`, `max_w`, `max_h` | Length | Bounds. |
| `weight` | number | Share of the free space (`grow`). |
| `gap`, `pad` | Length | Spacing. |
| `overflow`, `collapse`, `order` | any | Passed as given. |
| `dir` | string | `"row"`, `"col"` (containers) or `"grid"`. Windows use `"col"`. |
| `cols` | number | Grid columns. |

### S5. Patch operations (`abi.wm.patch` `patches`)

Each item is one of these. `node` is always a node id.

| `op` | Fields | Meaning |
|---|---|---|
| `"set_prop"` | `node: string`, `prop: string`, `value: any` | Set a prop. `value` is `null` when the library unsets it. The prop `"scope"` carries the variable map of a computed value: `{ name: source }`. |
| `"bind"` | `node: string`, `prop: string`, `value: string` | Bind a prop to a source. `value` is one of `"gmcp:<path>"`, `"data:<path>"`, `"var:<name>"`, `"cmcp:<...>"`, or `"=<expr>"` for a computed expression. `""` removes the binding. |
| `"set_layout"` | `node: string`, `layout: LayoutMap` | Replace the node's layout (the whole map, so far). |
| `"replace"` | `node: string`, `sub: NodeSpec` | Replace the node with a new subtree. |
| `"insert"` | `node: string` (the parent), `sub: NodeSpec`, `index: number` | Insert a child. `index` is `-1` for the end. |
| `"remove"` | `node: string` | Remove the node and its subtree from its parent. |

### S6. Position

`{ x: Length, y: Length }`, used by the `"float"` window op.

### S7. Animation options

`tween` options (`abi.anim.tween` `opts`), sent with all five fields:

| Field | Type | Default | Meaning |
|---|---|---|---|
| `ms` | number | `200` | Duration, 0 to 5000. |
| `ease` | string | `"outCubic"` | An easing name: `linear`, `smooth`; `in`, `out` or `inOut` followed by `Quad`, `Cubic`, `Quart`, `Quint`, `Sine`, `Expo`, `Circ`, `Back`, `Elastic` or `Bounce`; `steps(n)` for n from 1 to 100; or `cubic(x1,y1,x2,y2)` with x values from 0 to 1. Unknown names are refused by the library. |
| `delay` | number | `0` | Milliseconds before the tween starts. |
| `loop` | number | `0` | Repeats after the first run. `-1` repeats for ever. |
| `yoyo` | boolean | `false` | Runs back and forth on each loop. |

`effect` options (`abi.anim.effect` `opts`), sent with both fields:

| Field | Type | Default | Meaning |
|---|---|---|---|
| `period` | number | `1000` | Milliseconds per cycle. |
| `ms` | number | `0` | Total time, 0 to 5000. `0` runs until stopped. |

### S8. States map (`abi.el.set` `props.states`)

| Field | Type | Optional | Meaning |
|---|---|---|---|
| `hover` | PropMap | yes | Overrides applied while the pointer is over the element. |
| `down` | PropMap | yes | Overrides while pressed. |
| `focus` | PropMap | yes | Overrides while focused. |
| `selected` | PropMap | yes | Overrides while selected. |

PropMap: an object of **API** property names to values, sent as the package wrote them. The library
does not translate them to host names. The emulated hover path does translate (`tooltip` becomes
`tip`), so the two paths can disagree (see Known gaps).

### S9. Support report item (`abi.gmcp.supportReport` `items`)

| Field | Type | Values sent |
|---|---|---|
| `kind` | string | `"widget"` or `"feature"`. |
| `name` | string | `"joystick"`, `"lights"` or `"viewscreen"` (kind `widget`); `"animation"` (kind `feature`). |
| `reason` | string | `"unsupported_widget"` (widgets) or `"not_implemented"` (animation). |

There is no `lang` field. The library does not send one.

### S10. Host event object (`abi.callback` function argument)

| Field | Type | Meaning |
|---|---|---|
| `tree` | string | The tree the node is in. |
| `node` | string | The node's id. |
| `name` | string | The host's event name. The library maps `click`, `pick`, `select`, `change`, `submit`, `toggle`, `resize`, `key` and `link` to the same names; any other name passes through. |
| `value` | any | The event's value. For a `pick` it is the contact; for a `select` it is the item. |

The library also raises `hover` and `leave` for emulated states (only when `setState` is absent), and
it subscribes every node to `change`, `show` and `hide`.

### S11. Window-manager event (`abi.wm.on` handler argument)

What a `wm.on` handler receives. The library wraps the host's event:

| Field | Type | Meaning |
|---|---|---|
| `type` | string | The host event's `kind`, such as `"window"`. |
| `target` | `null` | Always `null` for window-manager events. |
| `value` | object | The host event, unchanged (below). |
| `head` | string | The host event's `head`, if any. |
| `stopPropagation` | function | No effect for window-manager events. |

The library reads these fields of the host event: `kind` (string), `detail` (string), `window`
(window id) and `head` (string). A host event with `kind: "window"`, `detail: "close"` and
`window: <id>` disposes that `Window` on the package side.

Element events that reach the window manager (after bubbling) arrive here in the UIEvent shape
(below), with `type` set to the mapped event name.

**UIEvent** (what `el.on` handlers and bubbled events receive):

| Field | Type | Meaning |
|---|---|---|
| `type` | string | The mapped event name. |
| `target` | Element, Window or `null` | The element the event came from. |
| `value` | any | The event's value. |
| `contact` | any | Set for `pick` (equal to `value`). |
| `item` | any | Set for `select` (equal to `value`). |
| `stopPropagation` | function | Stops the bubble. |

### S12. Window-manager info (`abi.wm.info` result)

| Field | Type | Optional | Meaning |
|---|---|---|---|
| `console` | `{ id: string, tree: string }` | no | The game text window. `wm.console` mounts on it. |
| `windows` | array of `{ id, title, surface, z, screen }` | no | The windows. The library reads `id`, `title`, `surface`, `z` and `screen`. |
| `current` | string | no | The current screen's name. |
| `heads` | array | yes | The display heads. Passed to the package unchanged. |
| `reducedMotion` | boolean | yes | `true` when the player asks for less motion. |

### S13. Window create result (`abi.wm.window` result)

`{ id: string, tree: string }`.

### S14. Theme shapes

ThemeSpec (`abi.wm.theme.register` `spec`; `overrides` of `theme.extend` is a partial one):

| Field | Type | Optional | Meaning |
|---|---|---|---|
| `name` | string | no (register) | The theme's name. |
| `roles` | object: role name to colour string | yes | Colour roles, such as `p` and `bg`. |
| `fonts` | object: role name to font string | yes | Fonts by role. |
| `shapes` | object: name to string | yes | Named shapes. |
| `sounds` | object: event name to string | yes | Sound cues. |
| `states` | object: state name to `{ role: colour }` | yes | Named states, such as `normal` and `red`. |
| `inset` | array of 4 numbers | yes | The library passes it unchanged and never reads it. Its meaning is not defined in `src/`. |

Theme info (`abi.wm.theme.get(name)`): the same fields as ThemeSpec, without `inset`.

Current theme info (`abi.wm.theme.get()`): `{ current: string, state: string }`.

### S15. Catalogue (`abi.catalogue` result)

An object: widget name to an array of event-name strings. The widget names the library sends, and
the events it reads from each, are:

| Widget name sent | Built by | Kind sent |
|---|---|---|
| `"label"` | `Label`, and the text of `Gauge`, `Bar`, `Joystick` and `Lights` | `label` |
| `"console"` | `Console`, `Log`, `Textport`, and the game text (`wm.console`) | `console` |
| `"gauge"` | `Gauge`, `Bar` | `gauge` |
| `"button"` | `Button`, `Toggle`, the buttons of `Slider` | `button` |
| `"input"` | `Input` | `input` |
| `"list"`, `"tree"`, `"table"` | `List`, `Tree`, `Table`, `Viewscreen` | `list`, `tree`, `table` |
| `"map"`, `"radar"`, `"image"`, `"scene"`, `"editor"`, `"elbow"`, `"band"`, `"graph"` | the widget of that name | the same |
| `"menubar"`, `"statusbar"` | `Menubar`, `Statusbar` | the same |
| `"stack"`, `"grid"`, `"split"`, `"tabs"`, `"frame"`, `"row"` | containers, and the window root (`"stack"`) and the slider row (`"row"`) | the same |

The library does not read the list of kinds the host can draw, and it does not check these names
against the catalogue. It reads only the event names that `abi.catalogue()` gives for each name.
The event names the host lists per widget are the host's; `src/` does not define them.

### S16. Workspace spec (`abi.workspace.open` `spec`)

| Field | Type | Meaning |
|---|---|---|
| `id` | string | The workspace id, or `""`. |
| `title` | string | The title. |
| `menus` | array of Menu | Menus. |
| `panes` | Pane | The pane tree. |
| `status` | array of `{ id: string, text: string }` | Status segments. |
| `keymap` | object: key to command string | Keys that run menu commands. |

Menu: `{ label: string, items: array of MenuItem }`. MenuItem: `{ label: string, cmd: string,
key: string, sep: boolean }`. `cmd` is `""` and `key` is `""` when absent.

Pane: a leaf `{ id: string, node: NodeSpec }`, or a branch `{ id: string, dir: string, sizes:
array of Length, children: array of Pane }`. `dir` is `"row"` or `"col"`, from `"column"` in the
package's spec. `sizes` defaults to `"1fr"` for each child.

### S17. Workspace event (`abi.workspace.open` `onEvent` argument)

| Field | Type | Meaning |
|---|---|---|
| `name` | string | `"workspace.<type>"`. The library strips the prefix. |
| `value` | any | The event's value. |

The library treats `type` `"command"` specially: the handler's `command` field is the value. Other
types are passed to handlers unchanged. The source does not name the types the host sends.

### S18. Errors (`CairnError`)

| Field | Type | Meaning |
|---|---|---|
| `code` | string | A stable code, such as `ABI_MISMATCH`, `UNKNOWN_EASING`, `UNKNOWN_EFFECT`, `UNKNOWN_STATE`, `UNSUPPORTED_PROPERTY`, `LIMIT_EXCEEDED`, `UNKNOWN_ORIENTATION` or `TEXTPORT_ALWAYS_VISIBLE`. |
| `reason` | string or `null` | A reason name from the report vocabulary. Set only for `ABI_MISMATCH` (`abi_mismatch`). |
| `message` | string | For people. |

Only `ABI_MISMATCH` comes from the host boundary. The others are raised by the library before a host
call.

### S19. Version fields

| Name | Where | Value |
|---|---|---|
| `abi.version` | host file | `18` |
| `abiVersion` | `src/version.ts`; `cairn.abi` | `18` |
| `version` | `src/version.ts`; `cairn.version` | `"0.9.9"` |
| `requiresEngine` | `src/version.ts`; `cairn.requiresEngine` | `">=0.1.0-beta9"` |
| `manifest.json` | repository root | `{ "version": "0.9.9", "abi": 18, "requires": { "engine": ">=0.1.0-beta9" } }` |

---

## Versions

Three numbers describe a build. Each changes for its own reason.

- **The ABI version** is an integer. It changes when an entry changes shape: its name, its arguments
  or its return value, or when an entry is added or removed. It is declared by `version: 18` on the
  `abi` object in the host file. The library checks it at load (`src/version.ts`) with `!==`, and
  refuses the library with `ABI_MISMATCH` (reason `abi_mismatch`) on any other value.
- **The cairn version** (`version`, semver, `0.9.9`) changes with the library. It does not change the
  ABI by itself.
- **The engine requirement** (`requires.engine`, `>=0.1.0-beta9`) is the minimum engine a host must be
  to run the library. It is recorded in `manifest.json`. The integer check is the fast check beneath
  it: the requirement says which engine; the ABI version says which shape of host surface.

When the ABI version changes, `manifest.json` changes too, and the engine requirement is raised to the
first engine that implements the new shape.

**History.** The source records three ABI versions: `1` (the first commit that declares one, `c19206c`),
`17` (`7b731e3`) and `18`. The numbers between were never committed. The change from 1 to 17 is:

- added: the `el` group (`bind`, `set`, `setState`) and `gmcp.supportReport`;
- removed: `states.available` (its job is now done by the presence of `abi.el.setState`).

The change from 17 to 18 matches the engine's `core.APIVersion` 18, which added the renderer animation
under `ui._raw.anim` (`lang/js/api_anim.go`). The six `abi.anim` entries are the same names and argument
order as the engine's `tween`, `effect`, `stop`, `pause`, `resume` and `done`, so no entry changed shape;
the version moves because the host surface behind `abi.anim` is now provided by the engine. The host
reports `abi.anim.available` as `typeof raw.anim === "object"`, which is true once the engine exposes
that object. The engine returns animation ids as JavaScript numbers (`Anim.ID` is an `int`), where this
document says string; the library stores and passes them back unchanged, so no behaviour depends on the type.

The `timer` group is not in that diff. Of the `el` group, only `set` and the presence of `setState` are
used; `bind` is not called.

## Porting

A new host is one file, `hosts/cairn.<host>.js`, exporting `abi`, and one import change in `src/host.ts`.

### What must exist to load

The library will not load without these. They are the only calls made at load:

| Entry | Why |
|---|---|
| `abi.version` = `18` | `src/version.ts` checks it first. |
| `abi.wm.on` (a function) | Called at load by `wm._subscribe()`. |
| `abi.install` (a function) | Called last, by `src/index.ts`. |

### What must exist to show a window

Needed for the first window with an element in it:

| Entry | Why |
|---|---|
| `abi.el` (an object, may be empty) | Read on every node mount and node build (`abi.el.setState`). |
| `queueMicrotask` (a global) | Not an ABI entry. `flush`, `_sendStates` and the animation launch call it unguarded. |
| `abi.wm.info` | Read for `console`, `current`, and the window getters. |
| `abi.wm.window` | Creates the window. Must return `{ id, tree }`. |
| `abi.wm.patch` | Applies every change. |
| `abi.catalogue` | Read on every node build. |
| `abi.callback` | Its id goes into every node's `on` map. |

### What may be stubbed, and with what

| Entry | Neutral stub | Effect |
|---|---|---|
| `abi.anim` | `{ available: false, tween(){}, effect(){}, stop(){}, pause(){}, resume(){}, done(){} }` | All animation degrades to the end state. The library reports it once. |
| `abi.gmcp.supportReport` | `() => undefined` | Degradation is not reported to the client. |
| `abi.el.setState` | absent (`undefined`) | Hover is emulated by the library. |
| `abi.el.set` | `() => undefined` | Only used with `setState` present. |
| `abi.wm.theme.get` | `(name) => ({ current: name ?? "plain", state: "normal", roles: {}, fonts: {}, shapes: {}, sounds: {}, states: {} })` | Themes read as empty. |
| `abi.wm.theme.set`, `theme.state` | `() => undefined` | Theme changes are ignored. |
| `abi.wm.theme.register`, `theme.extend` | return the name given | The theme exists in name only. |
| `abi.wm.data.get` | `() => undefined` | Package data reads as empty. |
| `abi.wm.data.set`, `abi.wm.op`, `abi.wm.focus`, `abi.wm.show`, `abi.wm.screen`, `abi.wm.tile` | `() => undefined` | Window and screen changes are ignored. |
| `abi.wm.frame` | `() => undefined` | No frame is drawn. |
| `abi.wm.on` | `() => undefined` | No window-manager events. Windows are never disposed on close. |
| `abi.catalogue` | `() => ({})` | Only lifecycle events are requested. Catalogue events never fire. |
| `abi.log` | `() => undefined` | Failed patches are silent. |
| `abi.install` | must be a real function | A no-op hides the API from packages. Do not stub it. |
| `abi.wm.window` | must return `{ id, tree }` | Cannot be stubbed silently. A stub that returns `{ id: spec.id ?? "", tree: "" }` runs but draws nothing. |
| `abi.wm.patch` | must exist | A no-op runs but draws nothing. |
| `abi.workspace.open` | returns `""` | Workspaces draw nothing. |
| `abi.workspace.call` | calls `callback(…, false)` for `prompt` and `confirm`, no-op otherwise | Prompts cancel at once instead of hanging. |

`abi.timer.*`, `abi.el.bind` and `abi.wm.attention` are not called, so they need no stub (see below).

## Entries the library does not call

[Back to index](#index)

These appear in `hosts/cairn.wpmu.js` but no module in `src/` calls them (checked by searching
`abi.` across `src/`). A host need not provide them for the library to run.

| Entry | Reason it is absent from the library |
|---|---|
| `abi.timer.after`, `abi.timer.every`, `abi.timer.cancel` | No `setTimeout` or `setInterval` is used. The library's only deferred work is `queueMicrotask`. |
| `abi.el.bind` | Bindings are sent as `bind` operations inside `wm.patch` (S5). |
| `abi.wm.attention` | No module flags a window. |

The reference host still defines them. A port may leave them out.

## Not in the ABI

Host entries that cairn does not call, checked against the WaypointMU realm (`lang/js/api*.go`, the
`wpmu` global). An entry moves into the lists above when a widget, animation or workspace needs it.

| Host entry | Reason |
|---|---|
| `wpmu.sleep` | Asynchronous delay. Cairn is synchronous. |
| `wm.requestShow` (`ui._raw.wm.requestShow`) | Asks the user to show a hidden panel. Cairn shows and hides windows with `wm.op` and `wm.show`. |
| `wm.bind` (`ui._raw.wm.bind`), `ui._raw.bind`, `ui._raw.setData` | Data bindings. Cairn sends bindings as `bind` operations inside `wm.patch`. |
| `ui._raw.mount`, `ui._raw.unmount` | The older surface path. Cairn creates windows with `wm.window` and frames with `wm.frame`. |
| `ui.imageInfo` | Cairn's Image passes `src` and `alt` and the host draws it. |
| `ui.panels`, `ui.focus`, `ui.menu.*`, `hints.*` | Window-manager chrome driven by the user. A workspace carries its own menus and keymap. |
| `wpmu.ui.el.*` other than `set` and `setState`, and `ui.el.batch` | The native element model. Cairn uses `abi.el.set` (which forwards to `host.ui.el.set`), and applies everything else with `wm.patch`. |
| `ui._raw.cmcpCheck`, `ui._raw.cmcpEval`, `cmcp.*` | The player's command protocol. |
| `display`, `supports` | Cairn detects animation through `abi.anim.available`. |
| `wpmu.front` | Cairn does not branch on the front end. |
| `clipboard.set` | No cairn widget copies text. |
| `store.*`, `store._ls.*`, `localStorage` | Cairn keeps its state in package data (`wm.data`). |
| `fs.*`, `fetch`, `http.request` | Cairn reads no files and makes no requests. |
| `perm.has`, `perm.request` | Cairn uses none of the package's permissions. |
| `events.on`, `events.off`, `events.raise` | Cairn's events arrive through `wm.on` and `callback`. |
| `gmcp.*` (other than `supportReport`), `session.*`, `input.*`, `line.*`, `triggers.*`, `items.*`, `stats`, `tf.eval` | The world, session, trigger and command layers. |
| `settings.*`, `pkg.settings.*` | A package reads its own settings and passes values to cairn. |
| `crypto.sha256`, `encoding.base64ToText` | Utilities for the package. |
| `pkg.asset`, `pkg.info`, `media.play`, `head.on`, `commands.add`, `session.send`, `cmcp.views.register`, `ui.notice` | Host stubs that throw today. `ui.notice` is covered by `wm.attention`, which the library does not call. |

## The contract

- The object shape is fixed: the nesting and the names above. A port provides the same shape.
- A port may add entries. The library uses only the ones above.
- An entry the host cannot provide is stubbed as described in Porting. It must still exist, unless
  the section above says it may be absent.
- Arguments are forwarded unchanged by the reference host. Return values are whatever the host
  returns; the library validates them only where it reads them, as the sections above state.

## Known gaps

Found while checking this document against the source. Each is a fact about the library or the
reference host, not a guess. "Fixed in this document" means the document now states the real
behaviour; the source is unchanged.

1. **`abi.timer.*`, `abi.el.bind` and `abi.wm.attention` are not called.** They are in the reference
   host and the old document, but no module in `src/` calls them. Listed above under "Entries the
   library does not call".
2. **`abi.el.setState` is never called.** The library tests its presence only (`Element.state`,
   `_mount`, `_node`). Its documented signature is unused.
3. **`abi.el` must be an object even when unused.** `_mount` and `_node` read `abi.el.setState` for
   every node, so a host without `el` fails on the first node.
4. **`abi.anim` must be an object.** `abi.anim.available` is read on every animation call.
5. **`abi.gmcp` must exist when a degrade happens.** `reportDegraded` reads `abi.gmcp.supportReport`
   without a guard. The reference host always supplies it; a port that omits `gmcp` fails on the
   first degraded widget or animation.
6. **`queueMicrotask` is required and is not in the ABI.** `flush`, `_sendStates` and the animation
   launch call it unguarded.
7. **States sent to the host are not translated.** `_sendStates` sends the overrides as the package
   wrote them (S8), with API names. The emulated hover path translates them through `_map` (for
   example `tooltip` becomes `tip`). A host that draws states and an emulated hover can therefore
   see different names for the same override.
8. **Node ids are not unique across trees.** Package-chosen ids can collide across windows, since
   `abi.anim.*` and `abi.el.set` name a node by id alone. A window's root node is `root:<key>`,
   where `<key>` is the window's `id` when the package gave one, else a generated key (`w<n>`), so
   two windows' roots differ (`src/window.ts`).
9. **A `nil` animation id finishes the handle.** If `abi.anim.tween` or `abi.anim.effect` returns
   `undefined` or `null`, the library finishes the handle at once and does not call
   `abi.anim.done`.
10. **Errors from `el.set` escape.** The call runs in a microtask, outside any catch.
11. **Support report items do not carry `lang`.** The library sends `{ kind, name, reason }` only.
12. **The catalogue's element kinds are not read.** The library uses only event names from
    `abi.catalogue()`. Nothing checks a widget name against the list, so an unlisted widget gets no
    catalogue events, silently.
13. **Workspace event types are not defined in the source.** The library handles `"command"` and
    passes others through. The host's full list is not in `src/`.
14. **Window-manager event kinds are not defined in the source.** The library reads `kind`,
    `detail`, `window` and `head`. The docstring of `wm.on` in `src/wm.ts` lists `screen`, `focus`,
    `theme` and `head`; `window` is used by the library for close events but is not in that list.
15. **Prompt and confirm settle on a nil return.** If the host returns nothing from
    `abi.workspace.call`, the promise settles at once with `null` or `false`. A host that calls
    back later must return a non-nil value (see `abi.workspace.call`).
16. **`inset` in ThemeSpec is never read.** Its shape and meaning are not defined in `src/`.
17. **`docs/conformance.md` stated `cairn.abi` as `1` (row 10.4, and the list of divergences).** Resolved:
    it now states `18`, the value in `src/version.ts` and `manifest.json`.
18. **The reference host's "Not in the ABI" table listed `wpmu.ui.el.*` as unused.** `abi.el.set`
    forwards to `host.ui.el.set`, and `abi.el.setState` to `host.ui.el.setState`. The table is
    corrected above.
19. **Whether the WaypointMU host defines `ui.el.setState` cannot be checked here.** The reference
    host decides at load (`typeof host.ui.el?.setState === "function"`). The library's behaviour
    follows that decision; this repository does not show it.
20. **The version history between 1 and 17 is not recorded.** Only the committed values exist (1, 17, 18).
21. **`docs/stubs.md` says "A port must provide every name in the ABI".** That is stricter than the
    list above. The minimum set is in Porting. `stubs.md` is not changed here.


## Compiled art, canvas and strict props (optional)

### `abi.canvas`, `abi.mudart`

`abi.canvas` is true when the client shows a `canvas` node's pictures (`wpmu.ui._raw.canvas()`). `abi.mudart.frame(source,
state)` and `abi.mudart.info(source)` are the host's reader of compiled art (`wpmu.ui._raw.mudart`); see mudart.md.
`abi.mudart` is `undefined` when the host has none. cairn-js reads no art itself.

### `abi.mud3d`

`load(source)`, `unload(id)` and optionally `configure(options)`: the host's own 3D renderer
(`wpmu.ui._raw.mud3d`), with the `mud3d` widget. `undefined` when the host has none; `cairn.mud3d` then raises
`UNSUPPORTED`. The full contract is in [mud3d.md](mud3d.md#host-abi).

### `abi.strictProps`

True when the host refuses a whole window for one property a widget does not have (WaypointMU with the canvas query).
cairn then fits stand-in widgets to what they take, leaves `toggle` off a toggle button and `alt` off a stack, and runs
a bound `show-if` in script.

## Layout, art parts and hits (proposed, optional)

These entries support `cairn.layout` (docs/layout.md). They are optional: a host without them is conforming, and cairn
degrades (docs/layout.md, section 10). They do not change the ABI version (18). Each is absent as a whole when the host
lacks it, and the library tests for it, as it does for `anim` and `el.setState`.

### `abi.xml`

Provided by the host as `wpmu.xml.parse(text)`. Returns the neutral DOM

```
{ name, attrs: {name: value}, attrOrder: [name], children: [ DOM | {text} ], text, line, col }
```

for the XML text, with comments dropped, CDATA as text and entities decoded. On a malformed text it throws an error that
carries `line` and `col`; the library re-raises it as `BAD_XML`. `abi.xml` is `undefined` when the host has no parser; the
portable scanner (`cairn.xml.parseScript`) is then used.

### `abi.layout`

Provided as `wpmu.ui._raw.layout.parse(xml)`. Returns the compiled layout (an object, or its JSON text) for a layout's XML
text, exactly as the layout compiler writes it. WaypointMU's engine already reads layout XML (`wpmu.ui.load`); this entry
exposes the result. `abi.layout` is `undefined` when the host has none. (It lives in `_raw` because `abi.install` copies the
library's own `layout` object onto `wpmu.ui`.)

### `abi.art`

Provided as `wpmu.ui.art`. `abi.art.available` is true when it exists.

| Entry | Arguments | Does |
|---|---|---|
| `part` | `(id, ref, attrs)` | Sets the attributes of the group `ref` of the art element `id`: `fill`, `stroke`, `opacity`, `text`, `x`, `y` (translate, art units), `rotate` (degrees about the group's centre), `scale`, `visible`, `width`, `height`. Unknown names are ignored. |
| `repeat` | `(id, ref, rows)` | The group `ref` is a template. Draws one clone per row, ids `<ref>-<key>`; a row is `{key, value, self?, parts?: [{ref, attrs}], clickable}`; `self` applies to the clone, `parts` to groups inside it. A call replaces the previous clones. The template itself is not drawn. |
| `hit` | `(id, ref, opts, callbackId)` | Makes the group clickable and keyboard-operable. `opts`: `hoverFill`, `downScale`, `name` (accessible name), `key` (keyboard letter), `value`. A second call for the same `ref` replaces the first. |
| `effect` | `(id, ref, name, opts)` | Plays a standard effect (GMCP+ 3.2.17) on the group; `opts.period`. Returns an id. |
| `stop` | `(effectId)` | Stops it. |

The `art` widget: a container with `src` (the drawing's path in the package) and `alt`. A child with the layout hint
`anchor: <group id>` takes that group's bounds. The widget's event is `hit`, sent to the callback the library registered
(`abi.callback`) as `{tree, node, name: "hit", value}` with `value = {ref, key, value, x, y}`; for a clone from `repeat`,
also `repeat` (the template's `ref`) and `value` (the row). `x` and `y` are in the drawing's units. Lengths written `"<n>u"` are
GMCP+ abstract units (a 1200-unit-wide base layout).

## Host services

The groups below are optional and add no required entry: a host that lacks one is still at the ABI version above, and
the library reports the ability as false and raises `UNSUPPORTED` from the call. They carry the host's own calls through
unchanged, for the package-facing services of [services.md](services.md): `abi.platform`, `abi.fs`, `abi.store`,
`abi.triggers`, `abi.line`, `abi.send`, `abi.session`, `abi.sessions`, `abi.gmcp.{on,off,get,tree,replayed,supports}`,
`abi.events`, `abi.perm`, `abi.worlds`, `abi.world`, `abi.screens`, `abi.bar`, `abi.menu`, `abi.arrangement`,
`abi.target`, `abi.exec`, `abi.dialog` and `abi.rawUi`. Their shapes are the table in services.md. A port to another
host provides the ones it can. `install(api)` does not publish the names `bar`, `menu`, `arrangement` and `target`
on the host's `ui` (WaypointMU's own `wpmu.ui` already has them).
