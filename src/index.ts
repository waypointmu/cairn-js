// SPDX-License-Identifier: GPL-3.0-or-later
//
// cairn: the object-oriented WaypointMU UI API (waypointmu docs/design/13-ui-api.md).
//
// A WindowManager per world holds Screens, which hold Windows, which hold Elements. The classes
// here are thin handles: window placement, z-order, focus, theme resolution, bindings and layout
// all live in Go (waypointmu/ui and ui/wm) behind the internal wpmu.ui._raw primitives, so every
// language and every display shares one state. Setting a property queues a patch; every handler
// (and every turn of the event loop) flushes its patches as one atomic update per tree. No
// JavaScript runs per frame: bound values are evaluated natively when data changes.
//
// This file is a script library (ruling R6): it is loaded from disk by lang/js, never compiled
// into a binary.
import "./version";
import { abi } from "./host";
import { abiVersion, version } from "./version";

declare function queueMicrotask(fn: () => void): void;

export { Canvas, Frame, Grid, Split, Stack, Tabs } from "./containers";
export { Off, UIEvent, batch, flush } from "./core";
export { Scope, arrangement, bar, chrome, client, command, dialog, events, exec, fs, game, gmcp, line, log, menu, msdp, native, overlay, perm, pkg, raw, scope, screens, session, sessions, store, target, timer, triggers, worlds } from "./services";
export { Computed, Verb, computed, data, verb } from "./data";
export { Child, Container, Element, Length, Size } from "./element";
export { from } from "./from";
export { Screen } from "./screen";
export { Theme, ThemeSpec, themes } from "./theme";
export { Band, Button, Console, ConsoleElement, Editor, Elbow, Gauge, Image, Input, Label, List, Map_, Menubar, Radar, Scene, Statusbar, Table, Tree } from "./widgets";
export { Surface, Window, WindowOptions } from "./window";
export { Widget, WidgetHandle, WidgetInfo, widget } from "./widget";
export { WindowManager, wm } from "./wm";
export { Workspace, WorkspaceSpec, workspace } from "./workspace";

import { Canvas, Frame, Grid, Split, Stack, Tabs } from "./containers";
import { batch, flush } from "./core";
import { Scope, arrangement, bar, chrome, client, command, dialog, events, exec, fs, game, gmcp, line, log, menu, msdp, native, overlay, perm, pkg, raw, scope, screens, session, sessions, store, target, timer, triggers, worlds } from "./services";
import { computed, data, verb } from "./data";
import { Container, Element } from "./element";
import { from } from "./from";
import { Screen } from "./screen";
import { Theme, themes } from "./theme";
import { Band, Button, Console, Editor, Elbow, Gauge, Image, Input, Label, List, Map_, Menubar, Radar, Scene, Statusbar, Table, Tree } from "./widgets";
import { Window } from "./window";
import { widget } from "./widget";
import { WindowManager, wm } from "./wm";
import { workspace } from "./workspace";

// ---------------------------------------------------------------------------------------------

import { Bar, Toggle, Log, Textport, Graph, Slider, Joystick, Lights, Viewscreen } from "./widgets";
import { anim, tween, effect, sequence, parallel, ease, EFFECTS, AnimHandle, reducedMotion } from "./anim";
import { CairnError, CairnUnsupported } from "./errors";
import { EASINGS } from "./ease";
import { layout } from "./layout";
import { xml } from "./xml";
import { mudart } from "./mudart";
import { mud3d } from "./mud3d";

/**
 * The feature sets this build claims (GMCP+ section 3.2.11). A set is claimed only when every part
 * of it is implemented and checked. None is claimed yet.
 */
export const features: Record<string, string> = {};

export { abiVersion, requiresEngine, version } from "./version";

export { layout, mud3d, mudart, xml };
export const svg = layout.svg;
export { Bar, Toggle, Log, Textport, Graph, Slider, Joystick, Lights, Viewscreen, anim, tween, effect, sequence, parallel, ease, EFFECTS, AnimHandle, CairnError, CairnUnsupported, EASINGS, reducedMotion };

const api = {
  version, abi: abiVersion, reducedMotion,
  Bar, Toggle, Log, Textport, Graph, Slider, Joystick, Lights, Viewscreen, anim, CairnError, CairnUnsupported, features,
  layout,
  svg,
  mudart,
  mud3d,
  xml,
  wm,
  widget,
  Stack,
  Grid,
  Split,
  Tabs,
  Frame,
  Canvas,
  Console,
  Label,
  Gauge,
  Button,
  Input,
  List,
  Tree,
  Table,
  Map: Map_,
  Radar,
  Image,
  Scene,
  Editor,
  Menubar,
  Statusbar,
  Elbow,
  Band,
  computed,
  verb,
  data,
  themes,
  workspace,
  from,
  batch,
  flush,
  log,
  timer,
  Scope, arrangement, bar, chrome, client, command, dialog, events, exec, fs, game, gmcp, line, menu, msdp, native, overlay, perm, pkg, raw, scope, screens, session, sessions, store, target, triggers, worlds,
  Element,
  Container,
  Window,
  Screen,
  Theme,
  WindowManager,
};
abi.install(api);
