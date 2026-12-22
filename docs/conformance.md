# Conformance to the cairn rules of GMCP+ 3.2

This records, rule by rule, how cairn-js meets the cairn parts of `gmcp-plus/SPEC.3.PACKAGE.md`:
section 3.2.4 (the core widget vocabulary), 3.2.10 (the standard library), 3.2.11 (feature sets),
3.2.13 (the text comes first, where it touches cairn), 3.2.17 (animation) and 3.2.18 (routes, regions
and reads, where they touch cairn).

**Status.** `conforms`: the code does it, and the evidence says where. `degrades`: the spec's degrading
form is used (a fallback or a no-op, with the end state kept). `divergent`: the code does not do what the
rule says; the row names why it is left. `not applicable`: the rule is for the client's renderer, a
package, or the host, and cairn has no part in it.

**Method.** Each rule was read against `src/` and `hosts/cairn.wpmu.js`, and checked with
`tests/behaviour.mjs` where a test exists. The host's widget catalogue was read from the WaypointMU
source (`waypointmu/ui/catalogue.go`, `catalogue_wm.go`), since the host is the one that draws. Where the
spec's table cites sections `6.x` (feature sets), those are read as the `3.2.x` sections they name.

**Checks, after the fixes in this pass:** `GOWORK=off go run ./tools/build wpmu`,
`node tests/smoke.mjs`, `node tests/behaviour.mjs`, `python3 tools/apidoc.py --strict`. All pass.

## Summary

Rules checked: **88**. Conform: **56**. Degrade as specified: **6**. Divergent: **2**. Not applicable to cairn: **24**.

| Section | Rules | Conform | Degrade | Divergent | Not applicable |
|---|---|---|---|---|---|
| 3.2.4 The core widget vocabulary | 19 | 14 | 3 | 0 | 2 |
| 3.2.10 The standard library (cairn) | 12 | 10 | 0 | 0 | 2 |
| 3.2.11 Feature sets | 4 | 4 | 0 | 0 | 0 |
| 3.2.13 The text comes first (where it touches cairn) | 9 | 1 | 0 | 0 | 8 |
| 3.2.17 Animation | 35 | 27 | 2 | 2 | 4 |
| 3.2.18 Routes, regions and reads (where they touch cairn) | 9 | 0 | 1 | 0 | 8 |

## 3.2.4 The core widget vocabulary

