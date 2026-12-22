// SPDX-License-Identifier: GPL-3.0-or-later
// services: the host services cairn-lua has had since 0.9 that need only a log and timers: the
// client's log and its timers. The twin of cairn-lua's `cairn.log` and `cairn.timer`
// (docs/conformance.md, "Parity with cairn-lua"). A package calls these instead of wpmu.log and
// wpmu.timer, so a change of the host ABI needs a change here only.
import { abi } from "./host";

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
