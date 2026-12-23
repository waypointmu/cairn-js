# Host services

What a script needs from a client besides windows: what the client is, its log, files, the key/value store, timers,
game text, typed commands, triggers, GMCP, worlds, small panels, and running other code in groups that can be taken
back. A package calls these instead of `wpmu.<group>.<name>`, so a change of the host ABI needs a change in cairn only.
The names and their meaning are those of cairn-lua ([docs/services.md](../../cairn-lua/docs/services.md)); this page lists
the JavaScript forms and where they differ. Full signatures are in the [API reference](api/README.md)
([services](api/services.md)).

## The public API

| Name | Does | `wpmu` call it wraps |
|---|---|---|
| `cairn.client.info()`, `.can(a)`, `.runs(form)`, `.accepts(kind, role)`, `.capability(name)`, `.on("drop")`, `.off(h)` | what the client is and can do | the host's platform record |
| `cairn.log(level, text)` | the client's log | `wpmu.log.*` |
| `cairn.timer.after/every/cancel` | timers, in milliseconds | `wpmu.timer.*` |
| `cairn.fs.read/write/remove/list/dataDir` | the package's own files; Promises | `wpmu.fs.*` |
| `cairn.store.get/set/delete/keys` | the package's key/value store; Promises | `wpmu.store.kv.*` |
| `cairn.triggers.add/remove/enable` | triggers and aliases | `wpmu.triggers.*` |
| `cairn.line.text()`, `.gag()` | the line a trigger is handling | `wpmu.line.*` |
| `cairn.game.on/off/send/feed` | `line`, `prompt`, `input`, `connect`, `disconnect`; sending | triggers, `wpmu.events`, `wpmu.send`, `wpmu.session.feed` |
| `cairn.command.add/remove` | a word the player types, handled by the client | an alias trigger |
| `cairn.session.*`, `cairn.sessions.*` | game type, character, capture, other worlds' sessions | `wpmu.session.*`, `wpmu.sessions.*` |
| `cairn.gmcp.on/off/get/tree/replayed/send`, `.supports.add/remove` | GMCP | `wpmu.gmcp.*` |
| `cairn.msdp.on/off/get/send` | MSDP variables | `wpmu.msdp.*` |
| `cairn.pkg.settings.open(id?)` | pops up a package's settings dialog | `wpmu.pkg.settings.open` |
| `cairn.events.on/off` | the client's event bus | `wpmu.events.*` |
| `cairn.perm.has/request` | permissions | `wpmu.perm.*` |
| `cairn.worlds.list/get/getField/setField/gplus`, `.fields.register/unregister` | worlds | `wpmu.worlds.*`, `wpmu.world.gplus` |
| `cairn.screens.available/register/show/post/unregister` | pages the client shows for a package | `wpmu.screen.*` |
| `cairn.menu.section.set/remove` (also `order`, `group`, `icon`: the brand launcher's From packages), `cairn.chrome.commands.set/remove` (toolbar, menu and palette commands; hide built-ins), `cairn.chrome.info()` (platform, title bar, menu style, width class) | the launcher and the window chrome | `wpmu.ui.menu.section`, `wpmu.ui.commands`, `wpmu.ui.chrome` |
| `cairn.bar.set/remove`, `cairn.arrangement.*`, `cairn.target(address)` | the input bar, the client menu, arrangements, targets | `wpmu.ui.bar`, `.menu.section`, `.arrangement`, `.target` |
| `cairn.exec.run`, `cairn.dialog.*` | allowed programs, file panels | `wpmu.exec`, `wpmu.dialog` |
| `cairn.overlay({x,y,w,h,text,align,label})` | a small panel of plain text over the main view | a floating window (a degrade) |
| `cairn.scope(options)` | a group of things one piece of code made, removed by `release()` | the calls above |
| `cairn.native.install/has/remove` | the client's own package format | none a script can reach: `UNSUPPORTED` |
| `cairn.svg(props)` | a picture from SVG text | a canvas layer; a label without a canvas |
| `cairn.raw()` | the engine's raw window-manager and map-view primitives (`wpmu.ui._raw`) | `wpmu.ui._raw` |

`wpmu.ui` already has `bar`, `menu`, `arrangement` and `target` of its own, so `install` does not publish cairn's
wrappers of those names there. They are exports of the module (`import * as cairn from "cairn"`) as every other name is.

A group the host lacks raises `UNSUPPORTED`; `cairn.client.can(ability)` says beforehand. Ask about abilities in
preference to the client's name.

## Where the JavaScript form differs

- **Promises.** Calls that take time (`fs`, `store`, `session.capture`, `perm.request`, `screens.show`, `exec.run`,
  `dialog.readFile`) return a Promise, where cairn-lua takes an optional callback and otherwise waits.
- **`game.on("input")`.** A string returned is sent in place of the typed line (an alias rewrite). The host has no way
  to drop a line, so `false` leaves it alone and a warning is logged once; cairn-lua's host can drop it.
- **`scope`.** A JavaScript package runs in the engine's own sandbox, so cairn cannot give code an environment of its
  own: `cairn.scope({ contain: true })` (the default) raises `UNSUPPORTED`, and `contain: false` gives a scope that owns
  what it made through `on`, `after`, `every`, `command`, `overlay` and `own`, takes it back with `release()`, and logs
  callback errors (three in ten seconds turn a callback off). `scope.library("cairn")` is the library itself;
  `scope.load` raises `UNSUPPORTED`. `client.can("load")` and `can("contain")` are false.
- **`overlay`.** The WaypointMU client has no native panel (`abi.overlay` is absent), so a panel is a floating window
  with a label, and the degrade is reported, as in cairn-lua.
- **`fs`.** Files are the package's own folder (`wpmu.fs`); `dataDir()` raises `UNSUPPORTED` where the host does not
  name the folder.
- **`native`.** No installer of the client's own format is reachable from a script; the calls raise `UNSUPPORTED`.

## The ABI

Every group is optional and lives in `hosts/cairn.wpmu.js` (see [abi.md](abi.md#host-services)); each entry forwards its
arguments unchanged, so a package sees the same result through cairn as from `wpmu`.

| Entry | Contract |
|---|---|
| `abi.platform` | `{ name, version, accepts, capabilities }`: `waypointmu-client` for the graphical client, else `waypointmu-engine` |
| `abi.fs` | `read(path)`, `write(path, text)`, `remove(path)`, optional `list(path)`: Promises |
| `abi.store` | `get(key)`, `set(key, value)`, optional `delete(key)`, `keys(prefix)`: Promises |
| `abi.triggers` | `add(spec)`, `remove(handle)`, optional `enable(handle, on)` |
| `abi.line` | `text()`, `gag()` |
| `abi.send(text)` | send a line as typed |
| `abi.session`, `abi.sessions` | the session and other worlds' sessions, each function optional |
| `abi.gmcp.on/off/get/tree/replayed/send/supports` | GMCP, each optional |
| `abi.events`, `abi.perm`, `abi.worlds`, `abi.world`, `abi.screens`, `abi.exec`, `abi.dialog` | as named |
| `abi.bar`, `abi.menu.section`, `abi.commands`, `abi.chrome`, `abi.arrangement`, `abi.target` | the engine's `wpmu.ui` calls |
| `abi.rawUi` | `wpmu.ui._raw` |