| # | Rule | Status | Evidence |
|---|---|---|---|
| 4.1 | `textport`: the player's text pane, no props or events | conforms | `Textport` (`src/widgets.ts`) is a console with id `textport`, which the host draws. Its client rules are 3.2.13. |
| 4.2 | `label`: `text` | conforms | `Label` (`src/widgets.ts`); the `text` accessor. |
| 4.3 | `bar`: `value`*, `max`, `label`; no events | conforms | `Bar` is a `Gauge` with `min` 0 and `max` 100, sent as the host props `min`, `max` and `orientation: "horizontal"` (`src/widgets.ts`). Fixed: `min` and `max` are props when they are numbers (`Element._apply`, test: "a gauge's max is a prop"). `label` shows as the text. Orientation name: L8, fixed. |
| 4.4 | `gauge`: `value`*, `max`, `label` | conforms | `Gauge` (`src/widgets.ts`). `label` shows as the text. Fixed: `min` and `max` numbers are props, not layout bounds. Orientation is `orientation` (`horizontal` or `vertical`), never `orient`; `vertical: true` sends `vertical`. Tests: "a gauge's max is a prop", "vertical sends orientation", "orient is never sent". |
| 4.5 | `graph`: `value`*, `min`, `max`, `samples`; no events | conforms | Fixed: `GraphElement` is the host's `graph` widget, with `value` a list of samples (newest last), and `value` may be bound. Test: "a graph is the host's graph widget", "a graph can be bound". It was a text label of block characters before. |
| 4.6 | `list`: `rows`*, `selectable`; event `select` | conforms | `List` (`src/widgets.ts`). The host catalogue has `list` with `rows` and the `click` and `select` events (`waypointmu/ui/catalogue.go`). |
| 4.7 | `table`: `rows`*, `columns`*, `selectable`; event `select` | conforms | `Table` (`src/widgets.ts`). The host catalogue has `table`. |
| 4.8 | `button`: `text`*, `enabled`; event `click` | conforms | `Button`. Fixed: the host's click is now `click`, not `press` (`uiToApi` in `src/core.ts`). A `press` listener still hears it (`Element._emit`). Test: "a button's event is click; press still hears it". |
| 4.9 | `toggle`: `text`*, `value`*; event `change` | conforms | `Toggle` is a `ToggleElement` (`src/widgets.ts`): a click emits `change` with a boolean. Its `value` is bound to the host button's `state`, mapped from the boolean by a native expression (`v ? "down" : "up"`). Tests: "a toggle's value sets the host state", "a bound value maps the boolean to up or down, natively", "a toggle emits change with a boolean". The expression is checked as text; the host evaluates it. The host's own `change` for a toggle is not forwarded: a package hears one change per click (test: "a package hears exactly one change per click"). |
| 4.10 | `slider`: `value`*, `min`, `max`, `step`; event `change` | conforms | `Slider` (`SliderElement.set`) emits `change`, and its plus and minus buttons work. `bind("value", source)` binds the label's text to `fmt(v, n)`, with `n` the step's decimals. Tests: "a slider's label shows the value formatted to the step's decimals", "a whole-number step formats with no decimals". Limit: the buttons count from the last value set, not the bound one. |
| 4.11 | `log`: `rows`*, `max`; event `select` | conforms | Fixed: `Log` maps `rows` to the console's `lines` (`src/widgets.ts`). A console has the `select` event. Test: "a log's rows show as its lines". |
| 4.12 | `joystick` (optional): two axes and a throttle | degrades | `Joystick` draws the two readings as a label (`src/widgets.ts`). The host has no joystick widget (not in `catalogue.go`). Test: "joystick clamps readings". |
| 4.13 | `radar` (optional): contacts around a point | conforms | `Radar` is the host's `radar` widget, which the host catalogue lists (`catalogue_wm.go`). Test: "the host draws the radar widget natively". |
| 4.14 | `lights` (optional): lights on or off | degrades | `Lights` draws a label with a marker per light (`src/widgets.ts`). The host has no lights widget. Test: "lights" set and get. |
| 4.15 | `viewscreen` (optional): forward view of contacts | degrades | `Viewscreen` draws a table of the contacts (`src/widgets.ts`). The host has `table`, not a viewscreen. |
| 4.16 | Every widget a client does not draw falls back (3.2.5) | conforms | The only widget names cairn sends for 3.2.4 are ones the host catalogue lists, or ones the library degrades itself (4.12, 4.14, 4.15). Cairn sends no `fallback` chain; the host applies 3.2.5 to nodes that carry one. |
| 4.17 | Game-specific widgets are not part of the vocabulary | conforms | The library defines no widget outside 3.2.4. |
| 4.18 | An optional widget drawn is listed in `GNext.Core.Client.widgets` | not applicable | The list is the host's, sent by the client. |
| 4.19 | A package that depends on an optional widget gives it a fallback | not applicable | A package rule. The library's own degrades (4.12, 4.14, 4.15) apply for cairn users. |

## 3.2.10 The standard library (cairn)

