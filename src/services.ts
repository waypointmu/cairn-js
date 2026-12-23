// SPDX-License-Identifier: GPL-3.0-or-later
// services: the host services of cairn, the twin of cairn-lua's client, fs, game, command, overlay, scope and the
// rest (docs/services.md, docs/conformance.md). A package calls these instead of wpmu.<group>.<name>, so a change of
// the host ABI needs a change in cairn only. Each reaches the host through `abi` (hosts/cairn.wpmu.js); every group of
// `abi` used here is optional, and a host without one reports the ability as false and the call raises UNSUPPORTED.
import { abi as hostAbi } from "./host";
import { CairnError, CairnUnsupported } from "./errors";
import { reportDegraded } from "./report";
import { wm } from "./wm";
import { Label } from "./widgets";

// The optional service groups are added to the host object after it is built, so it is used untyped here.
const abi: any = hostAbi;

function unsupported(name: string, feature: string): never {
  throw new CairnUnsupported(name, feature);
}

/** A group of the host, or UNSUPPORTED naming the call. */
function need<T>(group: T | undefined, name: string, feature: string): T {
  if (group === undefined || group === null) return unsupported(name, feature);
  return group;
}

function isFunction(fn: unknown): asserts fn is (...a: any[]) => any {
  if (typeof fn !== "function") throw new CairnError("BAD_ARGUMENT", "a function is expected");
}

/** A value as text, even when its own toString fails. */
function text(v: unknown): string {
  try {
    return String(v);
  } catch {
    return `(unprintable ${typeof v})`;
  }
}

/**
 * Writes a line to the client's log.
 *
 * @param level `"info"`, `"warn"` (or `"warning"`) or `"error"`.
 * @param text The line.
 * @example
 * cairn.log("warn", "no exits in this room");
 */
export function log(level: string, text: string): void {
  const l = level === "warning" ? "warn" : level;
  abi.log(l === "error" || l === "warn" ? l : "info", String(text));
}

// Runs a callback; an error is logged and never reaches the host.
function run<T>(what: string, fn: (...a: any[]) => T, ...args: unknown[]): T | undefined {
  try {
    return fn(...args);
  } catch (e) {
    log("error", `${what}: ${text(e)}`);
    return undefined;
  }
}

/** The client's timers, in milliseconds. */
export const timer = {
  /**
   * Runs fn once, after ms.
   *
   * @returns A handle for `cancel`.
   * @example
   * const h = cairn.timer.after(500, () => cairn.log("info", "half a second"));
   */
  after(ms: number, fn: () => void): number {
    return abi.timer.after(ms, fn);
  },
  /** Runs fn every ms until cancelled. @returns A handle for `cancel`. */
  every(ms: number, fn: () => void): number {
    return abi.timer.every(ms, fn);
  },
  /** Stops a timer made by `after` or `every`. */
  cancel(handle: number): void {
    abi.timer.cancel(handle);
  },
};

// ---------------------------------------------------------------------------------------------
// The client.

/** What a client can do (a key of `client.info().abilities`). */
export interface Abilities {
  files: boolean; timers: boolean; lines: boolean; prompt: boolean; input: boolean; connection: boolean;
  send: boolean; feed: boolean; commands: boolean; chromeCommands: boolean; chrome: boolean; overlay: boolean; drop: boolean; load: boolean; contain: boolean;
  /** The pass-through groups: whether the host has them. */
  store: boolean; triggers: boolean; gmcp: boolean; msdp: boolean; events: boolean; session: boolean; perm: boolean;
  worlds: boolean; screens: boolean; bar: boolean; menu: boolean; arrangement: boolean; exec: boolean; dialog: boolean; target: boolean;
}

/** What `client.info()` returns. */
export interface ClientInfo {
  name: string; version?: string; maxBytes?: number; abilities: Abilities; accepts: string[];
  capabilities: Record<string, string | boolean>; languages: string[]; core: Record<string, string>;
}

function abilities(): Abilities {
  const code = abi.code;
  return {
    files: abi.fs?.write !== undefined,
    timers: abi.timer !== undefined,
    lines: abi.triggers !== undefined,
    prompt: abi.triggers !== undefined,
    input: abi.triggers !== undefined,
    connection: abi.events?.on !== undefined,
    send: abi.send !== undefined,
    feed: abi.session?.feed !== undefined,
    commands: abi.triggers !== undefined,
    overlay: abi.overlay !== undefined,
    drop: abi.drop !== undefined,
    load: code !== undefined && code.load !== undefined,
    contain: code !== undefined && code.load !== undefined && code.contain === true,
    store: abi.store !== undefined,
    triggers: abi.triggers !== undefined,
    gmcp: abi.gmcp?.on !== undefined,
    msdp: abi.msdp?.on !== undefined,
    events: abi.events?.on !== undefined,
    session: abi.session !== undefined,
    perm: abi.perm !== undefined,
    worlds: abi.worlds?.list !== undefined,
    screens: abi.screens?.register !== undefined,
    bar: abi.bar?.set !== undefined,
    menu: abi.menu?.section?.set !== undefined,
    chromeCommands: abi.commands?.set !== undefined,
    chrome: abi.chrome?.info !== undefined,
    arrangement: abi.arrangement?.get !== undefined,
    exec: abi.exec?.run !== undefined,
    dialog: abi.dialog !== undefined,
    target: abi.target !== undefined,
  };
}

