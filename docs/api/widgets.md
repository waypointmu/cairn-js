# widgets

Source: `src/widgets.ts`.

## `ConsoleElement`

*class*

A console element. Adds `append` and `clear` to the base element.


```ts
export class ConsoleElement extends Element {
```

### `ConsoleElement.append`

Appends a line (spans and links are kept by the renderer).


```ts
append(
```

### `ConsoleElement.clear`

Removes every line.

- Returns: This console.

```ts
clear(
```

## `Console`

*function*

A scrolling text console.

- `p`: Props: `max` (lines kept), `follow`, `wrap`, `scrollback`.
- Returns: The console.

```ts
export function Console(p: Record<string, any> = {}): ConsoleElement {
```

## `Label`

*function*

A line of text.

- `p`: Props: `text`, `align`, `valign`.
- Returns: The label.

```ts
export function Label(p: Record<string, any> = {}): Element {
```

## `Gauge`

*function*

A gauge: a value against a range.

- `p`: Props: `value`, `min`, `max`, `text`, `vertical`.
- Returns: The gauge.

```ts
export function Gauge(p: Record<string, any> = {}): Element {
```

## `Button`

*function*

A pressable button.

- `p`: Props: `text`, `toggle`, `state`, `command` and `role`.
- Returns: The button.

```ts
export function Button(p: Record<string, any> = {}): Element {
```

## `Input`

*function*

A single-line input.

- `p`: Props: `value`, `placeholder` and `prompt`.
- Returns: The input.

```ts
export function Input(p: Record<string, any> = {}): Element {
```

## `rows`

*function*



*Internal: not part of the public API.*

```ts
export function rows(items: any, item: any): any {
```

## `List`

*function*

A list. `item` is a field name (for bound items: the engine shows it) or a function (static items).


```ts
export function List(p: Record<string, any> = {}): Element {
```

## `Tree`

*function*

A tree of expandable items.

- `p`: Props, including `items`.
- Returns: The tree.

```ts
export function Tree(p: Record<string, any> = {}): Element {
```

## `Table`

*function*

A table of rows and columns.

- `p`: Props: `items` (the rows), `columns`, `selectable`.
- Returns: The table.

```ts
export function Table(p: Record<string, any> = {}): Element {
```

## `Map_`

*function*

A map of the game's world. Named `Map_` because `Map` is the global.

- `p`: Props.
- Returns: The map.

```ts
export function Map_(p: Record<string, any> = {}): Element {
```

## `Radar`

*function*

A radar: contacts around a point. The host draws it natively (the `radar` widget).

- `p`: Props, such as `range` and `contacts`.
- Returns: The radar.

```ts
export function Radar(p: Record<string, any> = {}): Element {
```

## `Image`

*function*

A picture from the package.

- `p`: Props: `src`.
- Returns: The image.

```ts
export function Image(p: Record<string, any>): Element {
```

## `Scene`

*function*

A drawn scene, such as a sky or a starfield.

- `p`: Props.
- Returns: The scene.

```ts
export function Scene(p: Record<string, any>): Element {
```

## `Editor`

*function*

A multi-line text editor.

- `p`: Props: `value`, `lang`, `readonly`.
- Returns: The editor.

```ts
export function Editor(p: Record<string, any> = {}): Element {
```

## `Menubar`

*function*

A menu bar.

- `menus`: The menus.
- Returns: The menu bar.

```ts
export function Menubar(menus: any[]): Element {
```

## `Statusbar`

*function*

A status bar of segments.

- `segments`: The segments.
- Returns: The status bar.

```ts
export function Statusbar(segments: any[]): Element {
```

## `Elbow`

*function*

The themed corner of a frame.

- `p`: Props, such as `corner`.
- Returns: The elbow.

```ts
export function Elbow(p: Record<string, any> = {}): Element {
```

## `Band`

*function*

A themed band across a frame.

- `p`: Props, such as `role`.
- Returns: The band.

```ts
export function Band(p: Record<string, any> = {}): Element {
```

## `Bar`

*function*

A horizontal bar: one value against a maximum. A horizontal gauge on the host.

- `p`: Props: `value`, `min`, `max`, `label` and the rest of {@link Gauge}'s props.
- Returns: The bar.

```ts
export function Bar(p: Record<string, any> = {}): Element {
```

## `ToggleElement`

*class*

A two-state toggle. Its value is bound to the host button's `state`.


```ts
export class ToggleElement extends Element {
```

### `ToggleElement.value`

The toggle's value: true when it is down. Setting it sets the host button's `state`.


```ts
get value(
```

### `ToggleElement.value`

Sets the toggle's value.

- `v`: True to press it down.

```ts
set value(
```

### `ToggleElement.bind`

Binds the value to data or a computed value. It binds the host button's `state` ("down" for
true, "up" for false), through a native expression, so the host evaluates it.

- `prop`: `value`, or any other property as {@link Element.bind} takes it.
- `source`: The data source, or a computed value.
- Returns: This toggle.

```ts
bind(
```

### `ToggleElement.unbind`

Removes the binding of `value` (or of another property, as {@link Element.unbind}).

- `prop`: The property name.
- Returns: This toggle.

```ts
unbind(
```

## `Toggle`

*function*

A two-state toggle: a button with its toggle flag set.

- `p`: Props: `text`, `value` and the rest of {@link Button}'s props.
- Returns: The toggle.

