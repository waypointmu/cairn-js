# Stubs and UNSUPPORTED

A port must provide every name in the ABI and in the library's interface. A port that cannot do
something provides a stub for it, never a missing name. The rule is the cairn section of the GMCP+
package specification (SPEC.3.PACKAGE.md, section 3.2.10, "Stubs").

Two kinds of stub:

1. **Raising stubs** are for calls that return a value or change state a package reads back. They
   throw `CairnUnsupported` (`code` `"UNSUPPORTED"`, with `cairnName` and `feature`). No raising
   stub exists in this version: every name either works or degrades.
2. **Degrading stubs** draw something simpler, or nothing, and keep the end state. Each one is
   marked `@degrades` in the API reference.

## What degrades today

| Name | Degrades to | Feature set |
|---|---|---|
| `Graph` | a label of block characters | widgets |
| `Joystick` | a label with the two readings | widgets |
| `Lights` | a label with a marker per light | widgets |
| `Viewscreen` | a table of contacts | widgets |
| `Slider` | a row of buttons and a label (always draws) | widgets |
| `Bar`, `Toggle`, `Log`, `Textport` | native host kinds (gauge, button, console) | widgets |
| `anim.*`, `element.animate`, `element.effect` on a host without animation | the end state at once; a done handle | animation |

A degraded animation returns a handle that is already done, and `onDone` calls at once.

## Feature sets

`features` (exported) lists the feature sets this build claims. It is empty: no set is claimed
until every part of it is implemented and checked (section 3.2.11, rule 1). A port with a
degrading stub in a set still may claim it when the degraded form is the specified fallback;
that decision is written in the set's entry here before it is made.
