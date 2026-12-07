// SPDX-License-Identifier: GPL-3.0-or-later
// Filters and text templates (amendment A11): the two ways cairn.layout evaluates them.
//
//   native   `nativeExpr` turns a filtered binding or a template into ONE native expression plus the vars it
//            reads, for `computed(expr, vars)`. No script runs; the host's expression engine evaluates it.
//   script   `render` evaluates the same value in script, from a document reader. It serves action
//            arguments, `to`, `show`, `when`, widget-definition attributes, and any prop whose native form
//            needs a function the host's expression language lacks (the degrade path).
//
// Both follow the reference (waypointmu-studio internal/preview/template.go): filters apply left to right,
// a missing value is the empty string, and `default:` replaces a missing or empty value.

type Bind = { pkg: string; path: string };
/** A filtered binding or a template of the compiled form. @internal */
export interface TemplateValue {
  bind?: Bind;
  filters?: string[];
  tpl?: (string | { bind: Bind; filters?: string[] })[];
}

/** The functions of the expression language every host has (waypointmu/ui/expr.go). @internal */
export const BASE_FUNCTIONS = ["min", "max", "round", "floor", "ceil", "abs", "pct", "str", "upper", "lower", "len"];

/** True for a value that is a filtered binding or a template. @internal */
export const isTemplate = (v: any): boolean =>
  v !== null && typeof v === "object" && (Array.isArray(v.tpl) || (v.bind !== undefined && Array.isArray(v.filters) && v.filters.length > 0));

// ---------------------------------------------------------------------------------------------
// Script evaluation

const sortedJSON = (v: any): string => {
  if (Array.isArray(v)) return "[" + v.map(sortedJSON).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + sortedJSON(v[k])).join(",") + "}";
  return JSON.stringify(v);
};

/**
 * The text of a data value, as the reference prints it: integers without a decimal point, true and false,
 * arrays joined with ", ", objects as JSON with sorted keys, a missing value as "".
 * @internal
 */
export function valueText(v: unknown): string {
  if (v === undefined || v === null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number") {
    if (Number.isInteger(v) && Math.abs(v) < 1e21) return String(v);
    const s = String(v);
    if (/e/.test(s)) return Math.abs(v) < 1 ? v.toFixed(20).replace(/0+$/, "") : BigInt(Math.round(v)).toString();
    return s;
  }
  if (typeof v === "boolean") return v ? "true" : "false";
  if (Array.isArray(v)) return v.map(valueText).join(", ");
  if (typeof v === "object") return sortedJSON(v);
  return String(v);
}

const FLOAT = /^[+-]?(\d+\.?\d*([eE][+-]?\d+)?|\.\d+([eE][+-]?\d+)?)$/;
// Go's strconv.ParseFloat for the forms a value can take; null when it does not parse.
function parseFloat64(s: string): number | null {
  if (!FLOAT.test(s)) return null;
  const x = Number(s);
  return Number.isFinite(x) ? x : null;
}

// strconv.FormatFloat(x, 'f', n, 64): JS toFixed is exact too, but rounds an exact tie up where Go rounds to even.
function fixed(x: number, n: number): string {
  const a = Math.abs(x);
  const t = a * Math.pow(2, n + 1);
  if (Number.isInteger(t) && t % 2 === 1 && t < 9007199254740992) {
    let q = (BigInt(t) * 5n ** BigInt(n) - 1n) / 2n;
    if (q % 2n === 1n) q += 1n;
    let s = q.toString();
    if (n > 0) {
      s = s.padStart(n + 1, "0");
      s = s.slice(0, s.length - n) + "." + s.slice(s.length - n);
    }
    return (x < 0 ? "-" : "") + s;
  }
  return x.toFixed(n);
}

/**
 * The reference's SI format: scale by 1000 up to P, one decimal with a trailing ".0" dropped, then
 * `value prefix+unit`: 6.4e9 with "W" is "6.4 GW", 150 is "150 W".
 * @internal
 */
export function siFormat(x: number, unit: string): string {
  const prefixes = ["", "k", "M", "G", "T", "P"];
  let i = 0;
  const neg = x < 0;
  x = Math.abs(x);
  // the prefix is chosen after rounding: 999.96 is "1 k", not "1000"
  while (i < prefixes.length - 1 && Number(fixed(x, 1)) >= 1000) {
    x /= 1000;
    i++;
  }
  let s = fixed(x, 1);
  if (s.endsWith(".0")) s = s.slice(0, -2);
  if (neg) s = "-" + s;
  return s + " " + prefixes[i] + unit;
}

/**
 * Applies one filter to a value's text.
 * @param f The filter.
 * @param v The text so far.
 * @param present False when the bound value was missing.
 * @returns The new text.
 * @internal
 */
