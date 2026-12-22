# layout

Source: `src/layout.ts`.

## `CValue`

*type*

A value in the compiled form. A plain string is a fixed value. An object is one of `{bind:{pkg,path}}`,
`{fn:name}`, `{token:name}`, `{event:path}` (inside actions), or, inside a widget definition,
`{prop:name}` and `{row:field}`.


```ts
export type CValue = string | { bind?: { pkg: string; path: string }; filters?: string[]; tpl?: (string | { bind: { pkg: string; path: string }; filters?: string[] })[]; fn?: string; token?: string; event?: string; prop?: string; row?: string };
```

## `CAction`

*interface*

An action of the compiled form: what an element does when it raises an event (GMCP+ 3.2.6).


```ts
export interface CAction {
```

## `CNode`

*interface*

A node of a compiled screen. `w` is the widget name; `props` hold fixed and bound values.


```ts
export interface CNode {
```

## `CHit`

*interface*

A clickable group of the art (amendment A4).


```ts
export interface CHit {
```

## `CLayout`

*interface*

A compiled layout.


```ts
export interface CLayout {
```

## `WidgetDef`

*interface*

A package-drawn widget (amendment A5), as the compiler writes it.


```ts
export interface WidgetDef {
```

## `lookup`

*function*

Reads a dotted path ("warp.factor", "pools.0.name") from a document. @internal


```ts
export function lookup(doc: any, path: string): any {
```

## `rowList`

*function*

Rows of an array or an object keyed by id, as {key, value}; an array's key is a row's `name`, else its index. @internal


```ts
export function rowList(v: unknown): { key: string; value: any }[] {
```

## `publish`

*function*

Publishes a client-local data package (amendment A1): the document is readable by every layout's
bindings as `{bind:{pkg, path}}` and by functions in their `data` snapshot. It is never sent to the game.
Every live layout recomputes once, after the current turn.

- `pkg`: The package name. It must not be a package the script subscribes to.
- `doc`: The whole document; it replaces the previous one.
```js
cairn.layout.publish("View", { hullText: "HULL 92%" });
```

```ts
export function publish(pkg: string, doc: unknown): void {
```

## `ui`

*const*

The client's UI state, the local package `UI` (amendment A1). `set` is what the `set` action of a
layout does.


```ts
export const ui = {
```

## `Palette`

*class*

The token sets of a layout, chosen by a bound value, and the colours resolved from them. Static tokens
apply under every palette; a palette overrides only the tokens it names. `recolour` is the player's
`alert_recolour`: `full` applies the whole set, `edge` only the tokens marked as edge tokens, `off` none.


```ts
export class Palette {
```

### `Palette.recolour`

The player's `alert_recolour`: `full` applies the whole palette, `edge` only the edge tokens, `off` none.


```ts
recolour:
```

### `Palette.key`

The name of the palette in force.


```ts
get key(
```

### `Palette.keys`

The palettes' names.


```ts
keys(
```

### `Palette.use`

Chooses a palette by name; an unknown name chooses the default.

- `key`: The palette name, such as `red`.
- Returns: True if the colours changed.

```ts
use(
```

### `Palette.resolved`

Every token with its colour now.


```ts
resolved(
```

### `Palette.token`

The colour of one token now.

- `name`: A token name, such as `color.accent`.
- Returns: The colour, or undefined.

```ts
token(
```

### `Palette.follow`

Registers something that follows a token: `apply` is called now and whenever the colour changes.

- `token`: The token name.
- `apply`: Called with the colour.

```ts
follow(
```

## `palette`

*function*

Makes a palette from the compiled `palettes` entry.

- `spec`: `{by, default, sets, edge}`.
- `tokens`: The layout's static tokens.
- Returns: The palette.

```ts
export function palette(spec: NonNullable<CLayout["palettes"]>, tokens: Record<string, string> = {}): Palette {
```

## `PART_ATTRS`

*const*

The attributes a part takes (version 1).


```ts
export const PART_ATTRS = ["fill", "stroke", "opacity", "text", "x", "y", "rotate", "scale", "scaleX", "scaleY", "skewX", "skewY",
```

## `art`

*function*

Makes an art element.

- `props`: `src`, `alt`, and layout hints.
- Returns: The element.

```ts
export function art(props: Record<string, any> = {}): ArtElement {
```

## `hit`

*function*

Makes a hit region on an art element: sugar for `artElement.hit`.

- `a`: The art element.
- `ref`: The group's id.
- `opts`: See {@link ArtElement.hit}.
- `handler`: Called on a hit.
- Returns: A function that removes the region.

```ts
export function hit(a: ArtElement, ref: string, opts: { hoverFill?: string; downScale?: string; name?: string; key?: string; value?: string } = {}, handler: Handler = () => undefined): () => void {
```

## `Slot`

*class*

A place in a chrome layout where another layout is drawn (`<slot region>`). `fill` puts a layout's root
inside; `clear` empties it.


```ts
export class Slot extends Container {
```

### `Slot.region`

