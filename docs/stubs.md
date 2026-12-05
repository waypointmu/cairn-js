# Stubs and UNSUPPORTED

A port must provide every name in the ABI and in the library's interface. A port that cannot do
something provides a stub for it, never a missing name. The rule is the cairn section of the GMCP+
package specification (SPEC.3.PACKAGE.md, section 3.2.10, "Stubs").

Two kinds of stub:

1. **Raising stubs** are for calls that return a value or change state a package reads back. They
   throw `CairnUnsupported` (`code` `"UNSUPPORTED"`, with `name` and `feature`, and `cairnName` as
   the same value). No raising stub exists in this version: every name either works or degrades.
2. **Degrading stubs** draw something simpler, or nothing, and keep the end state. Each one is
   marked `@degrades` in the API reference.

## What degrades today

| Name | Degrades to | Feature set |
|---|---|---|
| `Joystick` | a label with the two readings (the host has no joystick) | widgets |
| `Lights` | a label with a marker per light (the host has no lights widget) | widgets |
| `Viewscreen` | a table of contacts (the host has no viewscreen widget) | widgets |
| `Slider` | a row of buttons and a label, so it always draws | widgets |
| `Bar`, `Toggle`, `Log`, `Textport`, `Graph`, `Radar` | host widgets: gauge, button with its toggle flag, console, console (id `textport`), graph, radar | widgets |
| `anim.*`, `element.animate`, `element.effect` on a host without animation | the end state at once; a done handle | animation |
| `el.state("hover", …)` on a host without element states (`abi.el.setState` absent) | the overrides on the hover event, restored on leave (emulated from the host's hover and leave events) | animation (states) |
| `el.state("down" \| "focus" \| "selected", …)` on a host without element states | no effect; the overrides are kept for a host that draws them | animation (states) |
| `cairn.reducedMotion()` on a host that does not report it | false | animation |

A degraded animation returns a handle that is already done, and `onDone` calls at once. The
host has no animation yet (`abi.anim.available` is false on wpmu), so every animation degrades there.

## Reports

Each degraded widget (`Joystick`, `Lights`, `Viewscreen`) and each animation with no host animation is
reported to the client once per library load, through `abi.gmcp.supportReport` (`kind` `widget` or
`feature`, reason `unsupported_widget` or `not_implemented`, pkg `""`). A host with no report entry
makes the call a no-op.

## Refusals (not stubs)

A call that names something outside the version-1 vocabulary is refused, never replaced:

| Error code | Raised by | When |
|---|---|---|
| `UNKNOWN_EASING` | `ease`, `anim.tween`, `element.animate` | a name outside the easing vocabulary, `steps(n)` with n outside 1 to 100, or a `cubic()` with a non-number |
| `UNKNOWN_EFFECT` | `anim.effect`, `element.effect` | a name other than the six effects |
| `UNSUPPORTED_PROPERTY` | `anim.tween`, `element.animate` | a property outside the animatable list (`x`, `y`, `w`, `h`, `opacity`, `scale`, `scaleX`, `scaleY`, `rotation`, `fill`, `stroke`, `glow`). GMCP+ 3.2.17 says such a tween is refused at load and reported; this runtime call refuses it with this code |
| `LIMIT_EXCEEDED` | `anim.tween`, `anim.effect`, `element.animate`, `element.effect` | a duration outside 0 to 5000 ms, or NaN |
| `UNKNOWN_STATE` | `el.state` | a state name outside hover, down, focus and selected |
| `UNKNOWN_ORIENTATION` | `Gauge`, `Bar` | an orientation other than `horizontal` or `vertical` |
| `TEXTPORT_ALWAYS_VISIBLE` | `Textport`, `textport.visible` | `visible: false`. The textport is always shown (GMCP+ 3.2.13); the host also ignores the attempt |
| `ABI_MISMATCH` (reason `abi_mismatch`) | the library, at load | the host's `abi.version` is not the ABI version the library needs (docs/abi.md). The library does not load |

## Feature sets

`features` (exported) lists the feature sets this build claims. It is empty: no set is claimed
until every part of it is implemented and checked (section 3.2.11, rule 1). A port with a
degrading stub in a set still may claim it when the degraded form is the specified fallback;
that decision is written in the set's entry here before it is made.