export function applyFilter(f: string, v: string, present: boolean): string {
  if (f === "upper") return v.toUpperCase();
  if (f === "lower") return v.toLowerCase();
  if (f.startsWith("map:")) {
    let other = "";
    for (const pair of f.slice(4).split(",")) {
      const c = pair.indexOf("=");
      if (c < 0) continue;
      if (pair.slice(0, c) === v) return pair.slice(c + 1);
      if (pair.slice(0, c) === "*") other = pair.slice(c + 1);
    }
    return other;
  }
  if (f === "%d") {
    const x = parseFloat64(v);
    return x === null ? v : String(Math.sign(x) * Math.round(Math.abs(x)) || 0);
  }
  if (f.startsWith("%.")) {
    const x = parseFloat64(v);
    return x === null ? v : fixed(x, Number(f.slice(2, -1)));
  }
  if (f.startsWith("si:")) {
    const x = parseFloat64(v);
    return x === null ? v : siFormat(x, f.slice(3));
  }
  if (f.startsWith("default:")) return !present || v === "" ? f.slice(8) : v;
  return v;
}

/**
 * Applies filters to a value that was read: its text, then each filter in order.
 * @internal
 */
export function filtered(raw: unknown, filters: string[] = []): string {
  const present = raw !== undefined && raw !== null;
  let s = present ? valueText(raw) : "";
  for (const f of filters) s = applyFilter(f, s, present);
  return s;
}

/**
 * Evaluates a filtered binding or a template in script.
 * @param v The compiled value.
 * @param read Reads `(pkg, path)` from the data; undefined when missing.
 * @returns The text.
 * @internal
 */
export function render(v: TemplateValue, read: (pkg: string, path: string) => unknown): string {
  const one = (b: { bind: Bind; filters?: string[] }): string => {
    const raw = read(b.bind.pkg, b.bind.path);
    const present = raw !== undefined;
    let s = present ? valueText(raw) : "";
    for (const f of b.filters || []) s = applyFilter(f, s, present);
    return s;
  };
  if (v.tpl) return v.tpl.map((p) => (typeof p === "string" ? p : one(p))).join("");
  return one(v as { bind: Bind; filters?: string[] });
}

// ---------------------------------------------------------------------------------------------
// Native expression

const quote = (s: string): string => "'" + s.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";

/**
 * Builds the native expression of a filtered binding or a template, or null when it needs a function the host's
 * expression language does not have (the caller then evaluates in script).
 *
 * | filter | expression, with `E` the value so far |
 * |---|---|
 * | `upper`, `lower` | `upper(E)`, `lower(E)` |
 * | `%d` | `fmt(E, 0)`; without `fmt`, `str(round(E))` |
 * | `%.Nf` | `fmt(E, N)` (needs `fmt`) |
 * | `si:U` | `si(E, 'U')` (needs `si`) |
 * | `default:T` | `(E == null \|\| E == '' ? 'T' : E)` |
 *
 * A template joins quoted literals and filtered operands with `+`, starting with `'' +` when it begins with a
 * binding so that two numbers are never added. Each distinct binding is one var `v1`, `v2`, ... .
 *
 * @param v The compiled value.
 * @param funcs The functions the host's expression language has.
 * @param source Turns `(pkg, path)` into a binding source (`gmcp:...` or `data:...`).
 * @returns `{expr, vars}` for `computed`, or null.
 * @internal
 */
export function nativeExpr(v: TemplateValue, funcs: string[], source: (pkg: string, path: string) => string): { expr: string; vars: Record<string, string> } | null {
  const has = (f: string): boolean => funcs.indexOf(f) >= 0;
  const vars: Record<string, string> = {};
  const names = new Map<string, string>();
  const nameOf = (pkg: string, path: string): string => {
    const src = source(pkg, path);
    let n = names.get(src);
    if (!n) {
      n = "v" + (names.size + 1);
      names.set(src, n);
      vars[n] = src;
    }
    return n;
  };
  const operand = (b: { bind: Bind; filters?: string[] }): string | null => {
    let e = nameOf(b.bind.pkg, b.bind.path);
    for (const f of b.filters || []) {
      if (f === "upper" || f === "lower") {
        if (!has(f)) return null;
        e = `${f}(${e})`;
      } else if (f === "%d") {
        if (has("fmt")) e = `fmt(${e}, 0)`;
        else if (has("str") && has("round")) e = `str(round(${e}))`;
        else return null;
      } else if (f.startsWith("%.")) {
        if (!has("fmt")) return null;
        e = `fmt(${e}, ${Number(f.slice(2, -1))})`;
      } else if (f.startsWith("si:")) {
        if (!has("si")) return null;
        e = `si(${e}, ${quote(f.slice(3))})`;
      } else if (f.startsWith("default:")) {
        e = `(${e} == null || ${e} == '' ? ${quote(f.slice(8))} : ${e})`;
      } else return null;
    }
    return e;
  };
  if (!v.tpl) {
    const e = operand(v as { bind: Bind; filters?: string[] });
    return e === null ? null : { expr: e, vars };
  }
  const terms: string[] = [];
  let lit = "";
  const flush = (): void => {
    if (lit !== "") terms.push(quote(lit));
    lit = "";
  };
  for (const p of v.tpl) {
    if (typeof p === "string") {
      lit += p;
      continue;
    }
    flush();
    const e = operand(p);
    if (e === null) return null;
    terms.push(e);
  }
  flush();
  if (terms.length === 0) return { expr: "''", vars };
  if (terms[0][0] !== "'") terms.unshift("''");
  return { expr: terms.join(" + "), vars };
}