The region this slot shows (`main` unless the layout says otherwise).


```ts
readonly region:
```

### `Slot.content`

The layout drawn in the slot now, or null.


```ts
get content(
```

### `Slot.fill`

Draws a layout inside the slot, replacing what was there.

- `l`: The layout, or null to empty the slot.
- Returns: This slot.

```ts
fill(
```

## `slot`

*function*

Makes a slot.

- `props`: `region` and layout hints.
- Returns: The slot.

```ts
export function slot(props: Record<string, any> = {}): Slot {
```

## `defineWidget`

*function*

Registers a package-drawn widget: SVG art with named parts driven by the instance's props, by rows and by
functions. A layout node whose widget name is `def.id` is then drawn from it; on a host without art it is
drawn as the first of `def.fallback` that cairn can draw.

- `def`: The definition (see docs/layout.md for its fields).

```ts
export function defineWidget(def: WidgetDef): void {
```

## `widgetDefs`

*function*

The registered widget definitions' ids.

- Returns: The ids, in registration order.

```ts
export function widgetDefs(): string[] {
```

## `LayoutOptions`

*interface*

What a layout needs from the script that loads it.

- `data(pkg)`: the current document of a wire package (default: `gnext.data`).
- `fns`: the functions the layout names, `fn(data, arg)`.
- `send(verb, args)`: sends a command (default: `gnext.send`).
- `views`: the other layouts a `show` action or `Layout.show` can draw into a slot, by view name.
- `onShow(view)`: called when a view is shown.
- `themeState`: when true, a palette change also sets the host theme's named state of that name.
- `read(path)`: reads the layout's art files (default: the host reads them by path).


```ts
export interface LayoutOptions {
```

## `Layout`

*class*

A loaded layout: the element tree built from a compiled layout, with its bindings, actions, palette, art
and widgets live. Call `refresh` after data changes (or let `watch` do it).


```ts
export class Layout {
```

### `Layout.id`

The layout's id.


```ts
readonly id:
```

### `Layout.root`

The root element; add it to a window or a slot with `mount`.


```ts
readonly root:
```

### `Layout.reads`

The packages the layout reads.


```ts
readonly reads:
```

### `Layout.source`

Where the compiled layout came from: the host's parser, a compiled file, or script parsing of the XML.


```ts
source:
```

### `Layout.snapshot`

The snapshot a function receives: `data[pkg]` is the current document of any package, local or wire. The
packages the layout names are listed up front; any other package is read when the function asks for it.


```ts
snapshot(
```

### `Layout.resolve`

Resolves a compiled value now.

- `v`: The value.
- `ctx`: `{event, prop, row, key, index}`; the event of an action, or a widget part's context.
- Returns: The value.

```ts
resolve(
```

### `Layout.event`

Runs an element's event programmatically: the same path a host event takes. For scripts, tests, and a
keyboard fallback on a host without hit regions.

- `node`: The node's id as written in the layout (`hull`), or its path (`0.1`).
- `name`: The event name.
- `payload`: `{key, value, x, y}`.

```ts
event(
```

### `Layout.element`

Finds an element of the layout by the id written in the layout.

- `id`: The node id.
- Returns: The element, or undefined.

```ts
element(
```

### `Layout.refresh`

Recomputes everything that depends on data: the palette, colours that follow tokens, the values of
`{fn}` bindings, package-drawn widgets and effects. It runs once per call; script data changes should call it
once per turn (`watch` does). Values are written only when they changed.

- Returns: This layout.

```ts
refresh(
```

### `Layout.watch`

Subscribes the layout to a script's data events: every package the layout reads, and every local one,
refreshes it. Returns a function that removes the subscriptions.

- `g`: The script's `gnext` object (`gnext.on("data", pkg, fn)`, `gnext.off`).
- Returns: Stops watching.

```ts
watch(
```

### `Layout.show`

Shows another view (3.2.6): in the region of this layout's slot when it has one (`main` if one of its slots
is for `main`, else its first slot's region); else, for a layout drawn in a slot, in that slot's region;
else `onShow` alone is told, and the host of the layout replaces what it shows. The view is a layout of
`opts.views`; it is loaded once and kept. `Nav:views` is republished with the view marked active.

- `view`: The view's name.
- Returns: This layout.

```ts
show(
```

### `Layout.shown`

The view shown in the slot now, or null.


```ts
get shown(
```

### `Layout.palette`

The name of the palette in force, or null if the layout has none.

- Returns: The palette's name.

```ts
palette(
```

### `Layout.palettes`

The layout's palette object, or null.


```ts
get palettes(
```

### `Layout.mount`

Adds the layout's root to a container (a window or a slot).

- `target`: The container.
- Returns: This layout.

A layout whose screen says `textport="none"` that is not in a slot is mounted all the same and
`TEXTPORT_NONE` is reported: a screen is never refused, and the client supplies the player's text pane.

```ts
mount(
```

### `Layout.unmount`

Removes the layout's root from its container.

- Returns: This layout.

```ts
unmount(
```