```ts
export function Toggle(p: Record<string, any> = {}): ToggleElement {
```

## `Log`

*function*

A scrolling log of lines: a console on the host.

- `p`: Props, as {@link Console}.
- Returns: The log.

```ts
export function Log(p: Record<string, any> = {}): ConsoleElement {
```

## `TextportElement`

*class*

The textport: a console the client owns. It cannot be hidden.


```ts
export class TextportElement extends ConsoleElement {
```

### `TextportElement.visible`

Whether the textport is shown. It is always shown; setting it false throws.


```ts
get visible(
```

### `TextportElement.visible`

Sets whether the textport is shown. Only true is accepted.

- `v`: Must be true.
- Throws: {CairnError} `TEXTPORT_ALWAYS_VISIBLE` when false.

```ts
set visible(
```

## `Textport`

*function*

The player's text pane. The client owns it (GMCP+ section 3.2.13): a package may give it
placement hints, not change its behaviour. A console with the id `textport`. It is always shown:
`visible: false` throws `TEXTPORT_ALWAYS_VISIBLE`.

- `p`: Props, as {@link Console}.
- Returns: The textport.

```ts
export function Textport(p: Record<string, any> = {}): TextportElement {
```

## `GraphElement`

*class*

A line graph of recent samples: the host's `graph` widget. `value` is the list of samples, the
newest last; `min` and `max` set the scale.


```ts
export class GraphElement extends Element {
```

### `GraphElement.push`

Appends a sample and drops the oldest when the graph is full.

- `value`: The sample.
- Returns: This graph.

```ts
push(
```

### `GraphElement.set`

Replaces the samples.

- `samples`: The samples, oldest first.
- Returns: This graph.

```ts
set(
```

## `Graph`

*function*

A line graph of recent samples.

- `p`: Props, as {@link GraphElement}.
- Returns: The graph.

```ts
export function Graph(p: Record<string, any> = {}): GraphElement {
```

## `SliderElement`

*class*

A slider: a value in a range, with a minus button, the value and a plus button. Drawn from
buttons and a label, so it works on any host.

- **Degrades:** Built from a row of buttons and a label, so it always draws.

```ts
export class SliderElement extends Container {
```

### `SliderElement.value`

The current value.


```ts
get value(
```

### `SliderElement.set`

Sets the value, clamped to the range, and tells the listeners if it changed.

- `v`: The new value.
- Returns: This slider.

```ts
set(
```

### `SliderElement.bind`

Binds the value. A bound `value` drives the label's text, formatted with the step's decimals
(the label is the slider's readout). Setting the value by `set` still updates the label, and
the buttons count from the last value set, not the bound one.

- `prop`: `value`, or any other property as {@link Element.bind} takes it.
- `source`: The data source, or a computed value.
- Returns: This slider.

```ts
bind(
```

### `SliderElement.onChange`

Calls `fn` with the new value whenever it changes.

- `fn`: The listener.
- Returns: This slider.

```ts
onChange(
```

## `Slider`

*function*

A slider.

- `p`: Props, as {@link SliderElement}.
- Returns: The slider.

```ts
export function Slider(p: Record<string, any> = {}): SliderElement {
```

## `JoystickElement`

*class*

A two-axis joystick. There is no native joystick on the host, so it draws its two readings as
text. A package that needs a real joystick must give it a fallback (GMCP+ section 3.2.4).

- **Degrades:** Draws as the two axis readings as text.

```ts
export class JoystickElement extends Element {
```

### `JoystickElement.x`

The horizontal reading, from -100 to 100.


```ts
get x(
```

### `JoystickElement.y`

The vertical reading, from -100 to 100.


```ts
get y(
```

### `JoystickElement.set`

Sets both readings.

- `x`: The horizontal reading, -100 to 100.
- `y`: The vertical reading, -100 to 100.
- Returns: This joystick.

```ts
set(
```

## `Joystick`

*function*

A joystick.

- `p`: Props, as {@link JoystickElement}.
- Returns: The joystick.

```ts
export function Joystick(p: Record<string, any> = {}): JoystickElement {
```

## `LightsElement`

*class*

A panel of named lights, each on or off. There is no native lights widget, so it draws each
light as a text marker.

- **Degrades:** Draws each light as `●` (on) or `○` (off) in a label.

```ts
export class LightsElement extends Element {
```

### `LightsElement.set`

Turns a light on or off, adding it if it is new.

- `name`: The light's name.
- `on`: Whether it is on.
- Returns: This panel.

```ts
set(
```

### `LightsElement.get`

Whether a light is on.

- `name`: The light's name.
- Returns: True if the light is on.

```ts
get(
```

## `Lights`

*function*

A panel of named lights.

- `p`: Props, as {@link LightsElement}.
- Returns: The panel.

```ts
export function Lights(p: Record<string, any> = {}): LightsElement {
```

## `Viewscreen`

*function*

A forward view of contacts: a table of the contacts a view's data package provides. There is no
native viewscreen, so the contacts draw as a table, which every host can show.

- **Degrades:** Draws the contacts as a table (`contacts` rows), not as a drawn view.
- `p`: Props: `contacts` (the rows), plus the table's props.
- Returns: The viewscreen.

```ts
export function Viewscreen(p: Record<string, any> = {}): Element {
```