function capabilities(): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = { ...(abi.platform?.capabilities ?? {}) };
  if (abilities().contain) out.sandbox = true;
  return out;
}

// Code runs where source text can be loaded; any other code form where the host has an installer.
function languages(): string[] {
  const out: string[] = [];
  if (abilities().load) out.push("js");
  for (const form of Object.keys(abi.native ?? {})) out.push(form);
  return out.sort();
}

const drops: { fn: (paths: string[]) => void }[] = [];
let dropHost: unknown;

/**
 * The client this script runs in. Ask about abilities in preference to names.
 * A JavaScript package runs in the engine's own sandbox, so `load` and `contain` are false here.
 */
export const client = {
  /**
   * What the client is: `name` (such as `"waypointmu-client"`, or `"unknown"`), `version`, `maxBytes`, `accepts`
   * and `capabilities`, `abilities` (booleans: files, timers, lines, prompt, input, connection, send, feed,
   * commands, overlay, drop, load, contain), `languages` (the code forms it runs from a script) and `core`.
   */
  info(): ClientInfo {
    const p: any = abi.platform ?? {};
    return {
      name: p.name ?? "unknown", version: p.version, maxBytes: p.maxBytes, abilities: abilities(),
      accepts: [...(p.accepts ?? [])], capabilities: capabilities(), languages: languages(), core: { ...(p.core ?? {}) },
    };
  },
  /**
   * Whether the client has an ability (a key of `info().abilities`). An unknown name is false.
   *
   * @example
   * if (!cairn.client.can("contain")) log("code runs with full access");
   */
  can(ability: string): boolean {
    return (abilities() as unknown as Record<string, boolean>)[ability] === true;
  },
  /** Whether the client runs code of a form a script can hand it (see `cairn.native`). */
  runs(form: string): boolean {
    return languages().includes(form);
  },
  /**
   * Listens for a client event. The only one is `"drop"`: files dropped on the client, `fn(paths)`.
   * @returns A handle for `off`.
   * @throws UNKNOWN_EVENT, or UNSUPPORTED when the client cannot report dropped files.
   */
  on(event: string, fn: (paths: string[]) => void): { fn: (paths: string[]) => void } {
    if (event !== "drop") throw new CairnError("UNKNOWN_EVENT", `no client event ${text(event)}`);
    isFunction(fn);
    const drop = need(abi.drop, "client.on drop", "drop");
    if (dropHost === undefined) {
      dropHost = drop.listen((paths: string[]) => {
        for (const entry of [...drops]) run("drop handler", entry.fn, [...paths]);
      });
    }
    const entry = { fn };
    drops.push(entry);
    return entry;
  },
  /** Stops a listener from `client.on`. @returns false when it was not listening. */
  off(handle: { fn: (paths: string[]) => void }): boolean {
    const i = drops.indexOf(handle);
    if (i < 0) return false;
    drops.splice(i, 1);
    if (drops.length === 0) {
      abi.drop.unlisten(dropHost);
      dropHost = undefined;
    }
    return true;
  },
  /**
   * Whether this client has a use for a kind of content. The host declares a list of `"kind"`, `"kind/role"` or
   * `"*"`; a `"kind"` entry takes all its roles. It says what is useful here, and grants nothing.
   */
  accepts(kind: string, role?: string): boolean {
    for (const a of abi.platform?.accepts ?? []) {
      if (a === "*" || a === kind || (role !== undefined && a === `${kind}/${role}`)) return true;
    }
    return false;
  },
  /** Something the client can do, named `"family:name"` or by one word. @returns its version, true, or undefined. */
  capability(name: string): string | boolean | undefined {
    return capabilities()[name];
  },
};

// ---------------------------------------------------------------------------------------------
// Files.

/**
 * Files of the package, in the folder the client keeps for it. Paths use `/`. Every call returns a Promise
 * (cairn-lua's `cairn.fs` returns values, as the Lua host's calls wait).
 */
export const fs = {
  /** The folder this package keeps files in, as the host names it; UNSUPPORTED when the host does not say. */
  dataDir(): string {
    const f = need(abi.fs, "fs.dataDir", "files") as any;
    if (typeof f.dataDir !== "function") return unsupported("fs.dataDir", "files");
    return f.dataDir();
  },
  /** Reads a whole file. @returns Its text. @throws UNSUPPORTED on a client without files. */
  read(path: string): Promise<string> {
    return Promise.resolve(need(abi.fs, "fs.read", "files").read(path));
  },
  /** Writes a whole file, creating its folders. */
  write(path: string, data: string): Promise<void> {
    return Promise.resolve(need(abi.fs, "fs.write", "files").write(path, data));
  },
  /** Removes a file. Removing what is not there is not an error. */
  remove(path: string): Promise<void> {
    return Promise.resolve(need(abi.fs, "fs.remove", "files").remove(path));
  },
  /** Lists the files under a path of the package's folder. */
  list(path: string): Promise<unknown[]> {
    const f = need(abi.fs, "fs.list", "files") as any;
    if (typeof f.list !== "function") return unsupported("fs.list", "files");
    return Promise.resolve(f.list(path));
  },
};

/**
 * The package's key/value store (`wpmu.store.kv`). Values are JSON-able. Every call returns a Promise.
 *
 * @example
 * await cairn.store.set("settings", { wide: true });
 * const s = await cairn.store.get("settings");
 */
