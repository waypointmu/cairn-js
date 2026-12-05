# workspace

Source: `src/workspace.ts`.

## `WorkspaceSpec`

*interface*

What a workspace needs: an id, a title, menus, panes, status and a keymap.


```ts
export interface WorkspaceSpec {
```

## `Workspace`

*class*

A full-screen environment with panes, a status line and menus.


```ts
export class Workspace {
```

### `Workspace.elements`

The elements of the workspace's panes.


```ts
readonly elements:
```

### `Workspace.on`

Subscribes to the workspace's events.

- `ev`: The event name.
- `fn`: The listener.
- Returns: A function that removes the listener.

```ts
on(
```

### `Workspace.status`

Sets the status line text for a segment.

- `id`: The segment id.
- `text`: The text.

```ts
status(
```

### `Workspace.title`

Sets the workspace's title.

- `t`: The title.

```ts
set title(
```

### `Workspace.enable`

Enables or disables a menu command.

- `command`: The command.
- `on`: Whether it is enabled.

```ts
enable(
```

### `Workspace.focus`

Gives a pane the focus.

- `pane`: The pane's id.

```ts
focus(
```

### `Workspace.close`

Closes the workspace.


```ts
close(
```

### `Workspace.prompt`

Asks the player for a line of text.

- `label`: The question.
- `def`: The default answer.
- Returns: The answer, or null if the player cancelled.

```ts
prompt(
```

### `Workspace.confirm`

Asks the player to confirm.

- `text`: The question.
- Returns: True if the player confirmed.

```ts
confirm(
```

## `paneOf`

*function*



*Internal: not part of the public API.*

```ts
export function paneOf(p: any, els: Element[]): any {
```

## `workspace`

*function*

Opens a workspace: full screen in wpmu (F2 peeks at the game), a window or tab in the GUI.


```ts
export function workspace(spec: WorkspaceSpec): Workspace {
```
