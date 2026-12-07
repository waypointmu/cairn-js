// SPDX-License-Identifier: GPL-3.0-or-later
// report: what cairn degrades, reported to the client (GMCP+ section 3.3.11). A degraded widget or
// feature is reported once per library load, so the client's record does not repeat.
import { abi } from "./host";

const sent = new Set<string>();

/**
 * Reports a degraded item to the client as `GNext.Support.Report` (through the host's
 * `gmcp.supportReport`, with pkg "" for the client as a whole).
 *
 * @param kind The item kind: `widget` or `feature`.
 * @param name The item's name, such as `joystick` or `animation`.
 * @param reason The reason name, such as `unsupported_widget` or `not_implemented`.
 * @internal
 */
export function reportDegraded(kind: "widget" | "feature", name: string, reason: string): void {
  const key = `${kind} ${name} ${reason}`;
  if (sent.has(key)) return;
  sent.add(key);
  // The report is advisory: a client that refuses it must not stop a window.
  try {
    abi.gmcp.supportReport("", [{ kind, name, reason }]);
  } catch {
    // nothing to do
  }
}

const noted = new Set<string>();

/**
 * Reports something left out, under a stable code (docs/layout.md): a support report item named
 * `"<CODE> <subject>"` and a line in the log, each once.
 *
 * @param code The code, such as `PROP_DROPPED`.
 * @param subject What it is about, such as `label.note`.
 * @internal
 */
export function note(code: string, subject: string): void {
  const name = `${code} ${subject}`;
  if (noted.has(name)) return;
  noted.add(name);
  abi.log("warn", `cairn.layout: ${name}`);
  reportDegraded("feature", name, "not_implemented");
}