export const store = {
  /** Reads a key. @returns The value, or null/undefined when there is none. */
  get(key: string): Promise<unknown> {
    return Promise.resolve(need(abi.store, "store.get", "storage").get(key));
  },
  /** Writes a key. */
  set(key: string, value: unknown): Promise<void> {
    return Promise.resolve(need(abi.store, "store.set", "storage").set(key, value));
  },
  /** Deletes a key. */
  delete(key: string): Promise<void> {
    const s = need(abi.store, "store.delete", "storage") as any;
    if (typeof s.delete !== "function") return unsupported("store.delete", "storage");
    return Promise.resolve(s.delete(key));
  },
  /** Lists keys, optionally by prefix. */
  keys(prefix?: string): Promise<unknown[]> {
    const s = need(abi.store, "store.keys", "storage") as any;
    if (typeof s.keys !== "function") return unsupported("store.keys", "storage");
    return Promise.resolve(s.keys(prefix));
  },
};

// ---------------------------------------------------------------------------------------------
// Game text and input.

/** The event given to a trigger's function. */
export interface TriggerEvent { line: string; groups: string[] | null; named: Record<string, string> | null; all?: string[][]; open?: true }
/** A trigger, as `wpmu.triggers.add` takes it. */
export interface TriggerSpec {
  pattern?: string; style?: "regex" | "substr" | "exact" | "begin"; kind?: "line" | "prompt" | "alias"; nocase?: boolean;
  name?: string; group?: string; priority?: number; shots?: number; color?: unknown; and?: unknown[]; delta?: number;
  fireLength?: number; fn: (event: TriggerEvent) => void | string;
}

/**
 * Triggers and aliases on the game's lines and the player's typed lines (`wpmu.triggers`). The spec is the host's.
 *
 * @example
 * const h = cairn.triggers.add({ pattern: "^You are hungry", style: "regex", fn: () => cairn.log("info", "hungry") });
 * cairn.triggers.remove(h);
 */
export const triggers = {
  /** Adds a trigger or alias. @returns A handle for `remove` and `enable`. */
  add(spec: TriggerSpec): number {
    return need(abi.triggers, "triggers.add", "triggers").add(spec);
  },
  /** Removes a trigger. */
  remove(handle: number): void {
    need(abi.triggers, "triggers.remove", "triggers").remove(handle);
  },
  /** Turns a trigger on or off. */
  enable(handle: number, on: boolean): void {
    const t = need(abi.triggers, "triggers.enable", "triggers") as any;
    if (typeof t.enable !== "function") return unsupported("triggers.enable", "triggers");
    t.enable(handle, on);
  },
};

/** The line a trigger is handling now (valid only inside a trigger's function). */
export const line = {
  /** The text of the line, with its colour codes. */
  text(): string {
    return need(abi.line, "line.text", "lines").text();
  },
  /** Keeps the line out of the main text. */
  gag(): void {
    need(abi.line, "line.gag", "lines").gag();
  },
};

const GAME_EVENTS = new Set(["line", "prompt", "input", "connect", "disconnect"]);
const EVENT_NAME: Record<string, string> = { connect: "world.connected", disconnect: "world.disconnected" };
interface GameEntry { event: string; fn: (text?: string) => unknown; trigger?: number; bus?: unknown; removed?: boolean }
const gameSubs: Record<string, GameEntry[]> = {};
const gameHost: Record<string, number | unknown> = {};
let inputFalseWarned = false;

function dispatchGame(event: string, t: string): string | undefined {
  const list = [...(gameSubs[event] ?? [])];
  let current = t;
  for (const e of list) {
    if (e.removed) continue;
    const r = run(`${event} handler`, e.fn as any, current);
    if (event === "input") {
      if (r === false && !inputFalseWarned) {
        inputFalseWarned = true;
        log("warn", "cairn.game.on input: returning false cannot drop a line on this host; the line is left as it is");
      }
      if (typeof r === "string") current = r;
    }
  }
  return event === "input" && current !== t ? current : undefined;
}

/**
 * The game connection: its text, the player's input, and sending. One host subscription serves every listener of an
 * event, so listeners run in the order they were added and the last `off` leaves nothing behind in the client.
 * `line` and `prompt` call `fn(text)`; `connect` and `disconnect` call `fn()`; `input` calls `fn(text)` and a string
 * returned is sent in its place. The host cannot drop a typed line, so `false` leaves it as it is (cairn-lua can drop).
 */