| # | Rule | Status | Evidence |
|---|---|---|---|
| 10.1 | A cairn version fixes the names, arguments and behaviour of its modules | conforms | `cairn.version` is `"0.9.7"` (`src/version.ts`, semver). Test: "cairn.version is semver". The cairn version changes with the library (docs/abi.md). |
| 10.2 | Clients should use cairn | not applicable | A suggestion, not a requirement on the library. |
| 10.3 | A port keeps the module names, arguments and behaviour of the interface version | conforms | `hosts/cairn.wpmu.js` is the only host file. The names of 3.2.4, and of `cairn.anim` in 3.2.17, all exist (test: "every cairn.anim name exists"). |
| 10.4 | A port binds to the client's ABI and declares the ABI version it was built against | conforms | The library declares the ABI version it needs (`cairn.abi` and `abiVersion`, 18) and checks the host's `abi.version` at load, before any module calls the host (`src/version.ts`). A mismatch throws `CairnError` `ABI_MISMATCH` with reason `abi_mismatch`. The engine requirement is in `manifest.json` (`requires.engine`, `>=0.1.0-beta9`), which the host checks at load. Tests: "cairn.abi is the ABI version the library needs", "the bundle carries one ABI version line", and the load of a bundle with `version: 2`, which is refused. |
| 10.5 | Every name in cairn's interface exists in every implementation | conforms | Fixed: `anim.stop`, `anim.pause` and `anim.resume` were missing; they are in `src/anim.ts` (`stop`, `pause`, `resume`) and the `anim` namespace. Test: "every cairn.anim name exists". |
| 10.6 | A raising stub raises `UNSUPPORTED` with `code`, `name` and `feature` | conforms | `CairnUnsupported` (`src/errors.ts`). Fixed: `name` is the cairn name (it was `cairnName` only). No raising stub is used. Test: the `CairnUnsupported` assertions. |
| 10.7 | A degrading stub does nothing, returns a no-op handle, and shows the end state at once | conforms | `doneNow` and the `_tweenFallback` path in `src/anim.ts`; `Element.effect` on a host without animation. Test: "degrades to the end state when the host has no animation". |
| 10.8 | A degrading stub is reported under 3.3.11 with reason `not_implemented` | conforms | Library side: a degraded stub reports itself through `gmcp.supportReport` (`src/report.ts`), with reason `not_implemented` for the animation fallback. The host forwards it to the client. Test: "a degraded item is reported once, with pkg \"\" for the client". |
| 10.9 | A port with a raising stub in a set does not claim the set | conforms | No raising stub; `features` is empty. |
| 10.10 | A client that does not claim a set meets 3.2.5 (fallbacks) | conforms | See 4.12, 4.14, 4.15 and 4.16. |
| 10.11 | A client reports every widget it cannot draw (3.3.11) | conforms | Library side: the widgets cairn draws as a fallback (`Joystick`, `Lights`, `Viewscreen`) are reported with reason `unsupported_widget`, once per library load. Test: the same report test as 10.8. |
| 10.12 | A package declares cairn and the client resolves it (3.3.10) | not applicable | A package and host rule. |

## 3.2.11 Feature sets

| # | Rule | Status | Evidence |
|---|---|---|---|
| 11.1 | All or nothing per version: a set is declared only when every part is implemented | conforms | `features` (`src/index.ts`) is empty. No partial set is declared. |
| 11.2 | Declared, not assumed: a set is never declared without being fully implemented | conforms | `features` is `{}`. Test: "no feature set is claimed yet". |
| 11.3 | Any subset is conforming | conforms | Nothing is declared, so the library is a conforming subset. |
| 11.4 | A declared set is verified by the conformance suite (O7) | conforms | Vacuously: nothing is declared. The suite (O7) is not in this repo; `tests/` are smoke and behaviour checks only. |

## 3.2.13 The text comes first (where it touches cairn)

| # | Rule | Status | Evidence |
|---|---|---|---|
| 13.1 | The textport is drawn on every screen | not applicable | The client draws the screen. `Textport` is a console the package may place. |
| 13.2 | A `side` hint on the textport, overridden by the player's setting | not applicable | Placement is the client's. `Textport` passes its props on unchanged. |
| 13.3 | Player settings `textport_default`, `textport_layout`, `textport_max_cols` | not applicable | Client settings. |
| 13.4 | The expand control and the `LOG` label | not applicable | Client chrome. |
| 13.5 | The textport animates between states; reduced motion makes transitions instant | not applicable | The client's transitions. A tween on the textport is advisory (17.26). |
| 13.6 | The screen-off key | not applicable | Client control. |
| 13.7 | No node may cover the textport or the input line | not applicable | Client layout. |
| 13.8 | The expanded, resting and screen-off states are remembered | not applicable | Client state. |
| 13.9 | A package cannot hide, disable or replace the textport or its controls | conforms | Library side: `Textport({visible: false})` and `textport.visible = false` throw `CairnError` `TEXTPORT_ALWAYS_VISIBLE` (`TextportElement`, `src/widgets.ts`). Tests: "a textport with visible false is refused", "setting a textport hidden is refused". The host also ignores the attempt: it does not hide the textport, whatever the package sends (host work, checked by the host agent). |

## 3.2.17 Animation

