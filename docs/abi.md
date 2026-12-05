# The host ABI

The library touches the host only through one object, `abi`. A host provides it in a file
named `hosts/cairn.<host>.js`. The WaypointMU file is `hosts/cairn.wpmu.js`.

Every entry is a function that forwards its arguments unchanged to the host. The
library never depends on what the host does with them, only on the call shape.

## Entries

| Entry | Arguments | Host call | Used for |
|---|---|---|---|
| `abi.wm.op` | `(windowId, op, arg?)` | `raw.wm.op` | Window operations: title, surface, minimise, restore, maximise, raise, dock, float, tab, close, spec |
| `abi.wm.info` | `()` | `raw.wm.info` | Window-manager state: windows, screens, current screen, console, heads |
| `abi.wm.window` | `(spec, node)` | `raw.wm.window` | Create a window |
| `abi.wm.focus` | `(windowId, head)` | `raw.wm.focus` | Focus a window on a head |
| `abi.wm.frame` | `(screen, node)` | `raw.wm.frame` | Set a screen's frame |
| `abi.wm.tile` | `(screen, direction, windowIds)` | `raw.wm.tile` | Arrange windows on a screen |
| `abi.wm.show` | `(screen, head)` | `raw.wm.show` | Show a screen on a head |
| `abi.wm.screen` | `(name)` | `raw.wm.screen` | Create or select a screen |
| `abi.wm.patch` | `(tree, patches)` | `raw.wm.patch` | Apply one atomic batch of patches |
| `abi.wm.on` | `(handler)` | `raw.wm.on` | Subscribe to window-manager events |
| `abi.wm.attention` | `(windowId, level)` | `raw.wm.attention` | Flag a window that needs the user's eye; `clear` removes the flag |
| `abi.wm.data.get` | `(path)` | `raw.wm.data.get` | Read package data |
| `abi.wm.data.set` | `(path, value)` | `raw.wm.data.set` | Write package data |
| `abi.wm.theme.get` | `(name?)` | `raw.wm.theme.get` | A theme by name, or the current one |
| `abi.wm.theme.set` | `(name)` | `raw.wm.theme.set` | Make a theme current |
| `abi.wm.theme.register` | `(spec)` | `raw.wm.theme.register` | Add a theme |
| `abi.wm.theme.extend` | `(base, name, overrides)` | `raw.wm.theme.extend` | A new theme from a base |
| `abi.wm.theme.state` | `(name)` | `raw.wm.theme.state` | Switch the current theme's named state |
| `abi.anim.available` | (a flag) | `typeof raw.anim` | True when the host animates. wpmu does not yet: cairn degrades |
| `abi.anim.tween` | `(targetId, to, opts)` | `raw.anim.tween` | Start a tween; returns the host's animation id |
| `abi.anim.effect` | `(targetId, name, opts)` | `raw.anim.effect` | Start a standard effect; returns its id |
| `abi.anim.stop` | `(animationId, opts)` | `raw.anim.stop` | Stop an animation |
| `abi.anim.pause` / `abi.anim.resume` | `(animationId)` | `raw.anim.pause` / `resume` | Pause or resume |
| `abi.anim.done` | `(animationId, fn)` | `raw.anim.done` | Call `fn` once the animation finishes or stops |
| `abi.workspace.open` | `(spec, onEvent)` | `raw.workspace.open` | Open a workspace |
| `abi.workspace.call` | `(tree, operation, ...args)` | `raw.workspace.call` | An operation on an open workspace |
| `abi.catalogue` | `()` | `raw.catalogue` | The event catalogue: widget name to event names |
| `abi.callback` | `(fn)` | `raw.callback` | Register a callback with the host; returns an id |
| `abi.timer.after` | `(ms, fn)` | `host.timer.after` | Call `fn` once after `ms`; returns a handle |
| `abi.timer.every` | `(ms, fn)` | `host.timer.every` | Call `fn` every `ms`; returns a handle |
| `abi.timer.cancel` | `(handle)` | `host.timer.cancel` | Stop a timer made by `after` or `every` |
| `abi.log` | `(level, text)` | `host.log[level]` | Write to the host's log: `error`, `warn` or `info` |
| `abi.install` | `(api)` | `Object.assign(host.ui, api)` | Publish the library's public API on the host global |