export const game = {
  /**
   * Listens for a game event: `"line"`, `"prompt"`, `"input"`, `"connect"` or `"disconnect"`.
   * @returns A handle for `off`.
   * @throws UNKNOWN_EVENT, or UNSUPPORTED when the client has no such event.
   * @example
   * cairn.game.on("line", (text) => { if (text.includes("orc")) cairn.log("info", "orc"); });
   */
  on(event: string, fn: (text?: string) => unknown): GameEntry {
    if (!GAME_EVENTS.has(event)) throw new CairnError("UNKNOWN_EVENT", `no game event ${text(event)}`);
    isFunction(fn);
    const bus = event === "connect" || event === "disconnect";
    if (bus ? abi.events?.on === undefined : abi.triggers === undefined) return unsupported(`game.on ${event}`, "game");
    if (gameHost[event] === undefined) {
      if (bus) {
        gameHost[event] = abi.events!.on!(EVENT_NAME[event], () => { dispatchGame(event, ""); });
      } else {
        const kind = event === "input" ? "alias" : event;
        gameHost[event] = abi.triggers!.add({
          pattern: "^", style: "regex", kind,
          fn: (ev: TriggerEvent) => dispatchGame(event, ev.line),
        } as TriggerSpec);
      }
    }
    const entry: GameEntry = { event, fn };
    (gameSubs[event] ??= []).push(entry);
    return entry;
  },
  /** Stops a listener from `on`. @returns false when it was already stopped. */
  off(handle: GameEntry): boolean {
    if (!handle || handle.removed) return false;
    const list = gameSubs[handle.event];
    const i = list ? list.indexOf(handle) : -1;
    if (i < 0) return false;
    list.splice(i, 1);
    handle.removed = true;
    if (list.length === 0) {
      const bus = handle.event === "connect" || handle.event === "disconnect";
      if (bus) abi.events?.off?.(gameHost[handle.event]);
      else abi.triggers!.remove(gameHost[handle.event] as number);
      delete gameHost[handle.event];
      delete gameSubs[handle.event];
    }
    return true;
  },
  /** Sends a command to the game. @throws UNSUPPORTED */
  send(command: string): void {
    need(abi.send, "game.send", "game")(text(command));
  },
  /** Treats a line as if the game had sent it, for testing. @throws UNSUPPORTED */
  feed(lineText: string): void {
    const s = need(abi.session, "game.feed", "game") as any;
    if (typeof s.feed !== "function") return unsupported("game.feed", "game");
    s.feed(text(lineText) + "\r\n");
  },
};

/** Commands the player can type, handled by the client and not sent to the game. */
export const command = {
  /**
   * Adds a command. The player types the name, optionally followed by more text.
   * @param name Letters, digits, `-` and `_`, starting with a letter.
   * @param fn Called as `fn(rest)`; `rest` is `""` when nothing followed the name.
   * @returns A handle for `remove`.
   * @throws BAD_ARGUMENT, NAME_TAKEN or UNSUPPORTED.
   * @example
   * cairn.command.add("hello", (rest) => cairn.log("info", "hello " + rest));
   */
  add(name: string, fn: (rest: string) => void): { name: string; host: number } {
    if (typeof name !== "string" || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(name)) {
      throw new CairnError("BAD_ARGUMENT", "a command name is letters, digits, - and _");
    }
    isFunction(fn);
    if (abi.triggers === undefined) return unsupported("command.add", "commands");
    if (commands.has(name)) throw new CairnError("NAME_TAKEN", `the command ${name} is already in use`);
    const host = abi.triggers.add({
      pattern: `^${name}(?:\\s+(.*))?$`, style: "regex", kind: "alias",
      fn: (ev: TriggerEvent) => { run(`command ${name}`, fn, ev.groups?.[1] ?? ""); },
    });
    const handle = { name, host };
    commands.set(name, handle);
    return handle;
  },
  /** Removes a command. @returns false when it was already removed. */
  remove(handle: { name: string; host: number }): boolean {
    if (!handle || commands.get(handle.name) !== handle) return false;
    commands.delete(handle.name);
    abi.triggers!.remove(handle.host);
    return true;
  },
};
const commands = new Map<string, { name: string; host: number }>();

/** The game session of this world (`wpmu.session`). */
export const session = {
  /** The world's game type: `{ type, family, name, source, confidence, detected }` as the host gives it. */
  gameType(): Record<string, any> { return need(abi.session, "session.gameType", "session").gameType(); },
  /** Changes the world's game type (not for packages: the host may refuse). */
  setGameType(type: string): void { need(abi.session, "session.setGameType", "session").setGameType(type); },
  /** The character name of the session, or undefined. */
  character(): string | undefined { return need(abi.session, "session.character", "session").character(); },
  /** The session's character set. */
  charset(): string { return need(abi.session, "session.charset", "session").charset(); },
  /** The measured round-trip time. */
  latency(): number { return need(abi.session, "session.latency", "session").latency(); },
  /**
   * Sends commands quietly and returns the game's reply lines (`wpmu.session.capture`).
   * @param cmds One command or a list.
   * @param opts The host's options (`quiet`, `color`, `timeout` ...).
   */
  capture(cmds: string | string[], opts?: Record<string, unknown>): Promise<any[]> {
    return Promise.resolve(need(abi.session, "session.capture", "session").capture(cmds, opts));
  },
};

/** Sessions of other worlds (`wpmu.sessions`), for client-level extensions. */
export const sessions = {
  /** One world's session: `{ capture, send, reconnect, character ... }` as the host gives it. */
  get(world: string): any { return need(abi.sessions, "sessions.get", "session").get(world); },
  /** Reconnects a world with a login. */
  reconnect(world: string, opts: Record<string, unknown>): Promise<void> {
    return Promise.resolve(need(abi.sessions, "sessions.reconnect", "session").reconnect(world, opts));
  },
};

/**
 * GMCP: what the game has sent (`wpmu.gmcp`). `on(name, fn)` listens to a package or path; `get(path)` reads the
 * current value; `supports.add(entry)` asks the game to send a package (it needs the permission).
 */
