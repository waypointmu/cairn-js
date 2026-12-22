# mud3dcamera

Source: `src/mud3dcamera.ts`.

## `View`

*interface*

```ts
export interface View {
```

## `Prims`

*interface*

The engine's primitives: the same names as the functions here, as the host has them.


```ts
export interface Prims {
```

## `MAG_STEPS`

*const*

```ts
export const MAG_STEPS = [1, 3, 10, 30, 100, 300, 1e3, 3e3, 1e4, 3e4, 1e5, 3e5, 1e6, 3e6, 1e7, 3e7, 1e8];
```

## `MARKER_PX`

*const*

A marker is drawn instead of a model under this many pixels.


```ts
export const MARKER_PX = 4;
```

## `bind`

*function*

Binds the engine's primitives. A function is asked at each call. null unbinds.


```ts
export function bind(prims: Prims | (() => Prims | null | undefined) | null): void {
```

## `bound`

*function*

True when the engine answers the calls.


```ts
export function bound(): boolean {
```

## `cameraFor`

*const*

The view of a mode for an own ship and a target (absolute bearing and mark, size in metres). null for "free".


```ts
export const cameraFor = pick("camera_for", (mode: string, own: any, target: any): View | null => localCameraFor(mode, own ?? {}, target ?? {}));
```

## `cameraFromFeed`

*const*

The view the viewscreen feed gives (view_bearing, view_mark and fov, the horizontal field).


```ts
export const cameraFromFeed = pick("camera_from_feed", (bearing: number, mark: number, fov: number): View => ({
```

## `magFov`

*const*

The horizontal field at a magnification: 2*atan(tan(base/2)/mag).


```ts
export const magFov = pick("mag_fov", localMagFov);
```

## `autoMag`

*const*

The magnification for a target that fills frac of the width (steps null is the engine's 17).


```ts
export const autoMag = pick("auto_mag", localAutoMag);
```

## `apparentPx`

*function*

Width in pixels of an object (diameter, metres) at a distance; Infinity at a distance of 0 or less (the engine's null).


```ts
export function apparentPx(w: number, size: number, dist: number, fov: number): number {
```

## `verticalFov`

*const*

The vertical field for a horizontal one on a w by h picture (the renderer takes the vertical).


```ts
export const verticalFov = pick("vertical_fov", localVerticalFov);
```
