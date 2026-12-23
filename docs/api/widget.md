# widget

Source: `src/widget.ts`.

## `widgetXml`

*function*



*Internal: not part of the public API.*

```ts
export function widgetXml(kind: string, s: any): string {
```

## `widgetDoc`

*function*



*Internal: not part of the public API.*

```ts
export function widgetDoc(kind: string, s: any): any {
```

## `templates`

*const*



*Internal: not part of the public API.*

```ts
export const templates = { widgetXml, widgetDoc, layoutId, dataName, windowId };
```

## `WidgetInfo`

*interface*

What the widget manager needs to know about a widget a script made. The field names are the engine's widget list's.


```ts
export interface WidgetInfo {
```

## `WidgetHandle`

*interface*

What `registerUserWidget` returns: the manager's side of one widget.


```ts
export interface WidgetHandle {
```

## `registerUserWidget`

*function*

THE HOOK. Every widget a script makes is registered through this one function, with its WidgetInfo, so the widget
manager can list it, dock it and switch it on and off per world. It is a no-op until the engine fills it with
`setRegistrar`: it then returns a plain handle, whose `toggle` runs the function the library gave to `onToggle`.

- `info`: The widget's info.
- Returns: The manager's handle for the widget.

```ts
export function registerUserWidget(info: WidgetInfo): WidgetHandle {
```

## `setRegistrar`

*function*

Fills the registration hook (the engine does this). A function that takes the WidgetInfo and returns the manager's
handle (or nothing); null puts the no-op back.

- `fn`: The registrar, or null.

```ts
export function setRegistrar(fn: ((info: WidgetInfo) => Partial<WidgetHandle> | void) | null): void {
```

## `header`

*function*

The `// @widget {json}` line to put at the top of a script so the widget manager takes its name, icon, dock and
suggestion rules from it (the manager's header route).

- `info`: A WidgetInfo, or the options of a widget (`title`, `icon`, `dock`, `rules`).
- Returns: The line, without a newline.

```ts
export function header(info: any): string {
```

## `Widget`

*class*

A widget a script made. Make one with `cairn.widget.log`, `text`, `bars`, `list`, `buttons` or `fromLayout`.
The same id again replaces it.


```ts
export class Widget {
```

### `Widget.id`

The id.


```ts
readonly id:
```

### `Widget.kind`

`log`, `text`, `bars`, `list`, `buttons` or `layout`.


```ts
readonly kind:
```

### `Widget.add`

Log: adds a line (a string, or `{text, who, before, time}`). @param line The line. @returns This widget.


```ts
add(
```

### `Widget.clear`

Log: removes every line. @returns This widget.


```ts
clear(
```

### `Widget.set`

Sets what the widget shows. Text: `set(text)`. Bars: `set(id, value, max?)` or `set({id: {value, max}})`.
Log: `set(lines)` replaces the lines. List: `set(rows)` is `rows(rows)`. From a layout: `set(name, doc)` republishes the
local data package `name`.

- Returns: This widget.

```ts
set(
```

### `Widget.rows`

List: replaces the rows (strings, or tables with `text` and any other fields). @param rows The rows. @returns This widget.


```ts
rows(
```

### `Widget.show`

Opens the window if it is closed. @returns This widget.


```ts
show(
```

### `Widget.hide`

Closes the window and keeps the widget: its sources go on feeding it, `show` opens it again. @returns This widget.


```ts
hide(
```

### `Widget.close`

Removes the widget: its window and every listener it made. @returns Nothing.


```ts
close(
```

### `Widget.on`

Listens to an event: `click` (a button, or a list row), `close` (`{reason}`: `user`, `closed`), `show` or `hide`.

- `ev`: The event.
- `fn`: The listener.
- Returns: This widget.
- Throws: UNKNOWN_EVENT

```ts
on(
```

### `Widget.layout`

The loaded layout while the window is open (its elements by id), else null. @returns The layout.


```ts
layout(
```

### `Widget.window`

The window while it is open, else null. @returns The window.


```ts
window(
```

### `Widget.info`

What the widget manager is told about this widget. @returns A new WidgetInfo.


```ts
info(
```

### `Widget.setInfo`

Changes what the manager shows: `title` (or `name`), `description`, `icon`, `rules`, `settings`, `version`.

- `patch`: The fields to change.
- Returns: This widget.

```ts
setInfo(
```

## `widget`

*const*

Real widgets in a few lines: `log`, `text`, `bars`, `list`, `buttons` and `fromLayout` each build the layout, open a
window, wire the sources and own the lifecycle (the same id again replaces the widget and its listeners).

```js
cairn.widget.log({ id: "ooc", title: "OOC", dock: "right", match: /^\[OOC\]/i });
```

```ts
export const widget = {
```
