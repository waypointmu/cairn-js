# m3b

Source: `src/m3b.ts`.

## `VERSION`

*const*

```ts
export const VERSION = 1;
```

## `RENDER_API`

*const*

```ts
export const RENDER_API = 1;
```

## `MAX_BYTES`

*const*

```ts
export const MAX_BYTES = 16 * 1048576;
```

## `MAX_MANIFEST`

*const*

```ts
export const MAX_MANIFEST = 256 * 1024;
```

## `MAX_SECTIONS`

*const*

```ts
export const MAX_SECTIONS = 256;
```

## `MAX_SECTION`

*const*

```ts
export const MAX_SECTION = 8 * 1048576;
```

## `MAX_VIEWS`

*const*

```ts
export const MAX_VIEWS = 64;
```

## `MAX_MAPS`

*const*

```ts
export const MAX_MAPS = 64;
```

## `FEATURES`

*const*

The features this reader knows: "1.0" for implemented, "planned" for reserved names.


```ts
export const FEATURES: Record<string, string> = {
```

## `isContainer`

*function*

True when the bytes start as a .m3b does.


```ts
export function isContainer(b: Uint8Array): boolean {
```

## `understands`

*function*

```ts
export function understands(name: string): boolean {
```

## `crc32`

*function*

```ts
export function crc32(b: Uint8Array): number {
```

## `sha256`

*function*

The SHA-256 of bytes, as 64 lower-case hex digits.


```ts
export function sha256(b: Uint8Array): string {
```

## `inflate`

*function*

Inflates zlib data. `max` is the most bytes it may produce. Throws "m3b: ..." for bad data.


```ts
export function inflate(s: Uint8Array, max: number = MAX_SECTION): Uint8Array {
```

## `Section`

*interface*

```ts
export interface Section {
```

## `MeshInfo`

*interface*

```ts
export interface MeshInfo {
```

## `Manifest`

*interface*

```ts
export interface Manifest {
```

## `View`

*interface*

```ts
export interface View {
```

## `MeshData`

*interface*

```ts
export interface MeshData {
```

## `OpenOptions`

*interface*

```ts
export interface OpenOptions {
```

## `File`

*class*

A read container: its manifest, and its sections opened one at a time.


```ts
export class File {
```

### `File.manifest`

```ts
readonly manifest:
```

### `File.size`

```ts
readonly size:
```

### `File.flags`

```ts
readonly flags:
```

### `File.verify`

```ts
readonly verify:
```

### `File.skipped`

```ts
readonly skipped:
```

### `File.skippedSections`

The sections this reader passed over (1-based section number to the reason).


```ts
skippedSections(
```

### `File.open`

Opens section i (counted from 1): its bytes, decompressed and, with verify, checked.


```ts
open(
```

### `File.recipe`

The recipe (.mud3de text). Throws when the file has none this reader understands.


```ts
recipe(
```

### `File.thumbnail`

The thumbnail PNG's bytes, or null.


```ts
thumbnail(
```

### `File.views`

The baked views in the file's order.


```ts
views(
```

### `File.view`

The compiled art of the view called `name`, as the decoded document.


```ts
view(
```

### `File.map`

The bytes of the map the recipe names by path.


```ts
map(
```

### `File.nearest`

The view closest to a heading and elevation (degrees) in the palette asked for ("" is the model's own).


```ts
nearest(
```

### `File.meshes`

The mesh sections this reader understands, in the file's order.


```ts
meshes(
```

### `File.mesh`

The mesh of a level of detail (the lowest the file holds when `level` is negative or undefined), or null.


```ts
mesh(
```

### `File.check`

Reads the file as a client would: every section and mesh, a stale mesh, the recipe's maps. Throws "m3b: ..." on
the first fault. Returns true.


```ts
check(
```

### `File.plan`

How a client draws this file (see planOf).


```ts
plan(
```

### `File.capabilities`

Which backend would show this file: { backend, max_level, angles, way }, or null when nothing can be shown.


```ts
capabilities(
```

### `File.info`

What a client can show from this file.


```ts
info(
```

## `parse`

*function*

Reads a container. Throws "m3b: ..." for anything that is not a good .m3b.
Options: verify (check the SHA-256 of the file and of each section when they are used), understands (the features).


```ts
export function parse(bytes: Uint8Array, opts: OpenOptions = {}): File {
```

## `Caps`

*interface*

```ts
export interface Caps {
```

## `Way`

*interface*

```ts
export interface Way { style: string; version: number; level: number; count?: number }
```

## `Reason`

*interface*

```ts
export interface Reason { style: string; feature: string; since: string; why: string }
```

## `Plan`

*interface*

```ts
export interface Plan { kind?: string; ways: Way[]; unusable: Reason[]; error?: string }
```

## `Capabilities`

*interface*

```ts
export interface Capabilities { backend: string; max_level: number; angles: string; way: Way }
```

## `LIBRARY_CAPS`

*const*

What the library's own backends can do with no native ABI: a baked mesh at level 0, baked views, text.


```ts
export const LIBRARY_CAPS: Caps = { recipe3d: false, mesh: true, mesh_level: 0, views: true, text: true };
```

## `planOf`

*function*

How a client draws a manifest (M3B.md, "Choosing how to draw"). Returns the plan; `error` only when nothing at all can be shown.


```ts
export function planOf(man: Manifest, caps: Caps = {}, skipped: Record<number, string> = {}): Plan {
```

## `planFromHeader`

*function*

The plan from the first 20 + manifest-length bytes alone: no section opened, no hash checked.


```ts
export function planFromHeader(bytes: Uint8Array, caps: Caps = {}): Plan {
```

## `m3b`

*const*

```ts
export const m3b = { parse, planFromHeader, planOf, inflate, sha256, crc32, isContainer, understands, FEATURES, LIBRARY_CAPS };
```