export const gmcp = {
  /** Listens to a GMCP message name. @returns A handle for `off`. */
  on(name: string, fn: (...a: any[]) => void): any { return need(abi.gmcp.on, "gmcp.on", "gmcp")(name, fn); },
  /** Stops a listener. */
  off(handle: unknown): void { need(abi.gmcp.off, "gmcp.off", "gmcp")(handle); },
  /** The current value at a path such as `"Char.Vitals"`, or undefined. */
  get(path: string): any { return need(abi.gmcp.get, "gmcp.get", "gmcp")(path); },
  /** The whole GMCP tree of the session. */
  tree(): Record<string, any> { return need(abi.gmcp.tree, "gmcp.tree", "gmcp")(); },
  /** Whether the value under `name` arrived before this package started. */
  replayed(name: string): boolean { return need(abi.gmcp.replayed, "gmcp.replayed", "gmcp")(name); },
  /**
   * Sends a GMCP message to the game: `send("Comm.Channel.List")` or `send("Comm.Channel.Redirect", { channel: "x" })`.
   * The package declares the permission `gmcp:<name>` (the same name, e.g. `gmcp:Comm.Channel.List`); a call without it is refused.
   * @param name The GMCP package/message name.
   * @param value Optional JSON data.
   */
  send(name: string, value?: unknown): void { need(abi.gmcp.send, "gmcp.send", "gmcp")(name, value); },
  supports: {
    /** Adds an entry to the client's Core.Supports (needs the `gmcp:supports` permission). */
    add(entry: string): void { need(abi.gmcp.supports, "gmcp.supports.add", "gmcp").add(entry); },
    /** Removes this package's entry. */
    remove(entry: string): void { need(abi.gmcp.supports, "gmcp.supports.remove", "gmcp").remove(entry); },
  },
};

/** MSDP: the variables the game reports (`wpmu.msdp`; the permission `gmcp:MSDP`). */
export const msdp = {
  /** Calls `fn(name, value)` for every variable the game reports. @returns A handle for `off`. */
  on(fn: (name: string, value: unknown) => void): number { return need(abi.msdp, "msdp.on", "msdp").on(fn); },
  /** Ends a listener made by `on`. */
  off(handle: number): void { need(abi.msdp, "msdp.off", "msdp").off(handle); },
  /** The latest value of a variable, or with no name an object of all of them. */
  get(name?: string): unknown { return need(abi.msdp, "msdp.get", "msdp").get(name); },
  /** Sends one variable to the game. */
  send(name: string, value?: unknown): void { need(abi.msdp, "msdp.send", "msdp").send(name, value); },
};

/** The package's own settings window (`wpmu.pkg.settings`). */
export const pkg = {
  settings: {
    /** Pops up the settings dialog of a package (default: this package). Another package's needs the client-level permission `ui:client`. */
    open(packageId?: string): boolean { return need(abi.pkg?.settings, "pkg.settings.open", "pkg").open(packageId); },
  },
};

/** The client's event bus (`wpmu.events`): `world.opened`, `world.connected` and the rest the host names. */
export const events = {
  /** Listens to an event. @returns A handle for `off`. */
  on(name: string, fn: (e: any) => void): any { return need(abi.events, "events.on", "events").on(name, fn); },
  /** Stops a listener. */
  off(handle: unknown): void { need(abi.events, "events.off", "events").off?.(handle); },
};

/** Permissions (`wpmu.perm`). */
export const perm = {
  /** Whether a capability is allowed now. False when the host cannot say (it has no `has`); `request` then asks. */
  has(capability: string): boolean {
    const p = need(abi.perm, "perm.has", "permissions");
    return typeof p.has === "function" && p.has(capability) === true;
  },
  /** Asks the player for a capability, with the reason shown. @returns true when allowed. */
  request(capability: string, why: string): Promise<boolean> {
    return Promise.resolve(need(abi.perm, "perm.request", "permissions").request(capability, why)).then((r: unknown) => r === true);
  },
};

/** The player's worlds (`wpmu.worlds`) and what GMCP+ presents in one (`wpmu.world.gplus`). */
export const worlds = {
  /** Every world: `[{ name, id, group, connected, ... }]`. */
  list(): any[] { return need(abi.worlds, "worlds.list", "worlds").list(); },
  /** One world by name, or null. */
  get(name: string): any { return need(abi.worlds, "worlds.get", "worlds").get(name); },
  /** A field of a world (see `fields.register`). */
  getField(world: string, id: string): any { return need(abi.worlds, "worlds.getField", "worlds").getField(world, id); },
  /** Sets a field of a world (null clears it). */
  setField(world: string, id: string, value: unknown): void { need(abi.worlds, "worlds.setField", "worlds").setField(world, id, value); },
  fields: {
    /** Adds a field to the world editor. */
    register(field: Record<string, unknown>): void { need(abi.worlds?.fields, "worlds.fields.register", "worlds").register(field); },
    /** Removes a field. */
    unregister(id: string): void { need(abi.worlds?.fields, "worlds.fields.unregister", "worlds").unregister(id); },
  },
  /** What GMCP+ presents in a world now: `{ active, layout, views }`. */
  gplus(world?: string): any { return need(abi.world, "worlds.gplus", "worlds").gplus(world); },
};

/** Pages the client shows for a package (`wpmu.screen`), such as the layouts window. */
export const screens = {
  /** Whether this client can show pages. */
  available(): boolean { return abi.screens?.available ? abi.screens.available() === true : false; },
  /** Registers a page: `{ id, title, ... }`. */
  register(spec: Record<string, unknown>): void { need(abi.screens, "screens.register", "screens").register(spec); },
  /** Shows a page in a world. */
  show(id: string, world?: string): Promise<void> { return Promise.resolve(need(abi.screens, "screens.show", "screens").show(id, world)); },
  /** Sends data to a page. */
  post(id: string, data: unknown, world?: string): void { need(abi.screens, "screens.post", "screens").post(id, data, world); },
  /** Removes a page. */
  unregister(id: string): void { need(abi.screens, "screens.unregister", "screens").unregister(id); },
};

