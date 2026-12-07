# Layouts: loading GMCP+ layouts with cairn

A GMCP+ layout is XML (GMCP+ 3.2.2). A package author writes and hand-edits the XML. cairn turns it into
elements with its own constructors, so a script never has to read XML, parse the brace syntax (`{@Pkg:path}`),
or apply the fallback rules itself. This page is the reference for `cairn.xml` and `cairn.layout`.

**Status.** The layout grammar here includes proposed amendments to GMCP+ (A1 to A11).
They are proposals until the owner accepts them. Everything marked *proposed ABI* needs a host entry that does
not exist yet; cairn degrades without it (section 10) and says so through `supportReport`.

## 1. Three layers

```
XML text --cairn.xml.parse--> neutral DOM --cairn.layout.fromDOM--> compiled layout (JSON) --cairn.layout.load--> elements
```

| Layer | Call | Does |
|---|---|---|
| 1. Reader | `cairn.xml.parse(text)` | XML text to a neutral DOM. Uses the host's parser if the host offers one (`abi.xml.parse`, *proposed ABI*), else the portable scanner (`cairn.xml.parseScript`). |
| 2. Converter | `cairn.layout.fromDOM(dom)`, or `cairn.layout.parseXML(text)` for both | DOM to the compiled form, including the binding syntax. Its output is identical to the reference compiler's (`studio-compile`). |
| 3. Loader | `cairn.layout.load(compiled, opts)` | The compiled form to cairn elements, bindings, actions, palette, art, widgets and slots. |

`cairn.layout.loadSource({xml, compiled}, opts)` chooses the cheapest correct path through them (section 2).

The compiled form is plain JSON. A package may ship it beside the XML (layout compiler output), or only the XML.

## 2. `loadSource`: compiled, native or parsed

```js
const layout = cairn.layout.loadSource({ xml, compiled }, opts);
```

The compiled form is used when there is one, and the XML beside it is ignored (GMCP+ 3.3.3). With XML alone, the
host's reader (`abi.layout.parse`) is used if it has one, else the XML is parsed in script. `layout.source` says
which: `"compiled"`, `"native"` or `"parsed"`.

## 3. The neutral DOM (layer 1)

```js
{ name, attrs: {name: value}, attrOrder: [names], children: [ DOM | {text} ], text, line, col }
```

Comments and processing instructions are dropped. CDATA is text. Adjacent character data is one text node.
Whitespace-only text between elements is kept. Entities (`&lt; &gt; &amp; &quot; &apos;`, `&#N;`, `&#xH;`) are
decoded; line ends are normalised to `\n`. `line` counts `\n` from 1, `col` counts UTF-8 bytes from 1, and a
byte-order mark is not counted. Names are as written (`fspace.bar-list`, `a:b`): the reader does not interpret
prefixes (layer 2 keeps the local part, as the reference compiler does).

Errors are `CairnError` with code `BAD_XML` and `line`/`col`: unclosed or mismatched tags, an unquoted or
repeated attribute, `<` in an attribute value, an unknown entity, a second root, text outside the root, a DTD
(`<!DOCTYPE`, `<!ENTITY`, ...: no DTD and no external entities are read), depth over 64, text over 2 MiB.
A root that is not `<layout>` (or `<widget-defs>`) is `BAD_LAYOUT`.

The scanner is one pass, uses plain substring searches and byte tests, and has no regular expressions, so it
ports to any language (the Lua port is a line-for-line transcription). Vectors: `tests/vectors/xml-dom`.

### Timings (Node 22, V8, after warm-up)

Measured on the example packages' real layouts. The largest is `command.layout.xml`, 20.8 KB (the 70 KB figure
sometimes quoted is the compiled JSON, not the XML):

