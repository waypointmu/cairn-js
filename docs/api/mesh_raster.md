# mesh_raster

Source: `src/mesh_raster.ts`.

## `Mesh`

*interface*

```ts
export interface Mesh {
```

## `Options`

*interface*

```ts
export interface Options {
```

## `Picture`

*interface*

```ts
export interface Picture {
```

## `camera`

*function*

The camera for a heading and elevation: right, up, dir (towards the viewer), the light and the scale of a W x H picture.


```ts
export function camera(W: number, H: number, heading: number, elevation: number, radius: number) {
```

## `render`

*function*

Draws the mesh. Returns the picture. flat-min is the default: face normals, no outline, no creases.


```ts
export function render(mesh: Mesh, opt: Options): Picture {
```
