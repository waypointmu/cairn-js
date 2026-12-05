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
   * @param code A stable code.
   * @param message A message for people.
   */
  constructor(code: string, message: string) {
    super(message);
    this.name = "CairnError";
    this.code = code;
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
  /** The cairn name that is not supported, such as `"anim.progress"`. */
  readonly cairnName: string;
  /** The feature set the name belongs to, such as `"animation"` (section 3.2.11). */
  readonly feature: string;

  /**
   * @param cairnName The cairn name.
   * @param feature The feature set.
   */
  constructor(cairnName: string, feature: string) {
    super("UNSUPPORTED", `${cairnName} is not supported on this host (feature ${feature})`);
    this.name = "CairnUnsupported";
    this.cairnName = cairnName;
    this.feature = feature;
  }
}