| # | Rule | Status | Evidence |
|---|---|---|---|
| 17.1 | Effects: the six (`sweep`, `pulse`, `blink`, `scan`, `shimmer`, `flicker`) | conforms | `EFFECTS` and `effect` (`src/anim.ts`). Another name raises `UNKNOWN_EFFECT`. Test: "effect", "wobble" refused. |
| 17.2 | Transitions: a change of properties over time | conforms | `tween` (`src/anim.ts`). `to` sets the target; the start is the current value, as the host applies it. |
| 17.3 | States (`<state>`: `hover`, `down`, `focus`, `selected`) | degrades | `el.state(name, props)` for hover, down, focus and selected (`Element.state`, `src/element.ts`). A host that draws states (`abi.el.setState` is present) gets the `states` map through `abi.el.set(name, {states})`, by element name. Without host support, hover is emulated: the overrides are applied on the `hover` event and the previous values restored on `leave`, through the element's own setter. Down, focus and selected have no effect without host support. Tests: "hover applies the hover overrides", "focus has no effect without host support", "leave restores", "a child's hover does not apply its container's hover state", "a host with states gets the states map through el.set". |
| 17.4 | Triggers: `on` = `show`, `hide`, `change`, `gmcp:<name>`, `expand`, `shrink`; `for` on an `<animate>` | divergent | The library subscribes to `change`, `show` and `hide` when the host lists them for a widget (the catalogue, `eventsOf`), and delivers them to listeners. Test: "the host's show, hide and change reach the element". Left: layout `on` triggers run in the host, which has not yet run them (host work). |
| 17.5 | Hook `on-finish` calls the function with the transition, as the same event as the handle's `onDone` | conforms | `AnimHandle.onDone` (`src/anim.ts`) fires on finish and on stop, the same event. The layout hook itself is the host's. |
| 17.6 | Hook `on-change` calls a function with `{from, to}` when a bound value changes | divergent | Library side: a `change` event reaches a listener when the host sends it (see 17.4). Left: `on-change` on a layout node is a host declaration, and the host does not yet send the change for a bound value. |
| 17.7 | `after` orders a transition after another | not applicable | A layout attribute, read by the host. The code equivalent, `sequence`, conforms (17.19). |
| 17.8 | `ms` from 0 to 5000, default 200 | conforms | `checkTween` and `checkMs` (`src/anim.ts`). NaN is refused (fixed). Tests: the LIMIT_EXCEEDED cases. |
| 17.9 | `ease` from the vocabulary, default `outCubic`; an unknown name is refused, never replaced | conforms | `DEFAULT_EASE` and `easeFn` (`src/ease.ts`). Test: `UNKNOWN_EASING` for `bogus`, `steps(0)`, `cubic(-,0,1,1)`. |
| 17.10 | `delay`, default 0 | conforms | `tween` forwards `opts.delay ?? 0`. |
| 17.11 | `loop` (count, or -1 for ever), default 0; `yoyo`, default false | conforms | `tween` forwards `loop ?? 0` and `!!yoyo`. The spec sets no range check, so none is made. |
| 17.12 | Animatable properties (version 1); any other is refused and reported | conforms | Fixed: `ANIMATABLE` in `checkTween` refuses other names with `UNSUPPORTED_PROPERTY` (this runtime call, as the brief asks). The refusal is not reported under 3.3.11 (L1). Test: "only the version-1 animatable properties". |
| 17.13 | The easing vocabulary: `linear`, `smooth`, the ten families in `in`, `out` and `inOut` | conforms | `EASINGS` (`src/ease.ts`). The formulas were checked by reading against the spec (Back with `c1` 1.70158 and `c3` = `c1` + 1; Elastic and Bounce standard). Tests check every name at 0 and 1, and sample values for `outCubic`, `inCubic`, `inOutSine`, `outBack`, `smooth`. |
| 17.14 | `steps(n)`, n from 1 to 100 | conforms | `easeFn`. Test: `steps(0)` refused, `steps(4)` at 0.5. |
| 17.15 | `cubic(x1,y1,x2,y2)`: x values 0 to 1, y values any number | conforms | `easeFn` and `cubicBezier`. Fixed: a non-number is refused. Test: "a cubic() easing with a non-number". |
| 17.16 | `cairn.anim.tween(target, to, opts)` returns a handle | conforms | `tween`. |
| 17.17 | `cairn.anim.effect(target, name, opts)` with `period` and `ms` | conforms | `effect`. Fixed: `ms` is bounded (over 5000 is refused). Test: "effect ms above 5000". |
| 17.18 | `cairn.anim.stop(handle, opts)`, with `finish` | conforms | Fixed: added (`stop` in `src/anim.ts`), with `AnimHandle.stop`. A handle not yet started jumps to its end state with `finish`. |
| 17.19 | `cairn.anim.pause(handle)` and `resume(handle)` | conforms | Fixed: added. A pause made before the start is applied at the start. Test: "a pause before the start is applied at the start". |
| 17.20 | `cairn.anim.sequence(h1, h2, ...)` runs handles one after another | conforms | Fixed: `sequence` holds the later handles until the one before finishes or stops (`_held`, `_launch` and `_begin` in `src/anim.ts`). Before, the handles all started at once. Test (live host): "a sequence holds the second handle until the first finishes". |
| 17.21 | `cairn.anim.parallel(h1, h2, ...)` runs handles together | conforms | `parallel`. |
| 17.22 | `cairn.anim.ease(name, t)` | conforms | `ease`. |
| 17.23 | A handle has `done` and `onDone(fn)` | conforms | `AnimHandle` (`src/anim.ts`). Test: "onDone after done calls at once". |
| 17.24 | `element.animate(to, opts)` and `element.effect(name, opts)` are sugar for the calls above | conforms | `Element.animate` and `Element.effect` (`src/element.ts`). The legacy four-argument `animate(prop, to, ms, ease)` is kept, as the spec says. |
| 17.25 | Times are milliseconds in every API | conforms | `ms` everywhere (`TweenOptions`, `EffectOptions`). |
| 17.26 | No script runs once per frame | conforms | No `setInterval`, `setTimeout` or `requestAnimationFrame` in `src/` (grep). The renderer steps the animations. |
| 17.27 | Rule 1: reduced motion completes every transition at once | conforms | Library side: `cairn.reducedMotion()` reads `reducedMotion` from the host's window-manager info (`abi.wm.info`), default false. When it is true, `tween` completes at once and `effect` ends at once, on the same path as a host without animation (`src/anim.ts`). Tests: "reduced motion completes a tween at once", "the host is not asked to animate under reduced motion", "cairn.reducedMotion() reads reducedMotion from the host's info". |
| 17.28 | Rule 2: a transition on the textport is advisory | not applicable | Client timing wins, in the client. |
| 17.29 | Rule 3: a data message applies at once, and a running `change` transition continues from the drawn value | not applicable | The host draws and applies data. `data.set` flushes first (`src/core.ts`). |
| 17.30 | Rule 4: no animation holds back input, output or the next frame | conforms | `tween` and `effect` return at once. Their host call starts at the end of the turn (`AnimHandle._launch`), with no `await` and no wait. |
| 17.31 | Rule 5: a `ms` above 5000 is refused | conforms | `checkMs` (fixed for NaN and for `effect`). |
| 17.32 | Rule 5: at most 64 transitions and states per layout | not applicable | Layout declarations, read by the host. |
| 17.33 | Rule 6: `after` and `sequence` express the same order; a stopped or finished handle releases the next | conforms | `sequence` and `AnimHandle.stop` (`_finish` releases the listeners). Test: "stopping the first handle starts the second". |
| 17.34 | A package cannot add an effect, an easing or a property | conforms | Closed vocabularies: `UNKNOWN_EFFECT`, `UNKNOWN_EASING`, `UNSUPPORTED_PROPERTY`. |
| 17.35 | A client without `animation` shows the end state at once and reports each declaration (3.3.11) | degrades | The end state is shown at once (`doneNow`, `_tweenFallback`), and the degraded declaration is reported as kind `feature`, name `animation`, reason `not_implemented` (`src/anim.ts`). Test: the same report test as 10.8. |

