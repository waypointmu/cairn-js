// SPDX-License-Identifier: GPL-3.0-or-later
// errors: the errors cairn throws. A raising stub throws CairnUnsupported (GMCP+ section 3.2.10).

/**
 * An error raised by cairn, with a stable `code` a package can test for.
 *
 * @example
 * try { cairn.ease("nope", 0.5); } catch (e) { if (e.code === "UNKNOWN_EASING") { ... } }
 */
export class CairnError extends Error {
  /** A stable machine-readable code, such as `"UNKNOWN_EASING"` or `"UNSUPPORTED"`. */
  readonly code: string;
  /**
   * The reason name from GMCP+ section 3.3.11 (Appendix D of the protocol), or null. Set on
   * `ABI_MISMATCH`, whose reason is `abi_mismatch`.
   */
  readonly reason: string | null;

  /**
   * @param code A stable code.
   * @param message A message for people.
   * @param reason The reason name from the report vocabulary, if the error has one.
   */
  constructor(code: string, message: string, reason: string | null = null) {
    super(message);
    this.name = "CairnError";
    this.code = code;
    this.reason = reason;
  }
}

/**
 * Raised by a raising stub: a call that returns a value or changes state a package reads back,
 * on a host that does not implement it. The package may catch it. See GMCP+ section 3.2.10.
 *
 * @example
 * try { value = host.thing(); } catch (e) { if (e.code === "UNSUPPORTED") { value = null; } }
 */
export class CairnUnsupported extends CairnError {
  /** The cairn name that is not supported, such as `"anim.progress"`. Also the error's `name`. */
  readonly cairnName: string;
  /** The feature set the name belongs to, such as `"animation"` (section 3.2.11). */
  readonly feature: string;

  /**
   * @param cairnName The cairn name.
   * @param feature The feature set.
   */
  constructor(cairnName: string, feature: string) {
    super("UNSUPPORTED", `${cairnName} is not supported on this host (feature ${feature})`);
    // The spec (3.2.10) says the error carries `name`, the cairn name; `cairnName` is the same value.
    this.name = cairnName;
    this.cairnName = cairnName;
    this.feature = feature;
  }
}
