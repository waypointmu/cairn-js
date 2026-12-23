// SPDX-License-Identifier: GPL-3.0-or-later
// version: the cairn version, the host ABI version this library needs, and the load-time check.
// index.ts imports this module first, so the check runs before any module that calls the host.
import { abi } from "./host";
import { CairnError } from "./errors";

/** The cairn version of this build (semver). It changes with the library. */
export const version = "0.9.10";

/**
 * The host ABI version this library needs (an integer). It changes when any entry of the ABI
 * changes shape; see docs/abi.md. The host's `abi.version` must equal it, or the library does not load.
 */
export const abiVersion = 18;

/** The engine a host must be at least, as the library record states it (manifest.json). */
export const requiresEngine = ">=0.1.0-beta9";

// The fast check beneath the engine requirement: a host with another ABI shape is refused at load,
// with the reason the engine reports as abi_mismatch (GMCP+ section 3.3.11).
if (abi.version !== abiVersion) {
  throw new CairnError("ABI_MISMATCH", `cairn ${version} needs host ABI ${abiVersion}; the host provides ${String(abi.version)}`, "abi_mismatch");
}
