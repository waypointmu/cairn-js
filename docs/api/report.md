# report

Source: `src/report.ts`.

## `reportDegraded`

*function*

Reports a degraded item to the client as `GNext.Support.Report` (through the host's
`gmcp.supportReport`, with pkg "" for the client as a whole).

- `kind`: The item kind: `widget` or `feature`.
- `name`: The item's name, such as `joystick` or `animation`.
- `reason`: The reason name, such as `unsupported_widget` or `not_implemented`.
*Internal: not part of the public API.*

```ts
export function reportDegraded(kind: "widget" | "feature", name: string, reason: string): void {
```
