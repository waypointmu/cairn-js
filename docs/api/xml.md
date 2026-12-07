# xml

Source: `src/xml.ts`.

## `XText`

*interface*

A text node of the DOM. Adjacent character data (text, CDATA, entity expansions) is one node; comments and
processing instructions are dropped.


```ts
export interface XText {
```

## `XNode`

*interface*

An element of the DOM.

- `name`: the name as written (`fspace.bar-list`, `a:b`); the reader does not interpret prefixes.
- `attrs`: attribute values by name; `attrOrder`: the names in document order. A duplicate attribute is an error.
- `children`: child elements and text nodes in document order, whitespace-only text included.
- `text`: the element's own text, its text children joined.
- `line`, `col`: where its start tag begins; lines count `\n` from 1, columns count UTF-8 bytes from 1.


```ts
export interface XNode {
```

## `MAX_XML_CHARS`

*const*

The longest XML text read, in characters. The spec sets no layout limit; this reuses 3.3.2's 2 MiB module limit.


```ts
export const MAX_XML_CHARS = 2 * 1024 * 1024;
```

## `MAX_XML_DEPTH`

*const*

The deepest element nesting read.


```ts
export const MAX_XML_DEPTH = 64;
```

## `XmlError`

*class*

An XML error: code `BAD_XML`, with the position of the first problem.


```ts
export class XmlError extends CairnError {
```

### `XmlError.line`

The line, from 1.


```ts
readonly line:
```

### `XmlError.col`

The column in UTF-8 bytes, from 1.


```ts
readonly col:
```

## `utf8Bytes`

*function*

The number of UTF-8 bytes of text[a..b). @internal


```ts
export function utf8Bytes(text: string, a: number, b: number): number {
```

## `XmlScanner`

*class*

The scanner's state, so a read can pause and resume (see `layout.parseXMLChunked`).


```ts
export class XmlScanner {
```

### `XmlScanner.done`

True when the whole text has been read.


```ts
get done(
```

### `XmlScanner.result`

The root element, once `done`.


```ts
result(
```

### `XmlScanner.run`

Reads until `budgetMs` has passed (0: no limit) or the text ends. Returns true when finished.


```ts
run(
```

## `parseScript`

*function*

Reads XML text into the neutral DOM with the portable scanner, ignoring any host parser.

- `text`: The XML.
- Returns: The root element.
- Throws: {XmlError} `BAD_XML` with `line` and `col`.

```ts
export function parseScript(text: string): XNode {
```

## `parse`

*function*

Reads XML text into the neutral DOM. A host that provides `abi.xml.parse` (a proposed ABI entry) parses
natively; otherwise the portable scanner is used. Both return the same DOM.

- `text`: The XML.
- Returns: The root element.
- Throws: {XmlError} `BAD_XML` with `line` and `col`.
```js
const dom = cairn.xml.parse('<layout id="a"><label text="hi"/></layout>');
```

```ts
export function parse(text: string): XNode {
```

## `xml`

*const*

The XML reader's public names, as installed on the cairn object.


```ts
export const xml = { parse, parseScript, XmlError, MAX_XML_CHARS, MAX_XML_DEPTH };
```