The `timer` entries forward to the `wpmu` global (`host.timer`), not to the UI object: the host
defines its timers there, and the WaypointMU realm builds `setTimeout` and `setInterval` on them.
The `anim` entries are the host's animation surface: a host that lacks it sets `available` to
false, and cairn degrades (see stubs.md).

## The contract

- The object shape is fixed: the nesting and the names above. A port provides the same shape.
- A port may add entries, but the library uses only these.
- An entry that a host cannot provide follows [stubs.md](stubs.md). It must still exist.
- Arguments are forwarded unchanged. Return values are whatever the host returns, and the
  library validates them where it reads them.

## Not in the ABI

Host entries that cairn does not call. Each one was checked against the WaypointMU realm
(`lang/js/api*.go`, the `wpmu` global) and left out for the reason given. An entry moves into the
table above when a widget, animation or workspace needs it.

| Host entry | Reason |
|---|---|
| `wpmu.sleep` | Asynchronous delay. Cairn is synchronous; `timer.after` covers the delays it needs. |
| `wm.requestShow` (`ui._raw.wm.requestShow`) | Asks the user to show a hidden panel. Cairn shows and hides windows with `wm.op`. |
| `wm.bind` (`ui._raw.wm.bind`), `ui._raw.bind`, `ui._raw.setData` | Data bindings. Cairn sends bindings as `bind` operations inside `wm.patch` (element.ts), so the entry is not needed. |
| `ui._raw.mount`, `ui._raw.unmount` | The older surface path. Cairn creates windows with `wm.window` and frames with `wm.frame`. |
| `ui.imageInfo` | Reads an image's format and size. Cairn's Image passes `src` and `alt` and the host draws it. |
| `ui.panels`, `ui.focus`, `ui.menu.*`, `hints.*` | Window-manager chrome driven by the user (panel list, winnav, menu bar, hint service). A workspace carries its own menus and keymap in its spec. |
| `wpmu.ui.el.*`, `ui.el.batch` | The native element model. Cairn builds its own trees and applies each change atomically with `wm.patch`. |
| `ui._raw.cmcpCheck`, `ui._raw.cmcpEval`, `cmcp.*` | The player's command protocol. Not a UI concern. |
| `display`, `supports` | Capability queries. Cairn detects animation through `abi.anim.available` and degrades, so it needs no query. |
| `wpmu.front` | The front end's identity. Cairn does not branch on the front end. |
| `clipboard.set` | No cairn widget copies text. |
| `store.*`, `store._ls.*`, `localStorage` | Key-value and local storage for a package. Cairn keeps its state in package data (`wm.data`). |
| `fs.*` | Files in a package's space. Cairn reads no files; packages do. |
| `fetch`, `http.request` | Network I/O. Cairn does none; packages do. |
| `perm.has`, `perm.request` | Permissions for the package's own capabilities. Cairn uses none of them. |
| `events.on`, `events.off`, `events.raise` | The package event bus. Cairn's events arrive through `wm.on` and `callback`. |
| `gmcp.*`, `session.*`, `input.*`, `line.*`, `triggers.*`, `items.*`, `stats`, `tf.eval` | The world, session, trigger and command layers. A UI library has no use for them. |
| `settings.*`, `pkg.settings.*` | The player's and the package's settings. A package reads its own settings and passes values to cairn. |
| `crypto.sha256`, `encoding.base64ToText` | Utilities for the package. Cairn does not use them. |
| `pkg.asset`, `pkg.info`, `media.play`, `head.on`, `commands.add`, `session.send`, `cmcp.views.register`, `ui.notice` | Host stubs that throw today ("not implemented yet"). Cairn needs none of them. `ui.notice` is covered by `wm.attention`. |