/** The bar of buttons above the input line (`wpmu.ui.bar`; the permission `ui:bar`). */
export const bar = {
  /** Sets the bar with an id: `{ title, order, items }`. */
  set(id: string, spec: Record<string, unknown>, opts?: Record<string, unknown>): void { need(abi.bar, "bar.set", "bar").set(id, spec, opts); },
  /** Removes it. @returns false when there was none. */
  remove(id: string, opts?: Record<string, unknown>): boolean { return need(abi.bar, "bar.remove", "bar").remove(id, opts); },
};

/** A section of the client's menu (`wpmu.ui.menu.section`; the permission `ui:client`). */
export const menu = {
  section: {
    /** Replaces the whole section; an empty one is not shown. */
    set(section: Record<string, unknown>): void { need(abi.menu?.section, "menu.section.set", "menu").set(section); },
    /** Removes one of this package's sections (also done when the package stops). @returns false when there was none. */
    remove(id: string): boolean { return need(abi.menu?.section, "menu.section.remove", "menu").remove(id); },
  },
};

/**
 * The window chrome (`wpmu.ui.chrome`, `wpmu.ui.commands`). `chrome.info()` says what it looks like (no permission);
 * `chrome.commands` is the command registry (the permission `ui:client`): toolbar buttons, menu entries and palette commands
 * from one list, and built-in ids to hide. `{id, items: [{id, label, icon?, hint?, order?, where?, menu?, run}], hide?}`.
 */
export const chrome = {
  info(): { platform: string; titleBar: string; menuStyle: string; widthClass: string; launcher: boolean } {
    return need(abi.chrome, "chrome.info", "chrome").info();
  },
  commands: {
    /** Replaces the set with this id. */
    set(spec: Record<string, unknown>): void { need(abi.commands, "chrome.commands.set", "chromeCommands").set(spec); },
    /** Removes a set. @returns false when there was none. */
    remove(id: string): boolean { return need(abi.commands, "chrome.commands.remove", "chromeCommands").remove(id); },
  },
};

/** The arrangement of panels and widgets of a world (`wpmu.ui.arrangement`; the permission `ui:arrangement`). */
export const arrangement = {
  /** The world's arrangement as a JSON-able object. */
  get(opts?: Record<string, unknown>): Record<string, any> { return need(abi.arrangement, "arrangement.get", "arrangement").get(opts); },
  /** Replaces it. */
  set(a: Record<string, unknown>, opts?: Record<string, unknown>): void { need(abi.arrangement, "arrangement.set", "arrangement").set(a, opts); },
  /** Arrangements older builds left under other names, for a one-time import. */
  legacy(opts?: Record<string, unknown>): Record<string, any> { return need(abi.arrangement, "arrangement.legacy", "arrangement").legacy(opts); },
  /** What this client can do with an arrangement. */
  capabilities(): Record<string, any> { return need(abi.arrangement, "arrangement.capabilities", "arrangement").capabilities(); },
};

/** Programs the player allowed (`wpmu.exec`). */
export const exec = {
  /** Runs a program the player allowed: `{ path, args, ... }`. */
  run(spec: Record<string, unknown>): Promise<any> { return Promise.resolve(need(abi.exec, "exec.run", "exec").run(spec)); },
};

/** The system's file panels (`wpmu.dialog`). */
export const dialog = {
  /** Whether the panels exist in this client (and are allowed). */
  available(): boolean { return abi.dialog?.available ? abi.dialog.available() === true : false; },
  /** Reads a file the player chose. */
  readFile(path: string): Promise<any> { return Promise.resolve(need(abi.dialog?.readFile ? abi.dialog : undefined, "dialog.readFile", "dialog").readFile(path)); },
  /**
   * Shows a form dialog (labelled with this package) and answers `{button, values, cancelled}` when it closes.
   * `spec`: `{id?, title, description?, fields: [{id, kind: text|password|number|textarea|check|choice|list|color|label|separator|button, label, hint, help, value, options, min, max, pattern, required, disabled}], buttons: [{id, label, default?, cancel?, keepOpen?}], values?, onChange?(values, fieldId)}`;
   * `onChange` runs while the dialog is open and may return `{values, errors, fields, message}`.
   */
  form(spec: object): Promise<{ button: string; values: Record<string, any>; cancelled: boolean }> { return Promise.resolve(need(abi.dialog?.form ? abi.dialog : undefined, "dialog.form", "dialog").form(spec)); },
  /** Updates an open form (named by its `spec.id`): `{values, errors, fields, message}`. */
  updateForm(id: string, patch: object): void { need(abi.dialog?.formUpdate ? abi.dialog : undefined, "dialog.updateForm", "dialog").formUpdate(id, patch); },
  /** Closes an open form (named by its `spec.id`); its `form` call answers as cancelled. */
  closeForm(id: string): void { need(abi.dialog?.formClose ? abi.dialog : undefined, "dialog.closeForm", "dialog").formClose(id); },
  /** The host's own dialog object, for `open` and `save` (their options are the host's). */
  raw(): any { return need(abi.dialog, "dialog.raw", "dialog"); },
};