## 3.2.18 Routes, regions and reads (where they touch cairn)

| # | Rule | Status | Evidence |
|---|---|---|---|
| 18.1 | Routes match a place by `kind` and `id` | not applicable | Routes are declared in the package manifest and matched by the client. Cairn has no route API. |
| 18.2 | Regions show one view each, at the same time | not applicable | Client layout. |
| 18.3 | Specificity: `id`, then `priority`, then document order | not applicable | Client. |
| 18.4 | Removal is implicit | not applicable | Client. |
| 18.5 | A route names a view | not applicable | Client. |
| 18.6 | No match: only the textport is shown | not applicable | Client. |
| 18.7 | `reads` lists the data packages a view uses; the client subscribes when shown | not applicable | Subscriptions are the host's. Cairn forwards its `bind` sources unchanged. |
| 18.8 | `viewscreen` shows the contacts of the data package its view reads | degrades | `Viewscreen` draws the contacts the package passes, as a table (`src/widgets.ts`). The subscription and the event delivery are the host's. |
| 18.9 | The ship chrome is an ordinary view in a `chrome` region | not applicable | Client. |

## Divergences left

Each one needs host (Go) work or a spec decision. Where the library side is done, the entry says what the host still does.

- **L1. Reporting (3.3.11). Done on the library side.** Degraded widgets and the animation fallback are reported through `abi.gmcp.supportReport` (10.8, 10.11, 17.35). The host forwards the report as `GNext.Support.Report`.
- **L2. Versions. Done on the library side.** `cairn.version` `0.9.7`, `cairn.abi` 18, and the load-time `ABI_MISMATCH` check (10.1, 10.4). The engine requirement is in `manifest.json`; the host checks it at load. The rule is in docs/abi.md.
- **L3. States. Done on the library side.** `el.state` exists. Down, focus and selected have no effect until the host applies them (17.3). Hover is emulated; the host draws states when `abi.el.setState` is present.
- **L4. Triggers and change hooks. Library side done.** The library subscribes to `change`, `show` and `hide` when the host lists them (17.4, 17.6). Host work: the layout `on` triggers and `on-change` run in the host.
- **L5. Reduced motion. Library side done.** `cairn.reducedMotion()` reads the host's info; when true, tweens and effects complete at once (17.27). Host work: the info field `reducedMotion`.
- **L6. The textport cannot be hidden. Library side done.** `TEXTPORT_ALWAYS_VISIBLE` is thrown (13.9). The host also ignores the attempt. A spec decision on the code name is still open.
- **L7. Bound `value` on toggle and slider. Done.** A toggle binds its host button `state` (mapped from a boolean). A slider binds through its label (4.9, 4.10).
- **L8. Gauge orientation name. Done.** `orientation` is sent, never `orient` (4.3, 4.4).