### `Layout.destroy`

Stops effects, removes the root and forgets the layout.


```ts
destroy(
```

## `eventOf`

*function*

The event an action sees: `{key, value, id, x, y}`, from a cairn event. @internal


```ts
export function eventOf(e: any, el?: Element): { key: any; value: any; id?: string; x?: number; y?: number } {
```

## `renderTemplate`

*function*

Evaluates a filtered binding or a template (amendment A11) in script: the reference semantics, used for
action arguments and as the degrade path of a prop the host cannot evaluate natively.

- `v`: A compiled value: `{bind, filters}` or `{tpl}`.
- `read`: Reads `(pkg, path)` from the data; undefined when missing.
- Returns: The text.
```js
cairn.layout.renderTemplate({ tpl: ["SHLD ", { bind: { pkg: "S", path: "p" }, filters: ["%d"] }, "%"] }, (p, x) => doc[p][x]);
```

```ts
export function renderTemplate(v: any, read: (pkg: string, path: string) => unknown): string {
```

## `templateExpr`

*function*

The native expression of a filtered binding or a template, as `load` binds it: `{expr, vars}` for
`computed(expr, vars)`, or null when the host's expression language lacks a function the value needs.

- `v`: A compiled value: `{bind, filters}` or `{tpl}`.
- `funcs`: The function names of the host's expression language (defaults to the base set).
- `source`: Maps `(pkg, path)` to a source string; defaults to `gmcp:` for every package.
- Returns: The expression and its vars, or null.
```js
cairn.layout.templateExpr({ bind: { pkg: "Space.Power", path: "w" }, filters: ["si:W"] }, ["si"]);
// { expr: "si(v1, 'W')", vars: { v1: "gmcp:Space.Power.w" } }
```

```ts
export function templateExpr(v: any, funcs: string[] = BASE_FUNCTIONS, source: (pkg: string, path: string) => string = (pkg, path) => `gmcp:${pkg}${path ? "." + path : ""}`): { expr: string; vars: Record<string, string> } | null {
```

## `load`

*function*

Builds a layout from its compiled form.

The first screen becomes an element tree: containers (`vbox`, `hbox`, `grid`) become stacks and grids with
their weights, sizes, gaps and padding; widgets are made with cairn's own constructors; bound values are
bound natively (`gmcp:` for wire data, `data:` for local data) or, for `{fn}`, recomputed by `refresh` and
written to a derived `data:` path; actions become element listeners; a palette, art with parts and hit
regions, package-drawn widgets and slots are wired as described in docs/layout.md.

- `compiled`: The compiled layout.
- `opts`: What the layout needs from the script: `data`, `fns`, `send`, `views`, `onShow`.
- Returns: The loaded layout.
- Throws: {CairnError} `BAD_LAYOUT` for something that is not a compiled layout.
```js
const l = cairn.layout.load(JSON.parse(src), { fns: { onAlert }, views });
l.mount(win);
l.watch(gnext);
```

```ts
export function load(compiled: CLayout, opts: LayoutOptions = {}): Layout {
```

## `LayoutSource`

*interface*

What `loadSource` is given: the layout's XML, its compiled form, or both.


```ts
export interface LayoutSource {
```

## `loadSource`

*function*

Loads a layout from whichever form the package has:

1. the compiled form, when there is one: the XML beside it is ignored (GMCP+ 3.3.3);
2. else the XML, read by the host's own parser (`abi.layout.parse`) if it has one;
3. else the XML parsed in script (`parseXML`).

`Layout.source` says which path was taken.

- `src`: `{xml?, compiled?}`; `compiled` may be the object or its JSON text.
- `opts`: As for `load`.
- Returns: The loaded layout.
- Throws: {CairnError} `BAD_LAYOUT` when neither form is given; `BAD_XML` for malformed XML.

```ts
export function loadSource(src: LayoutSource, opts: LayoutOptions = {}): Layout {
```

## `SvgElement`

*class*

A script's own SVG on screen, made with `cairn.svg`.


```ts
export class SvgElement extends Element {
```

### `SvgElement.update`

Shows other SVG text in place of the old. @param svg A whole SVG document. @returns This element.


```ts
update(
```

## `svg`

*function*

A picture made of SVG text the script has, kept in proportion.

- `props`: The SVG, or `{ svg, alt, ... }` with layout hints.
- Returns: The element; `update(svg)` changes it.
```js
const pic = cairn.svg('<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>');
```
- **Degrades:** A label with the alternative text, on a host that cannot show SVG text.

```ts
export function svg(props: string | Record<string, any>): SvgElement {
```

## `defineWidgets`

*function*

Registers every definition of a widget-definitions file: its compiled form (`{kind: "widget-defs", defs}`) or
its XML (parsed in script).

- `src`: The compiled object, its JSON text, or the XML text.
- Returns: The ids registered.

```ts
export function defineWidgets(src: any): string[] {
```

## `layout`

*const*

The layout module's public names, as installed on the cairn object.


```ts
export const layout = {
```