/**
 * The engine's raw window-manager and map-view primitives (`wpmu.ui._raw`: `wm`, `mapview`, `callback`, ...), for a package
 * that draws with them directly. They belong to the engine and may change; a package names them through this one call.
 */
export function raw(): any {
  return need(abi.rawUi, "raw", "raw");
}

/** `ui.target(address)`: the one way to put an item on screen. The result is the host's handle (`put`, `remove`, `list`, `need`). */
export function target(address: string): any {
  return need(abi.target, "target", "target")(address);
}

// ---------------------------------------------------------------------------------------------
// Packages in the client's own format.

/**
 * Packages of the client's own format, handed to its own installer. The WaypointMU client has none a script can
 * reach (a package is installed through the Package Manager), so these raise UNSUPPORTED unless a host provides them.
 */
export const native = {
  /** Hands a package file to the client's installer. @returns The name the client knows it by. */
  install(form: string, path: string): string { return nativeOf("install", form).install(path); },
  /** Whether a package is installed in the client. */
  has(form: string, name: string): boolean { return nativeOf("has", form).has(name) === true; },
  /** Takes a package out of the client. */
  remove(form: string, name: string): void { nativeOf("remove", form).remove(name); },
};

function nativeOf(name: string, form: string): any {
  const n = abi.native?.[form];
  if (!n) return unsupported(`native.${name} ${text(form)}`, "native");
  return n;
}

// ---------------------------------------------------------------------------------------------
// Overlay: a small panel of plain text over the client's main view.

let overlaySeq = 0;

/** A small panel of text: `text(s)` changes it, `close()` removes it. */
export interface Panel { text(s: string): void; close(): boolean }
/** What `overlay` takes: pixels `x`, `y`, `w`, `h`, optional `text`, `align` (`"center"`) and `label`. */
export interface OverlaySpec { x: number; y: number; w: number; h: number; text?: string; align?: "center"; label?: string }

/**
 * Shows a small panel of plain text over the client's main view. Markup in the text is shown as typed, never
 * interpreted. The WaypointMU client has no native panel, so this is a floating window with the label (reported as a
 * degrade), as in cairn-lua.
 *
 * @throws BAD_ARGUMENT
 * @example
 * const p = cairn.overlay({ x: 20, y: 20, w: 300, h: 60 });
 * p.text("hello");
 */
export function overlay(spec: OverlaySpec): Panel {
  if (typeof spec !== "object" || spec === null) throw new CairnError("BAD_ARGUMENT", "overlay needs x, y, w and h");
  const [x, y, w, h] = [Number(spec.x), Number(spec.y), Number(spec.w), Number(spec.h)];
  if (![x, y, w, h].every((n) => Number.isFinite(n))) throw new CairnError("BAD_ARGUMENT", "overlay needs x, y, w and h");
  const label = spec.label !== undefined ? text(spec.label) : undefined;
  const native = abi.overlay;
  let panel: Panel;
  if (native) {
    const host = native.open({ x, y, w, h, align: spec.align === "center" ? "center" : undefined, labelled: label !== undefined || undefined });
    let open = true;
    panel = {
      text: (s) => { if (open) native.text(host, text(s)); },
      close: () => { if (!open) return false; open = false; native.close(host); return true; },
    };
  } else {
    // A floating window over the client; the layer is cairn's own wm and Label.
    reportDegraded("feature", "overlay panels (a floating window instead)", "not_implemented");
    overlaySeq += 1;
    const lbl: any = Label({ text: "" });
    const win = wm.window({ id: `cairn_overlay_${overlaySeq}`, title: "", surface: "float", at: { x: Math.floor(x / 8), y: Math.floor(y / 16) }, size: { w: Math.ceil(w / 8), h: Math.ceil(h / 16) } }, lbl);
    let open = true;
    panel = {
      text: (s) => { if (open) lbl.text = text(s); },
      close: () => { if (!open) return false; open = false; win.close(); return true; },
    };
  }
  if (label !== undefined) {
    const plain = panel.text;
    panel.text = (v) => plain(`[${label}]\n${text(v)}`);
  }
  if (spec.text !== undefined) panel.text(spec.text);
  else if (label !== undefined) panel.text("");
  return panel;
}

// ---------------------------------------------------------------------------------------------
// Scope: a group of things one piece of code made, released together.

const MIN_TIMER = 50;

/** Options of `scope`. */
export interface ScopeOptions {
  name?: string;
  /** Whether to contain code. A JavaScript package runs in the engine's own sandbox: containing code raises UNSUPPORTED. */
  contain?: boolean;
  /** What contained code may do: `lines`, `input`, `send`, `commands`. */
  allow?: Record<string, boolean>;
  log?: (level: string, text: string) => void;
  onError?: (what: string, message: string) => void;
}

/**
 * A group of things one piece of code made, released together. Make one with `cairn.scope(options)`.
 * It owns the listeners, timers, commands and panels created through it, and `release` removes them all.
 * Callbacks run one at a time with errors logged; three in ten seconds turn a callback off.
 */
export class Scope {
  /** The name used in messages. */
  readonly name: string;
  /** Whether code is restricted. Always false: a JavaScript host cannot contain code. */
  readonly contained = false;
  private _alive = true;
  private _made = new Map<number, () => void>();
  private _seq = 0;
  private _log: (level: string, text: string) => void;
  private _onError?: (what: string, message: string) => void;
  private _allow: Record<string, boolean>;