## Feature sets: what must be true before each can be claimed

`features` stays empty. Nothing below is claimed now. The spec's table cites sections `6.x`; they are read as
the `3.2` sections named in brackets.

- **`layout`** (screens, nodes, bindings, variants; 6.2, 6.3). Needs the layout document loaded and drawn by the host, which is outside cairn, plus a cairn-side conformance check. Not assessed here.
- **`widgets`** (the core vocabulary; 6.4). Needs 4.1 to 4.11 to conform natively. Blocked by 4.9 and 4.10 (L7), and by the textport rule 13.9 (L6). The optional widgets are not needed for this set.
- **`fallbacks`** (fallback chains and text rendering; 6.5). Needs the 3.2.5 chain applied to every node, with a `fallback` attribute on nodes that cairn builds. Cairn builds none, so this needs a cairn API and the host's text rendering check.
- **`actions`** (`on` actions and keyboard operation; 6.6, 6.7). Not assessed in this pass: cairn has event handlers, not action declarations.
- **`panels`** (3.2.8) and **`frames`** (3.2.9). Not assessed in this pass. `Stack`, `Grid`, `Split`, `Tabs` and `Frame` exist; their rules were out of this task.
- **`animation`** (transitions, states, effects and the `cairn.anim` calls; 6.17). Needs all of the following, because the set is all or nothing: a host that animates (wpmu has none, so every effect and tween is a degraded stub, and the set would need the effects drawn); the host states (L3, the library side is done, down, focus and selected wait for the host); triggers and change hooks (L4, host work); reduced motion (L5, the host must report it); and the report of degraded declarations (L1). The `cairn.anim` calls, the easings and the properties conform already.


## 3.2.2 The layout document and 3.2.6 Actions (the layout loader)

Added with `cairn.layout` (docs/layout.md). Rows marked **proposal** test grammar from the proposed GMCP+ amendments
(A1 to A11), which is not in the specification until the owner accepts it. Evidence: `tests/xmldom.mjs`, `tests/xml.mjs`,
`tests/layout.mjs` and their vectors (`tests/vectors/`).

