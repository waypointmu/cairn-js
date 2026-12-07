# layoutxml

Source: `src/layoutxml.ts`.

## `fnv1a`

*function*

The 32-bit FNV-1a of the UTF-8 bytes of a text, as 8 lower-case hex digits. The staleness check of
`loadSource`: it compares a compiled layout with the XML it is meant to come from.

- `text`: The text.
- Returns: The hash.

```ts
export function fnv1a(text: string): string {
```

## `validFilter`

*function*

True when a filter is in the closed list of version 1: `upper`, `lower`, `%d`, `%.Nf` (N 0 to 6),
`si:UNIT`, `default:TEXT`, `map:KEY=VALUE,...,*=VALUE`.

- `f`: The filter text.
- Returns: Whether it is a known filter.

```ts
export function validFilter(f: string): boolean {
```

## `parseValue`

*function*

Parses the text of an attribute into a value: `{@pkg:path}`, a filtered binding `{@pkg:path|upper}`, a
template that mixes text with bindings (`{tpl:[...]}`), `{fn:name}`, `{$event.a.b}`, `@color.x`, or a
fixed string (returned as written, not trimmed). An unknown filter is not an error: the text stays fixed.

- `s`: The attribute text.
- Returns: A string or a value object.

```ts
export function parseValue(s: string): CValue {
```

## `parseDefValue`

*function*

`parseValue` for the attributes of a widget definition, which also read `{@prop:x}` and `{@row:x}`.

- `s`: The attribute text.
- Returns: A string or a value object.

```ts
export function parseDefValue(s: string): CValue {
```

## `parseXML`

*function*

Parses a layout's XML into the compiled form. The result equals what the reference compiler writes for the
same file (`sourceFnv` included, `source` taken from `opts.source`).

- `text`: The layout XML.
- `opts`: `source`: the file path to record.
- Returns: The compiled layout.
- Throws: {CairnError} `BAD_LAYOUT` for malformed XML (with line and column) or a root that is not `<layout>`.
```js
const spec = cairn.layout.parseXML(xmlText);
cairn.layout.load(spec, opts);
```

```ts
export function parseXML(text: string, opts: { source?: string } = {}): CLayout {
```

## `fromDOM`

*function*

Converts an XML DOM (layer 1, `cairn.xml.parse`, or any parser that makes the same shape) to the compiled
form, as the reference compiler does.

- `dom`: The root element.
- `source`: The file path to record, if known.
- `fnv`: The FNV-1a of the XML, if known.
- Returns: The compiled layout.
- Throws: {CairnError} `BAD_LAYOUT` for a root that is not `<layout>`.

```ts
export function fromDOM(dom: XNode, source = "", fnv = ""): CLayout {
```

## `ChunkedParse`

*interface*

A parse that can be resumed: each `step` reads for at most the budget.


```ts
export interface ChunkedParse {
```

## `parseXMLChunked`

*function*

Parses a layout's XML in slices, for a script that must stay under its callback budget (50 ms,
GMCP+ 3.3.12 rule 5). Call `step` from a timer until `done`; the conversion runs in the last step.

- `text`: The layout XML.
- `budgetMs`: The time one `step` may take.
- `opts`: `source`: the file path to record.
- Returns: A handle to resume.

```ts
export function parseXMLChunked(text: string, budgetMs = 10, opts: { source?: string } = {}): ChunkedParse {
```

## `parseWidgetDefsXML`

*function*

Parses a widget-definitions file into the compiled form, as the reference compiler does: definitions sorted
by id, art paths and fallbacks kept as written.

- `text`: The `<widget-defs>` XML.
- `opts`: `source`: the file path to record.
- Returns: `{format, kind: "widget-defs", source, defs}`.
- Throws: {CairnError} `BAD_LAYOUT` for malformed XML or a root that is not `<widget-defs>`.

```ts
export function parseWidgetDefsXML(text: string, opts: { source?: string } = {}): any {
```

## `parseCatalogueXML`

*function*

Parses a widget catalogue into the compiled form. A widget written without `<style>` has one style with the
id `default`.

- `text`: The `<widgets>` XML.
- `opts`: `source`: the file path to record.
- Returns: `{format, kind: "widget-catalogue", source, widgets}`.
- Throws: {CairnError} `BAD_LAYOUT` for malformed XML or a root that is not `<widgets>`.

```ts
export function parseCatalogueXML(text: string, opts: { source?: string } = {}): any {
```

## `parseGmcpXML`

*function*

Parses a package's `gmcp.xml` into the compiled form of `gmcp.json`.

- `text`: The `<gmcp>` XML.
- `opts`: `compiledNames`: write file names ending `.json`, as a packing tool does. Without it the names
are kept, for a client reading a package that has only the XML (3.3.3, the transition).
- Returns: The compiled form.
- Throws: {CairnError} `BAD_LAYOUT` for malformed XML or a root that is not `<gmcp>`.

```ts
export function parseGmcpXML(text: string, opts: { compiledNames?: boolean } = {}): any {
```