  /** @param options See `scope`. */
  constructor(options: ScopeOptions = {}) {
    if (options.contain !== false) throw new CairnUnsupported("scope with contain", "contain");
    this.name = String(options.name ?? "script");
    this._allow = { ...(options.allow ?? {}) };
    this._log = options.log ?? log;
    this._onError = options.onError;
  }

  private _need(): void {
    if (!this._alive) throw new CairnError("STOPPED", `${this.name} is stopped`);
  }

  private _record(undo: () => void): number {
    this._seq += 1;
    this._made.set(this._seq, undo);
    return this._seq;
  }

  /** Wraps a callback so it does nothing after `release`, and its errors are logged instead of raised. */
  guard<T extends (...a: any[]) => any>(fn: T, what = "callback"): (...a: Parameters<T>) => ReturnType<T> | undefined {
    isFunction(fn);
    const failures: number[] = [];
    let off = false;
    return (...a) => {
      if (off || !this._alive) return undefined;
      try {
        return fn(...a);
      } catch (e) {
        this._log("error", `${this.name}: ${what}: ${text(e)}`);
        try { this._onError?.(what, text(e)); } catch { /* the owner's handler failed */ }
        const now = Date.now();
        failures.push(now);
        if (failures.length >= 3 && now - failures[failures.length - 3] <= 10000) {
          off = true;
          this._log("error", `${this.name}: ${what} failed three times and is turned off`);
        }
        return undefined;
      }
    };
  }

  /** Listens for a game event (`cairn.game.on`). @returns A handle for `off`. */
  on(event: string, fn: (text?: string) => unknown): number {
    this._need();
    const guarded = this.guard(fn, event);
    const listener = game.on(event, (t) => guarded(t));
    return this._record(() => { game.off(listener); });
  }

  private _timer(kind: "after" | "every", ms: number, fn: () => void): number {
    this._need();
    if (typeof ms !== "number" || !(ms >= MIN_TIMER)) throw new CairnError("BAD_ARGUMENT", `a timer is at least ${MIN_TIMER} ms`);
    const guarded = this.guard(fn, "timer");
    let id = 0;
    const handle = timer[kind](ms, () => {
      if (kind === "after") this._made.delete(id);
      guarded();
    });
    id = this._record(() => { timer.cancel(handle); });
    return id;
  }

  /** Calls `fn()` once after `ms` milliseconds, at least 50. @returns A handle for `off`. */
  after(ms: number, fn: () => void): number { return this._timer("after", ms, fn); }
  /** Calls `fn()` every `ms` milliseconds, at least 50. @returns A handle for `off`. */
  every(ms: number, fn: () => void): number { return this._timer("every", ms, fn); }
  /** Sends a command to the game. */
  send(commandText: string): void { this._need(); game.send(commandText); }

  /** Adds a typed command (`cairn.command.add`). @returns A handle for `off`. */
  command(name: string, fn: (rest: string) => void): number {
    this._need();
    const guarded = this.guard(fn, `command ${name}`);
    const handle = command.add(name, (rest) => { guarded(rest); });
    return this._record(() => { command.remove(handle); });
  }

  /** Shows a panel (`cairn.overlay`), released with the scope. @returns The panel. */
  overlay(spec: OverlaySpec): Panel {
    this._need();
    const panel = overlay(spec);
    const id = this._record(() => { panel.close(); });
    return { text: (s) => { if (this._alive) panel.text(s); }, close: () => this.off(id) };
  }

  /** `scope:library("cairn")`: uncontained code gets the whole library. */
  library(name: string): unknown {
    if (name !== "cairn") return undefined;
    this._need();
    return (globalThis as any).wpmu?.ui;
  }

  /** Runs source text: a JavaScript host cannot give code an environment of its own. @throws UNSUPPORTED */
  load(): never {
    return unsupported("scope.load", "load");
  }

  /** Takes charge of something with a `destroy` or `release` method; `release` and `off` then call it. @returns The thing. */
  own<T extends { destroy?: () => void; release?: () => void }>(thing: T): T {
    this._need();
    const undo = thing && (thing.destroy ?? thing.release);
    if (typeof undo !== "function") throw new CairnError("BAD_ARGUMENT", "pass something with destroy or release");
    this._record(() => { undo.call(thing); });
    return thing;
  }

  /** Removes one thing this scope made. @returns false when it is not this scope's, or is already gone. */
  off(handle: number): boolean {
    const undo = this._made.get(handle);
    if (!undo) return false;
    this._made.delete(handle);
    try { undo(); } catch { /* an undo failed; the thing is gone from the scope's list */ }
    return true;
  }

  /** Stops the scope: removes everything it made. Safe to call twice. @returns How many things were removed. */
  release(): number {
    this._alive = false;
    let n = 0;
    for (const id of [...this._made.keys()].sort((a, b) => b - a)) {
      const undo = this._made.get(id);
      if (!undo) continue;
      this._made.delete(id);
      try { undo(); } catch (e) { this._log("error", `${this.name}: ${text(e)}`); }
      n += 1;
    }
    return n;
  }
}

/**
 * Makes a scope. `contain` (default true) cannot be satisfied by a JavaScript host: pass `contain: false`.
 *
 * @throws UNSUPPORTED when `contain` is wanted and the client cannot contain code.
 * @example
 * const s = cairn.scope({ name: "guest", contain: false });
 * s.on("line", (t) => cairn.log("info", t));
 * s.release();
 */
export function scope(options?: ScopeOptions): Scope {
  return new Scope(options);
}