| # | Rule | Status | Evidence |
|---|---|---|---|
| 2.1 | A layout is XML with `format`, `id`, `version`, optional `<tokens>` and one or more `<screen>` | conforms | `cairn.layout.parseXML` and `fromDOM` read it; identical to the reference compiler on 40 vectors (`tests/xml.mjs`). |
| 2.2 | A bound attribute is a data path `{@Pkg:path}` or a function `{fn:name}`; no expression language | conforms | `parseValue` (src/layoutxml.ts); `{fn:bad name}` stays a fixed string (vector `e06-bindings`). |
| 2.3 | `<on event cmd args>` actions | conforms | `Layout._runActions`; vectors `table-select-placeholders`, `hit-part-native`. |
| 2.4 | `set {path, to}` sets client UI state | conforms | `cairn.layout.ui.set`; vector `table-select-placeholders` (data.set of `UI`). |
| 2.5 | `sound {cue}` action | divergent | Not read: the compiler and the loader carry `cmd`, `set`, `show` and `emit` only. Left until the sound map lands in cairn. |
| 2.6 | Every screen has exactly one textport | conforms | A `textport` widget is built as `Textport`. The `textport="none"` form (A6, **proposal**) is read into the compiled screen and enforced by `mount` (`TEXTPORT_REQUIRED`, `tests/layout.mjs`). |
| 2.7 | A node with `anchor` takes the bounds of the art group | degrades | Sent as the layout hint `anchor`. Conforms on a drawn canvas (compiled art, the frame's `boxes`; `tests/mudart.mjs`); a host that draws no art draws the node in flow. |
| 2.8 | `<svg-part ref fill>` recolours an art group | degrades | `ArtElement.part`; native with `abi.art`; drawn from the `.mudart` on a canvas host (`tests/mudart.mjs`); else kept and reported (`feature art`) (vectors `palette-native-art`, `palette-degraded-art`). |
| 2.9 | `<animate>` plays a standard effect while its condition holds | conforms | `cairn.anim.effect` on a node, `groupEffect` on an art group (vectors `animate-when`, `animate-art-group`). |
| 2.10 | A widget the client does not draw falls back (3.2.5) | conforms | `fallback` names, then a label; reported once (vector `fallback-widgets`). |
| 6.1 | `show-if` shows a node while the bound value is true | conforms | `visible` bound natively; vector `show-if-published-view`. |
| A1 | Client-local data packages `UI`, `Nav`, `gnext.publish` (**proposal**) | conforms | `layout.publish`, `layout.ui`, `Nav` republished by `show` (vector `slot-show`). |
| A2 | Event placeholders in `args`, `to`, `show`; `args` as `{fn}` (**proposal**) | conforms | Vector `table-select-placeholders`. |
| A3 | The `show` action (**proposal**) | conforms | Vector `slot-nav-action`. |
| A4 | `<hit>` regions on art (**proposal**) | degrades | `ArtElement.hit`, `fire` (vectors `hit-part-native`, `hit-part-degraded`). Keyboard operation is the host's. |
| A5 | `<widget-def>` package-drawn widgets (**proposal**) | degrades | `defineWidget`; native with `abi.art`, the declared fallback without (vectors `widgetdef-native`, `widgetdef-degraded`). |
| A6 | Slots and regions (**proposal**) | conforms | `Slot`, `Layout.show` (vector `slot-show`). |
| A7 | Palettes chosen by a bound value, `@color.x` tokens (**proposal**) | conforms | `Palette`; `full`, `edge` and `off` (vectors `palette-*`). |
| A9 | Compiled layouts, native/compiled/parsed loading (**proposal**) | conforms | `loadSource`, `parseXML`, `sourceFnv` (`tests/xml.mjs`). |
| A11 | Text templates and filters, `Nav:active`, `when-in` (**proposal**) | conforms / degrades | Native `computed` when the host's expression language has the functions, else script (`feature template`); vectors `template-native`, `template-base-host`, `template-degraded`, `template-actions`, `animate-when-in*`, `nav-active`; `tests/xml.mjs` e20 to e24. One difference from the paper text: an unknown filter leaves the attribute fixed (the reference compiler), not a load error. |


## Parity with cairn-lua (0.9.9)

The same public names in both libraries is the rule (see cairn-lua `docs/conformance.md`,
"Divergences from cairn-js"). Checked against cairn-lua 0.9.13:

- **`cairn.batch(fn)`** is new in 0.9.7. It runs `fn` and sends the changes it queued as one patch per
  tree when the outermost batch ends (batches nest; a throw still sends what was queued), as
  cairn-lua's does. `wm.batch(fn)` is the same call. Without it, JavaScript sends at the end of the
  turn. Test: `tests/behaviour.mjs`, "cairn.batch".
- **`cairn.reducedMotion()`** is in both libraries (cairn-lua gained it in 0.9.11) and both complete a
  tween or an effect at once under it.
- **The host services** (`client`, `log`, `fs`, `timer`, `game`, `command`, `overlay`, `scope`/`Scope`, `native`, `svg`
  and the groups that pass the host's calls through: `store`, `triggers`, `line`, `session`, `sessions`, `gmcp`,
  `events`, `perm`, `worlds`, `screens`, `bar`, `menu`, `arrangement`, `exec`, `dialog`, `target`, `raw`) are in both
  libraries since 0.9.9 ([services.md](services.md)). The forms that differ are listed there: Promises for callbacks,
  no containment of code, no way to drop a typed line, a floating window for `overlay`. Test: `tests/services.mjs`
  (cairn-lua: `tests/services.lua`, `tests/groups.lua`).
- **Only in cairn-lua**: the top-level aliases `cairn.tween`, `cairn.effect`, `cairn.sequence`, `cairn.parallel`,
  `cairn.ease`, `cairn.EASINGS`, `cairn.EFFECTS`, `cairn.AnimHandle` (cairn-js exports the same names as ES module
  exports of the entry and as `cairn.anim.*`).
- **Only in cairn-js**: `cairn.abi` (the JavaScript host ABI is an integer checked at load; the Lua host has none)
  and the type-only exports (`Off`, `UIEvent`, `Length`, `Size`, `Child`). `requiresEngine` is in both:
  `cairn.requiresEngine` is the same string, `">=0.1.0-beta9"` (JavaScript's `manifest.json` carries it as
  `requires.engine`); the ABI integer is `cairn.abi` here and `abiVersion` as a named export; the Lua library checks
  the engine through `requiresEngine` alone.

## Completeness checklist (cairn-js 0.9.9 against cairn-lua 0.9.13)

Done means both libraries offer the capability under the same name. Counted by group of the public API.

| # | Group | State |
|---|---|---|
| 1 | windows, window manager (`wm`, `Window`, `Screen`) | done |
| 2 | widgets (core and optional) | done |
| 3 | containers | done |
| 4 | data, `computed`, `verb`, `from` | done |
| 5 | themes | done |
| 6 | workspace | done |
| 7 | `anim`, easing, effects | done |
| 8 | layout, xml | done |
| 9 | mud3d, mudart, m3b, mesh raster (shared vectors in both repos) | done |
| 10 | `cairn.batch` | done (JS 0.9.7) |
| 11 | `cairn.reducedMotion` | done (Lua 0.9.11) |
| 12 | `cairn.log` | done (JS 0.9.8) |
| 13 | `cairn.timer` | done (JS 0.9.8) |
| 14 | `cairn.requiresEngine` | done (Lua 0.9.12) |
| 15 | `cairn.abi` | reason: the JavaScript host ABI is an integer checked at load; the Lua host has none |
| 16 | `cairn.client` (info, runs, accepts, capability, can, drop) | done (JS 0.9.9) |
| 17 | `cairn.fs` | done (JS 0.9.9; Promises) |
| 18 | `cairn.game` (on, send, feed) | done (JS 0.9.9; `false` cannot drop an input line) |
| 19 | `cairn.command` | done (JS 0.9.9) |
| 20 | `cairn.overlay` | done (JS 0.9.9; a floating window, as in Lua on this host) |
| 21 | `cairn.scope` and contained code | done (JS 0.9.9; JavaScript cannot contain code, so `contain` raises `UNSUPPORTED` and `contain = false` owns and releases what the scope made) |
| 22 | `cairn.native`, `cairn.svg` | done (JS 0.9.9; `native` raises `UNSUPPORTED` where the client has no installer a script can reach) |
| 23 | the pass-through groups: `store`, `triggers`, `line`, `session`, `sessions`, `gmcp`, `msdp`, `events`, `perm`, `worlds`, `screens`, `bar`, `menu`, `arrangement`, `exec`, `dialog`, `target`, `raw` | done (both 0.9.9 and 0.9.13) |

22 of 23 done, 1 with a written reason (`cairn.abi`), no gaps.