| | DOM only | DOM + conversion | `load` (build the elements) |
|---|---|---|---|
| command.layout.xml (20.8 KB) | 0.17 ms | 0.55 ms | 0.88 ms |
| tactical.layout.xml (4.6 KB) | 0.04 ms | 0.11 ms | 0.14 ms |
| chrome.layout.xml, the skin (4.7 KB) | 0.04 ms | 0.12 ms | 0.12 ms |

(Means over 300 runs after 200 warm-up runs; `load` is without a host, so only cairn's own work.)

About 38 MB/s through the DOM and conversion. An interpreter such as goja is slower than V8 by a large factor (not measured here; assume
10 to 50 times), so a 20 KB layout may take 6 to 30 ms and approach the 50 ms callback budget (3.3.12 rule 5).
For that case `cairn.layout.parseXMLChunked(text, budgetMs)` reads in slices:

```js
const h = cairn.layout.parseXMLChunked(xml, 10);
(function step() { if (!h.step()) return gnext.timer(50, step); layout = cairn.layout.load(h.result(), opts); })();
```

The conversion runs in the last step (about 0.4 ms on V8 for the largest layout).

## 4. The compiled form (layer 2 output)

```jsonc
{ "format": 1, "kind": "layout", "id": "tactical", "version": "1.0.0", "source": "layouts/tactical.layout.xml",
  "sourceFnv": "7f3a09bc", "art": "art/frame.svg",
  "tokens": { "radius": "22" },
  "palettes": { "by": {"pkg":"Space.Ship.Status","path":"alert"}, "default": "green",
                "sets": { "green": {"color.accent":"#ff9900"}, "red": {"color.accent":"#ff2a1f"} }, "edge": ["color.alert"] },
  "parts":   [ { "ref": "chrome_a", "fill": {"token":"color.chromeA"} } ],
  "hits":    [ { "ref": "alert_pill", "name": "Alert level", "on": [ {"event":"click","cmd":"alert.cycle"} ] } ],
  "animate": [ { "ref": "alert_edge", "effect": "pulse", "when": {"fn":"onAlert"}, "period": 1000 } ],
  "screens": [ { "id": "tactical", "title": "Tactical", "root": [ <node>, ... ] } ] }
```

A node: `{ w, id?, anchor?, props?: {name: value}, columns?: [{key,title}], on?: [action], children?: [node] }`.
A **value** is a plain string (fixed) or an object: `{bind:{pkg,path}}`, `{fn:name}`, `{token:name}`,
`{event:path}` (inside actions), and in widget definitions `{prop:name}` and `{row:field}`.
An **action**: `{ event, cmd?, args?, set?, to?, show?, emit? }`; in `args`, every whole-string placeholder is a
value object. Widget definitions compile to `{format, kind:"widget-defs", source, defs:[...]}` (section 8).

A screen with no nodes has `"root": []`, and a layout with no screen has `"screens": []`. A screen whose XML says
`textport="none"` carries `"textport": "none"` (the field is omitted otherwise); such a layout mounted outside a slot
is drawn all the same, and `TEXTPORT_NONE` is reported (section 9).

The binding syntax, exactly: `{@pkg:path}` (pkg has no `:` or `}`; the path may be empty), `{fn:name}` (a
JavaScript-style identifier), `{$event.a.b}`, `@color.x` or `@x` (no space, brace or colon; `@color.` takes anything),
`{@prop:x}` and `{@row:x}` in definitions. Anything else, including `{fn:bad name}`, stays a fixed string.

Amendment A11 adds, to a bound value, `filters` (`{@pkg:path|upper|%d}` is `{bind, filters:["upper","%d"]}`; a plain
`{@pkg:path}` has no `filters` key) and a template for a string that mixes text with bindings
(`{tpl:["SHLD ", {bind, filters}, "%"]}`). The path of a binding no longer contains `|`. The closed filters are `upper`,
`lower`, `%d`, `%.Nf` (N 0 to 6), `si:UNIT` and `default:TEXT`; **an unknown filter is not an error of the converter**: the
whole attribute stays a fixed string, as the reference compiler leaves it (section 9a). `<animate when-in="a b">` is
`"whenIn": ["a","b"]` on the animate entry. Templates also occur in `args`, `to` and `show` (every whole string of the
`args` JSON is parsed).

## 5. Mapping: compiled form to cairn calls

| Compiled | cairn |
|---|---|
| `vbox`, `hbox`, `stack` | `Stack({dir: "col"/"row"})` |
| `grid` (+ `cols`) | `Grid` |
| `tabs`, `frame` | `Tabs`, `Frame` |
| `label button bar gauge graph table list log slider toggle joystick lights radar viewscreen textport console input tree editor elbow band image scene` | the constructor of that name |
| `slot` | `cairn.layout.slot` (section 9) |
| a name in `cairn.layout.defineWidget` | an art element drawn from the definition (section 8) |
| any other name | its `fallback` list (3.2.5): the first name cairn can build; else a `Label` with the `label` or `text`. Reported once, `unsupported_widget` |
| node `id` | element id `<layoutId>:<id>`; without an id, `<layoutId>:<path>` (`0.1.2`). The layout's root has the id `<layoutId>` |
| `weight` | layout `grow` |
| `size` | `size.h` in a column, `size.w` in a row, as `"<n>u"` |
| `gap`, `pad` | layout `gap`, `pad`, as `"<n>u"` |
| `anchor` | layout hint `anchor: <group>` (the host puts the node on that art group's bounds) |
| `style` | prop `role` (themes style by role) |
| `show-if` fixed `true`/`false` | `visible` |
| `show-if` bound | `el.bind("visible", source)` |
| `columns` | prop `columns: [{key,title}]` |
| numbers and booleans | `gap pad size weight min max step samples value cols range scale period` are numbers when numeric; `selectable enabled readonly vertical follow wrap visible` are booleans when `true`/`false` |
| `{bind}` on wire data | `el.bind(prop, "gmcp:Pkg.path")` |
| `{bind}` on local data | `el.bind(prop, "data:Pkg.path")` |
| `{fn}` | `el.bind(prop, "data:_fn.<layoutId>.<name>")`, recomputed by `refresh` (section 6) |
| `{bind, filters}`, `{tpl}` | `el.bind(prop, computed(expr, vars))`, native when the host's expression language allows it; else script, via `data:_fn.<layoutId>._tN` (section 9a) |
| `{token}` | the palette's colour now, re-set when the palette changes |
| `on` | element listeners (section 7) |
| `palettes` | a `Palette` (section 8) |
| `parts`, `hits`, `animate` | art element calls (section 8) |

Units: `size`, `gap` and `pad` are GMCP+ abstract units (3.2.2), written `"<n>u"` for the host (*proposed*; cairn's own
`len()` writes numbers as cells, `"<n>c"`).

## 6. Data and `refresh`

* **Wire packages** (`Space.Ship.Status`, ...) are bound natively by the host: `gmcp:Pkg.path`.
* **Local packages** (amendment A1): `UI` (written by `set`), `Nav` (the views of a slot's layout), and anything a script
  publishes. Read as `data:Pkg.path`. A package is local when the compiled layout's `local` list names it, or it is
  `UI`, `Nav`, or was published before the layout loaded. `cairn.layout.publish(pkg, doc)` replaces a whole package
  (`data.set`) and schedules one refresh of every live layout. `cairn.layout.ui.set(path, value)` writes `UI`.
* **Functions** cannot be native expressions. Each `{fn:name}` value is computed by `opts.fns[name](data, arg)` in
  `Layout.refresh()` and written to the derived path `_fn.<layoutId>.<name>` **only when its JSON changed**. `data` is a
  snapshot: `data[pkg]` is the current document of any package (the packages the layout names are read up front, others
  when the function asks). Functions in `{fn}` bindings take no `arg`.
* **When it runs.** `refresh()` is synchronous and cheap; call it once per turn after data changes, or use
  `layout.watch(gnext)`, which subscribes `gnext.on("data", pkg, ...)` for every package the layout reads (plus
  `opts.reads`) and refreshes once per turn. `publish` and `ui.set` schedule a refresh themselves. Order inside one
  refresh: palette, derived values, package-drawn widgets, effects, shown child layouts.

## 7. Actions and events

An element's `on` entries become listeners. The event an action sees is `{ key, value, id, x, y }`:
`key` is the chosen row, contact or part (a list's item `key`/`id`/`name`, a string or number value, or a hit's
`value`), `value` is the widget's value (a number, an object, the row), `id` the node id, `x`/`y` the position of a click on
art in the art's units.

In `args`, `to` and `show`, a whole-string placeholder is replaced with its value, keeping its JSON type:
`{event:"key"}`, `{event:"value.yaw"}`, `{bind:{pkg,path}}` (`UI` included). `args` may itself be `{fn:name}`, called as
`fn(data, event)`. Then, per action:

| Field | Does |
|---|---|
| `set: "UI:path"`, `to` | `layout.ui.set(path, resolved to)`; a bare path counts as `UI` |
| `show` | `layout.show(view)` |
| `cmd`, `args` | `opts.send(cmd, args)`; the default is `gnext.send` if the script has one |
| `emit` | inside a widget definition: raises the event on the use node, whose own actions then run |

`Layout.event(node, name, {key, value, x, y})` raises an event as the host would (scripts, tests, a keyboard fallback).

## 8. Palettes, art, hits, widget definitions

**Palettes (A7).** `cairn.layout.palette(spec, tokens)` makes a `Palette`: `key`, `use(name)`, `resolved()`, `token(name)`,
`follow(token, fn)`, `recolour` (`full`, `edge`, `off`: the player's `alert_recolour`). Static tokens apply under every
palette; a palette overrides only what it names. A layout chooses its palette by the bound value in `palettes.by`
(`refresh` reads it). `opts.themeState: true` also calls the host's `wm.theme.state(name)`, since hosts already have named
theme states (`normal`, `red`).

**Art (A4, A5).** `cairn.layout.art({src, alt})` returns an `ArtElement`, a container: children with an `anchor` take
that group's bounds. Methods: `part(ref, attrs)` (`fill stroke opacity text x y rotate scale visible width height`),
`repeat(ref, rows)`, `hit(ref, opts, handler)` (`hoverFill downScale name key value`; returns a remover),
`groupEffect(ref, name, {period})` (returns a stopper), `fire(ref, extra)`, `parts(ref?)`. Everything set before
the element is mounted is applied at mount (parts merged per group, then the other calls in order). `cairn.layout.hit(art, ref, opts, handler)`
is the same as `art.hit`. A layout with `<art>` makes its root an `ArtElement`; `parts` become `part` calls (a token part is
re-set when the palette changes), `hits` become `hit` calls whose actions run with `{key: value ?? ref, id: ref, x, y}`,
`animate` entries play `cairn.anim.effect` on a node with that id, else `groupEffect` on the art group, while `when` is true.

**Compiled art.** Without `abi.art`, a host that has `abi.canvas` and `abi.mudart` (WaypointMU's graphical client)
draws the `.mudart` the layout or definition names: the element is a `canvas` node, parts, rows and hits go into the
host's reader, and children with an `anchor` sit on that layer's box. An `.svg` name means the `.mudart` beside it.
`opts.read(path)` reads the file for the host. A group effect on a compiled drawing is an animation of the part's
opacity.
See [mudart.md](mudart.md).

**Widget definitions (A5).** `cairn.layout.defineWidget(def)`, `defineWidgets(compiledOrXml)`:

```jsonc
{ "id": "fspace.scope", "fallback": "radar list", "art": "art/widgets/scope.svg",
  "props": [ {"name": "contacts", "default": "..."} ],
  "parts":   [ { "ref": "caption", "attrs": { "text": {"prop": "label"} } } ],
  "repeats": [ { "ref": "dot", "rows": {"prop": "contacts"},
                 "parts": [ {"attrs": {"x": {"fn":"dotX"}}}, {"ref": "dot-name", "attrs": {"text": {"row":"name"}}} ],
                 "on": [ {"event":"click","emit":"select"} ] } ],
  "hits": [ { "ref": "frame", "value": "frame", "on": [ {"event":"click","emit":"select"} ] } ] }
```

A node whose name is the definition's id becomes an `ArtElement` with `src` and `alt` only (when the host draws art, or has the
drawing's `.mudart`). The layout reads the use node's
props (`{bind}` values are resolved by the layout, not sent to the host), computes each part's attributes
(`{prop}`, `{row}`, `{bind}`, `{fn}` called as `fn(data, {prop, row, key, index, ref})`, `{token}`, or fixed) in
`refresh`, and calls `part`/`repeat` only when they changed. Rows are an array (keyed by `name`, else index) or an object keyed
by id, sorted numerically. A part with no `ref` inside a repeat sets attributes on the clone itself. A click on a clone
reaches the layout as a `hit` event with `{repeat, key, value}`; its `emit` runs the use node's actions.

## What a strict host is sent

WaypointMU refuses a whole window for one thing a widget does not have (`abi.strictProps`). There cairn maps each
such thing to the engine's equivalent where it has one, and otherwise leaves out that one thing: a window is never
refused. cairn-js and cairn-lua do the same, with the same codes.

Mapped, with no report: a `color` or `fill` the widget lacks goes into its `style`; `value` on a label without text
becomes `text`; `title` becomes `label`; `items`, `contacts` and `rows` become the widget's own `rows` or `nodes`; a
`log` or `console` with `rows` is the engine's `log` widget; a bound `style` is the `role`; a toggle's bound value is
its state and a slider's is its middle label; a graph is the engine's `graph`; a bound `show-if` is applied by
`refresh`; `follow="true"` is what a console does anyway; a screen deeper than the engine reads at once is sent in
pieces (Lua).

Each thing left out is reported once, as a support report item `{ kind = "feature", name = "<CODE> <subject>",
reason = "not_implemented" }` and a log warning `cairn.layout: <CODE> <subject>`.

| Code | Subject | Meaning |
|---|---|---|
| `PROP_DROPPED` | widget.prop | the widget has no such property |
| `VALUE_DROPPED` | widget.prop | the value has the wrong type or is not one of the allowed ones |
| `BIND_DROPPED` | widget.prop | the widget has no property the data could be bound to |
| `EVENT_DROPPED` | widget.event | an action on an event the widget does not raise |
| `REQUIRED_FILLED` | widget.prop | a required property was missing (a button's `text`) and was filled in empty |
| `CHILDREN_DROPPED` | widget | children of a widget that holds none |
| `NODE_FAILED` | widget | the widget could not be made; a label stands in |
| `DUPLICATE_ID` | layout:id | a repeated id; the later node was given another |
| `LAYOUT_NO_ID` | `layout` | the layout had no id; one was made (on every host) |
| `LAYOUT_NO_SCREEN` | layout id | no screen: an empty window |
| `TEXTPORT_NONE` | layout id | a `textport="none"` screen mounted outside a slot; the client supplies the text pane |
| `THEME_STATE_DROPPED` | palette name | the theme has no state of that name |
| `EFFECT_UNKNOWN` | effect | not one of the six standard effects (on every host) |
| `EFFECT_NO_TARGET` | ref | neither a node nor a part of the drawing has that name |
| `EFFECT_DROPPED` | widget.effect | the host would not animate that node |

An unknown widget is reported as before (`kind = "widget"`, `unsupported_widget`); one with children becomes a column
of them. Art that cannot be shown is `feature art`.

## The compiled form and the rules of GMCP+ ADR 0001

Both libraries do the same; the shared vectors check it.

| Rule | Behaviour |
|---|---|
| Carried members | `transitions`, `states`, `artStates`, `plays`, an animate's `on` and `for`, an action's `sound`, a repeat's `stepX` and `stepY`, a definition hit's `hoverFill` and `downScale`. `hit`, `svg-part`, `animate` and the others are collected wherever the XML puts them, a node or `<art>` included. |
| Filters | `map:KEY=VALUE,...,*=VALUE` joins the closed set. `{@row:}` and `{@prop:}` take filters. `{@row:}` in an action stays text: the row arrives as `$event.value`. |
| `repeat` | `step-x` and `step-y` offset each copy, in art units. |
| `art-state`, `play` | Set a state of a compiled drawing, or run one of its animations, while the condition holds. |
| Conditions | `true`, or a number other than zero (as text too); with `when-in`, one of the words, ignoring case. |
| Transitions, states | A transition on `show` runs at mount. Other triggers and `<state>` are not run, and are reported. |
| `sound` | `opts.sound(cue)`; without it, reported. |
| `show` | Fills the slot's region; from a view drawn in a slot, that slot. A layout with neither only calls `onShow`. |
| `textport="none"` | Never refused: mounted outside a slot it reports `TEXTPORT_NONE`. A layout with no screen is drawn empty. |
| Other files | `parseCatalogueXML` and `parseGmcpXML` give the compiled catalogue and `gmcp.json`. |
| Engine support | A filtered value is bound to the host's own expression functions where it lists them (`fmt`, `si`, `upper`, `lower`); `map` is computed by the library. Packages' routes, places, widget catalogue and the player's choices are the client's: cairn does not do them. |

## 9. Slots and views

`<slot region="main"/>` is a `Slot` (a column container). `layout.show(view)` loads the view's layout from `opts.views[view]`
(`CLayout` or `{layout, fns}`; once, then kept), fills every slot whose region is `main`, republishes `Nav` (`views: [{name,
title, active}]`, and `active: {name, title}` for the shown view; no `active` when the view is not in `opts.views`) and calls
`opts.onShow(view)`. A `show` action does the same. A screen with `textport="none"` mounted
outside a slot is not refused: `TEXTPORT_NONE` is reported and the client supplies the text pane.

## 9a. Filters, templates and `when-in` (amendment A11, proposal)

Display text binds straight to wire data: `SHLD {@Space.Ship.Status:shields_pct|%d|default:-}%`, `{@Nav:active.title|upper}
VIEW`, `{@Space.Power:pools.total_w|si:W}`. Semantics are the reference's (`internal/preview/template.go`): filters apply left
to right; a missing value is `""` for every filter except `default:TEXT`, which gives TEXT when the value is missing or
empty (so a `0` stays `0`); `%d` rounds half away from zero; `%.Nf` is fixed decimals (an exact tie rounds to even, as Go);
`si:UNIT` scales by 1000 up to `P`, one decimal, a trailing `.0` dropped: `6.4 GW`, `150 W`, `40 km`; a value that is not a
number is passed through unchanged by `%d`, `%.Nf` and `si`.

**Which path each use takes**

| Use | Path |
|---|---|
| a prop whose filters/template the host's expression language can express | **native**: `el.bind(prop, computed(expr, vars))`; no script runs |
| the same, but the language lacks a function the value needs | **script**: `refresh` renders the value with the same semantics and writes it to `data:_fn.<layoutId>._tN`, which the prop is bound to; reported once (`feature template`, `not_implemented`) |
| `args`, `to`, `show`, `when`, `hover-fill`, widget-definition attributes | **script**, at the moment of use (`Layout.resolve`), always |

**Native mapping.** `E` is the value so far; each distinct source is one var `v1`, `v2`, ... bound to `gmcp:<pkg>.<path>`
(wire) or `data:<pkg>.<path>` (a local package: `UI`, `Nav`, published).

| Filter | Expression | Needs |
|---|---|---|
| `upper`, `lower` | `upper(E)`, `lower(E)` | base |
| `%d` | `fmt(E, 0)`; without `fmt`: `str(round(E))` | `fmt`, or `str` and `round` |
| `%.Nf` | `fmt(E, N)` | `fmt` |
| `si:U` | `si(E, 'U')` | `si` |
| `default:T` | `(E == null \|\| E == '' ? 'T' : E)` | base (ternary) |

A template is the `+` concatenation of quoted literals and operands; it starts with `'' +` when it begins with a binding, so
two numbers are never added. Literals are single-quoted, `\` and `'` escaped with a backslash. A filtered binding alone is
the operand itself (no `''`). Exact expressions (vector `template-native`):

```
SHLD {@Space.Ship.Status:shields_pct|%d|default:-}%
  = 'SHLD ' + (fmt(v1, 0) == null || fmt(v1, 0) == '' ? '-' : fmt(v1, 0)) + '%'     v1 = gmcp:Space.Ship.Status.shields_pct
{@Space.Power:pools.total_w|si:W}      = si(v1, 'W')                                v1 = gmcp:Space.Power.pools.total_w
{@Nav:active.title|upper} VIEW         = '' + upper(v1) + ' VIEW'                   v1 = data:Nav.active.title
```

**What the host has.** cairn reads `abi.expr.functions` (an optional entry, provided as `wpmu.ui._raw.expr.functions`);
absent, the base set of the engine's native language (`waypointmu/ui/expr.go`) is assumed: `min max round floor ceil abs
pct str upper lower len`. That set has no `fmt` or `si`, so on such an engine `upper`, `lower`, `%d` and `default:` are
native and `%.Nf` and `si:` run in script. A newer engine lists `fmt`, `si`, `has` and `coalesce` too, and all of them are
native there (vectors `template-base-host`, `template-native`, `template-degraded`). `si:` gives one decimal, in script and in the engine.

**`when-in`.** `<animate when="{@p:x}" when-in="a b">` plays while the bound value, as text and ignoring case, is one of the
listed strings (a missing value never matches); without `when-in`, `when` is true/non-zero as before (vectors
`animate-when-in`, `animate-when-in-art`). Public helpers: `cairn.layout.renderTemplate(value, read)`,
`cairn.layout.templateExpr(value, funcs?, source?)`.

## 10. Host ABI additions (proposed) and degradation

All optional; the ABI version stays 18. With none of them, layouts still load: XML in script, art as a plain stack.

| Entry | Meaning |
|---|---|
| `abi.xml.parse(text)` | The host's XML parser, returning the neutral DOM, or throwing with `line` and `col`. Provided as `wpmu.xml.parse`. |
| `abi.layout.parse(xml)` | The host's layout reader, returning the compiled layout (object or JSON text). Provided as `wpmu.ui._raw.layout.parse`. |
| `abi.expr.functions` | The function names of the host's native expression language. Absent: the base set of `expr.go`. Provided as `wpmu.ui._raw.expr.functions`. |
| `abi.art.available` | The host draws SVG art with named groups. Provided as `wpmu.ui.art`. |
| `abi.art.part(id, ref, attrs)` | Sets attributes of the group `ref` of the art element `id`. |
| `abi.art.repeat(id, ref, rows)` | Clones the group `ref` per row: `[{key, value, self, parts:[{ref,attrs}], clickable}]`. The template is not drawn. Clone ids are `<ref>-<key>`. |
| `abi.art.hit(id, ref, opts, callbackId)` | Makes the group clickable (keyboard-operable, with `opts.name` as its accessible name). The host sends the `hit` event. |
| `abi.art.effect(id, ref, name, opts)`, `abi.art.stop(effectId)` | A standard effect on a group; returns an id. |
| node widget `art` | An art container: `src`, `alt`, children with layout `anchor`. Listens to `hit`. |
| `hit` event value | `{ref, key, value, x, y}`; for a clone also `repeat` (the template's ref). |
| length unit `u` | GMCP+ abstract units, for `size`, `gap`, `pad`. |
| layout hint `anchor` | The node takes the bounds of the named art group. |

| Missing | What cairn does |
|---|---|
| `abi.art` | An art element is a plain stack without a drawing; `part`, `repeat`, `hit` and `groupEffect` are kept and reported once (`feature art` / `feature hit`, `not_implemented`); `ArtElement.fire` operates hits from script. |
| a widget definition, no art and no `.mudart` | The definition's `fallback` list (`unsupported_widget`), with the node's props and the definition's prop defaults; a label or button without `text` shows `value`, else `label`. |
| a prop the stand-in widget lacks, on a host with `abi.strictProps` | Left out, reported (`feature <widget> <prop>`) and logged. |
| binding visibility (`abi.strictProps`) | A bound `show-if` is evaluated by `refresh` and the node is shown or hidden. |
| `abi.anim` | `cairn.anim` degrades to the end state (existing path). |
| a widget cairn cannot build | Its `fallback` names, else a label; reported once. |
| `abi.wm.theme.state` | `themeState` is ignored. |
| a function a filter needs in `abi.expr` | The value is computed in script (section 9a); reported once, `feature template`. |

## 11. Known gaps

* Composite widgets (`slider`, `joystick`, `lights`) build their own child elements with generated ids (`_button1`); only
  the root takes the layout's id and layout hints.
* `joystick`, `lights` and `viewscreen` still draw as text or a table (existing degradations).
* A function bound with `{fn}` runs on every `refresh`; keep it cheap (no timers or per-frame work: 3.2.17 rule).
* WaypointMU refuses a whole window for a property a widget does not have. Only stand-in widgets are fitted to it. A
  layout that gives a widget its own such attribute does not open there: for example `<log rows="...">` (cairn's log is a
  console, which has `lines`), `color` on a label, an unknown attribute, a button with no `text`, or a layout with no `id`.
  cairn-lua's loader is the same.

## 12. Worked example

```js
const spec  = { xml: readFile("layouts/tactical.layout.xml"), compiled: readJSON("layouts/tactical.layout.json") };
cairn.layout.defineWidgets(readFile("widgets/defs.xml"));
const layout = cairn.layout.loadSource(spec, {
  fns: { onAlert, shipSprite },                     // from scripts/js/main.js
  views: { tactical: tacticalLayout, flight: flightLayout },
  send: (verb, args) => gnext.send(verb, args),
});
cairn.wm.window({ id: "bridge", surface: "dock" }, layout.root);
layout.watch(gnext);                                // refresh once per turn on data
layout.show("tactical");
```

## 13. Tests and vectors

`node tests/xmldom.mjs`, `node tests/xml.mjs`, `node tests/layout.mjs`; `node tests/mudart.mjs` for art. The vectors are language-neutral JSON, shared with
the ports:

* `tests/vectors/xml-dom/*.json`: `{name, xml, expect: DOM}`, `{expectOk}`, or `{expectError:{code,line,col}}` (hand written).
* `tests/vectors/xml/*.json`: `{name, xml, expect: CLayout}` from the reference compiler (45 vectors: edge layouts incl. A11 filters, templates, `when-in`, and the real
  example layouts), `kind: "defs"` (widget definitions), `kind: "loadSource"` (`expectSource`), `kind: "error"`.
  Regenerate: `python3 tools/gen_xml_vectors.py <waypointmu-studio>`.
* `tests/vectors/layout/*.json`: a compiled layout, a recording host (`host.art`, `host.anim`), steps, and the exact
  normalised log of host calls (`window`, `patch`, `data.set`, `art.*`, `anim.*`, `report`, `send`, `show`). Written by
  `node tools/gen_layout_vectors.mjs`; the shape of the harness is in `tests/layout_harness.mjs`.
