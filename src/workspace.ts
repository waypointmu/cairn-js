// SPDX-License-Identifier: GPL-3.0-or-later
// workspace: Workspaces: one full-screen environment for the front ends.

import { abi } from "./host";
import { Handler, Off, flush, raw, registry } from "./core";
import { Element, len } from "./element";

// ---------------------------------------------------------------------------------------------
// Workspaces: one full-screen environment for both front ends (11).

/**
 * What a workspace needs: an id, a title, menus, panes, status and a keymap.
 */
export interface WorkspaceSpec {
  id?: string;
  title: string;
  menus?: { label: string; items: { label: string; key?: string; command?: string; sep?: boolean }[] }[];
  panes: any;
  status?: Element | { id?: string; text: string }[];
}

/**
 * A full-screen environment with panes, a status line and menus.
 */
export class Workspace {
  private _handlers = new Map<string, Handler[]>();
  /**
   * The elements of the workspace's panes.
   */
  readonly elements: Element[] = [];
  constructor(readonly tree: string) {}

  /**
   * Subscribes to the workspace's events.
   * @param ev The event name.
   * @param fn The listener.
   * @returns A function that removes the listener.
   */
  on(ev: string, fn: Handler): Off {
    let l = this._handlers.get(ev);
    if (!l) {
      l = [];
      this._handlers.set(ev, l);
    }
    l.push(fn);
    return () => {
      const i = l!.indexOf(fn);
      if (i >= 0) l!.splice(i, 1);
    };
  }

  _event(e: { name: string; value: any }): void {
    const type = e.name.replace(/^workspace\./, "");
    const evt: any = { type, value: e.value, command: type === "command" ? e.value : undefined };
    for (const fn of this._handlers.get(type) || []) fn(evt);
  }

  find<T extends Element = Element>(id: string): T | undefined {
    return registry.get(id) as T | undefined;
  }

  /**
   * Sets the status line text for a segment.
   * @param id The segment id.
   * @param text The text.
   */
  status(id: string, text: string): void {
    abi.workspace.call(this.tree, "status", id, text);
  }
  /**
   * Sets the workspace's title.
   * @param t The title.
   */
  set title(t: string) {
    abi.workspace.call(this.tree, "title", t);
  }
  /**
   * Enables or disables a menu command.
   * @param command The command.
   * @param on Whether it is enabled.
   */
  enable(command: string, on: boolean): void {
    abi.workspace.call(this.tree, "enable", command, on);
  }
  /**
   * Gives a pane the focus.
   * @param pane The pane's id.
   */
  focus(pane: string): void {
    abi.workspace.call(this.tree, "focus", pane);
  }
  /**
   * Closes the workspace.
   */
  close(): void {
    abi.workspace.call(this.tree, "close");
  }
  /**
   * Asks the player for a line of text.
   * @param label The question.
   * @param def The default answer.
   * @returns The answer, or null if the player cancelled.
   */
  prompt(label: string, def = ""): Promise<string | null> {
    flush();
    return new Promise((resolve) => {
      const r = abi.workspace.call(this.tree, "prompt", label, def, (v: string, ok: boolean) => resolve(ok ? v : null));
      // A host that returns nothing did not show the prompt: it is cancelled at once.
      if (r === undefined || r === null) resolve(null);
    });
  }
  /**
   * Asks the player to confirm.
   * @param text The question.
   * @returns True if the player confirmed.
   */
  confirm(text: string): Promise<boolean> {
    flush();
    return new Promise((resolve) => {
      const r = abi.workspace.call(this.tree, "confirm", text, (ok: boolean) => resolve(ok));
      // A host that returns nothing did not show the confirmation: it is declined at once.
      if (r === undefined || r === null) resolve(false);
    });
  }
}

/** @internal Shared between modules; not part of the public API. */
export function paneOf(p: any, els: Element[]): any {
  if (p.element) {
    els.push(p.element);
    return { id: p.id, node: (p.element as Element)._node() };
  }
  return {
    id: p.id || "",
    dir: p.dir === "column" ? "col" : p.dir || "row",
    sizes: (p.children || []).map((c: any) => len(c.size) || "1fr"),
    children: (p.children || []).map((c: any) => paneOf(c, els)),
  };
}

/** Opens a workspace: full screen in wpmu (F2 peeks at the game), a window or tab in the GUI. */
export function workspace(spec: WorkspaceSpec): Workspace {
  flush();
  const els: Element[] = [];
  const keymap: Record<string, string> = {};
  const menus = (spec.menus || []).map((m) => ({
    label: m.label,
    items: (m.items || []).map((it) => {
      if (it.key && it.command) keymap[it.key] = it.command;
      return { label: it.label, cmd: it.command || "", key: it.key || "", sep: !!it.sep };
    }),
  }));
  let status: any[] = [];
  if (spec.status instanceof Element) status = (spec.status as any)._props.segments || [];
  else if (Array.isArray(spec.status)) status = spec.status;
  status = status.map((s: any) => ({ id: s.id || "", text: s.text || "" }));
  let ws: Workspace | null = null;
  const tree = abi.workspace.open({ id: spec.id || "", title: spec.title, menus, panes: paneOf(spec.panes, els), status, keymap }, (e: any) => ws && ws._event(e));
  ws = new Workspace(tree);
  ws.elements.push(...els);
  for (const el of els) el._mount(tree);
  return ws;
}
