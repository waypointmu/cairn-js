// SPDX-License-Identifier: GPL-3.0-or-later
// xml: A small XML reader that produces a neutral DOM. Layer 1 of the layout loader: a host may supply its own
// parser (`abi.xml.parse`); otherwise the portable scanner below reads the text. The scanner is written so it
// ports line for line to pure Lua 5.1: one pass, `indexOf`/`find` plain searches and byte tests, no regular
// expressions, no library.

import { CairnError } from "./errors";
import { abi } from "./host";

/**
 * A text node of the DOM. Adjacent character data (text, CDATA, entity expansions) is one node; comments and
 * processing instructions are dropped.
 */
export interface XText {
  text: string;
}

/**
 * An element of the DOM.
 *
 * - `name`: the name as written (`fspace.bar-list`, `a:b`); the reader does not interpret prefixes.
 * - `attrs`: attribute values by name; `attrOrder`: the names in document order. A duplicate attribute is an error.
 * - `children`: child elements and text nodes in document order, whitespace-only text included.
 * - `text`: the element's own text, its text children joined.
 * - `line`, `col`: where its start tag begins; lines count `\n` from 1, columns count UTF-8 bytes from 1.
 */
export interface XNode {
  name: string;
  attrs: Record<string, string>;
  attrOrder: string[];
  children: (XNode | XText)[];
  text: string;
  line: number;
  col: number;
}

/** The longest XML text read, in characters. The spec sets no layout limit; this reuses 3.3.2's 2 MiB module limit. */
export const MAX_XML_CHARS = 2 * 1024 * 1024;
/** The deepest element nesting read. */
export const MAX_XML_DEPTH = 64;

/** An XML error: code `BAD_XML`, with the position of the first problem. */
export class XmlError extends CairnError {
  /** The line, from 1. */
  readonly line: number;
  /** The column in UTF-8 bytes, from 1. */
  readonly col: number;
  /**
   * @param msg What is wrong.
   * @param line The line.
   * @param col The column.
   */
  constructor(msg: string, line: number, col: number) {
    super("BAD_XML", `xml: line ${line}, column ${col}: ${msg}`);
    this.line = line;
    this.col = col;
  }
}

/** The number of UTF-8 bytes of text[a..b). @internal */
export function utf8Bytes(text: string, a: number, b: number): number {
  let n = 0;
  for (let i = a; i < b; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < b) {
      n += 4;
      i++;
    } else n += 3;
  }
  return n;
}

function fail(text: string, pos: number, msg: string): never {
  const end = Math.min(pos, text.length);
  let line = 1;
  let ls = text.charCodeAt(0) === 0xfeff ? 1 : 0; // a byte-order mark is not counted
  for (let i = text.indexOf("\n"); i !== -1 && i < end; i = text.indexOf("\n", i + 1)) {
    line++;
    ls = i + 1;
  }
  throw new XmlError(msg, line, utf8Bytes(text, ls, end) + 1);
}

// Name characters by code unit: 1 = may start a name, 2 = may continue one.
const NAME_START = new Uint8Array(128);
const NAME_CHAR = new Uint8Array(128);
for (let c = 65; c <= 90; c++) NAME_START[c] = NAME_START[c + 32] = 1;
NAME_START[95] = NAME_START[58] = 1; // _ :
for (let c = 0; c < 128; c++) NAME_CHAR[c] = NAME_START[c];
for (let c = 48; c <= 57; c++) NAME_CHAR[c] = 1;
NAME_CHAR[45] = NAME_CHAR[46] = 1; // - .

const isSpace = (c: number): boolean => c === 32 || c === 9 || c === 10 || c === 13;

/** Decodes the five predefined entities and numeric references, and normalises line ends. */
function decode(text: string, raw: string, pos: number): string {
  let out = "";
  let from = 0;
  for (let i = raw.indexOf("&"); i !== -1; i = raw.indexOf("&", from)) {
    out += raw.slice(from, i);
    const semi = raw.indexOf(";", i + 1);
    if (semi === -1) fail(text, pos + i, "an entity has no ';'");
    const name = raw.slice(i + 1, semi);
    if (name === "lt") out += "<";
    else if (name === "gt") out += ">";
    else if (name === "amp") out += "&";
    else if (name === "quot") out += '"';
    else if (name === "apos") out += "'";
    else if (name.charCodeAt(0) === 35) {
      const hex = name.charCodeAt(1) === 120;
      const digits = hex ? name.slice(2) : name.slice(1);
      let code = 0;
      let ok = digits.length > 0 && digits.length <= 8;
      for (let k = 0; ok && k < digits.length; k++) {
        const d = digits.charCodeAt(k);
        let v = -1;
        if (d >= 48 && d <= 57) v = d - 48;
        else if (hex && d >= 97 && d <= 102) v = d - 87;
        else if (hex && d >= 65 && d <= 70) v = d - 55;
        if (v < 0) ok = false;
        else code = code * (hex ? 16 : 10) + v;
      }
      if (!ok || code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) fail(text, pos + i, "a character reference is not valid");
      out += String.fromCodePoint(code);
    } else fail(text, pos + i, `unknown entity &${name};`);
    from = semi + 1;
  }
  out += from === 0 ? raw : raw.slice(from);
  return norm(out);
}

function norm(s: string): string {
  return s.indexOf("\r") === -1 ? s : s.split("\r\n").join("\n").split("\r").join("\n");
}

/** The scanner's state, so a read can pause and resume (see `layout.parseXMLChunked`). */
export class XmlScanner {
  private i = 0;
  private stack: XNode[] = [];
  private root: XNode | null = null;
  private count = 0;
  // the line/column tracker: how far it has counted, the current line, and the bytes since the line began
  private tp = 0;
  private tline = 1;
  private tcol = 0;
  private nl = -2; // index of the next "\n" at or after tp; -1: none

  /** @param text The XML text. */
  constructor(private text: string) {
    if (text.length > MAX_XML_CHARS) fail(text, 0, `the XML is longer than ${MAX_XML_CHARS} characters`);
    if (text.charCodeAt(0) === 0xfeff) this.i = this.tp = 1;
  }

  /** True when the whole text has been read. */
  get done(): boolean {
    return this.root !== null && this.stack.length === 0 && this.i >= this.text.length;
  }

  /** The root element, once `done`. */
  result(): XNode {
    if (!this.done || !this.root) fail(this.text, this.i, "the XML has not been read to its end");
    return this.root;
  }

  /** Moves the tracker to p (never backwards) and returns the 1-based column in UTF-8 bytes; `tline` is the line. */
  private track(p: number): number {
    const t = this.text;
    if (this.nl === -2) this.nl = t.indexOf("\n");
    while (this.nl !== -1 && this.nl < p) {
      this.tline++;
      this.tp = this.nl + 1;
      this.tcol = 0;
      this.nl = t.indexOf("\n", this.tp);
    }
    if (p > this.tp) {
      this.tcol += utf8Bytes(t, this.tp, p);
      this.tp = p;
    }
    return this.tcol + 1;
  }

  private name(): string {
    const t = this.text;
    const start = this.i;
    let i = start;
    const c0 = t.charCodeAt(i);
    if (!(c0 > 127 || NAME_START[c0] === 1)) fail(t, i, "a name was expected");
    i++;
    for (;;) {
      const c = t.charCodeAt(i);
      if (c > 127 || NAME_CHAR[c] === 1) i++;
      else break;
    }
    this.i = i;
    return t.slice(start, i);
  }

  private skipSpace(): void {
    const t = this.text;
    let i = this.i;
    while (isSpace(t.charCodeAt(i))) i++;
    this.i = i;
  }

  private addText(s: string): void {
    const el = this.stack[this.stack.length - 1];
    const last = el.children[el.children.length - 1];
    if (last && "text" in last && !("name" in last)) (last as XText).text += s;
    else el.children.push({ text: s });
    el.text += s;
  }

  /** Reads until `budgetMs` has passed (0: no limit) or the text ends. Returns true when finished. */
  run(budgetMs = 0): boolean {
    const t = this.text;
    const n = t.length;
    const deadline = budgetMs > 0 ? Date.now() + budgetMs : 0;
    while (this.i < n) {
      if (deadline && (++this.count & 127) === 0 && Date.now() > deadline) return false;
      const lt = t.indexOf("<", this.i);
      if (lt === -1) {
        if (this.stack.length) fail(t, n, `the element <${this.stack[this.stack.length - 1].name}> is not closed`);
        if (this.root === null) fail(t, n, "there is no root element");
        for (let k = this.i; k < n; k++) if (!isSpace(t.charCodeAt(k))) fail(t, k, "text after the root element");
        this.i = n;
        break;
      }
      if (lt > this.i) {
        const seg = t.slice(this.i, lt);
        if (this.stack.length === 0) {
          for (let k = 0; k < seg.length; k++) if (!isSpace(seg.charCodeAt(k))) fail(t, this.i + k, this.root ? "text after the root element" : "text before the root element");
        } else this.addText(seg.indexOf("&") !== -1 ? decode(t, seg, this.i) : norm(seg));
        this.i = lt;
      }
      const c1 = t.charCodeAt(lt + 1);
      if (c1 === 33) {
        if (t.startsWith("<!--", lt)) {
          const end = t.indexOf("-->", lt + 4);
          if (end === -1) fail(t, lt, "a comment is not closed");
          this.i = end + 3;
        } else if (t.startsWith("<![CDATA[", lt)) {
          if (this.stack.length === 0) fail(t, lt, "CDATA outside the root element");
          const end = t.indexOf("]]>", lt + 9);
          if (end === -1) fail(t, lt, "a CDATA section is not closed");
          this.addText(norm(t.slice(lt + 9, end)));
          this.i = end + 3;
        } else fail(t, lt, "a DTD or other <! declaration is not allowed");
      } else if (c1 === 63) {
        const end = t.indexOf("?>", lt + 2);
        if (end === -1) fail(t, lt, "a processing instruction is not closed");
        this.i = end + 2;
      } else if (c1 === 47) {
        this.i = lt + 2;
        const nm = this.name();
        this.skipSpace();
        if (t.charCodeAt(this.i) !== 62) fail(t, this.i, "'>' was expected");
        this.i++;
        const open = this.stack.pop();
        if (!open) fail(t, lt, "an end tag has no start tag");
        if (open.name !== nm) fail(t, lt, `the end tag </${nm}> does not match <${open.name}>`);
      } else {
        if (this.stack.length === 0 && this.root !== null) fail(t, lt, "more than one root element");
        if (this.stack.length >= MAX_XML_DEPTH) fail(t, lt, `elements are nested deeper than ${MAX_XML_DEPTH}`);
        const col = this.track(lt);
        const line = this.tline;
        this.i = lt + 1;
        const el: XNode = { name: this.name(), attrs: {}, attrOrder: [], children: [], text: "", line, col };
        let selfClosed = false;
        for (;;) {
          const before = this.i;
          this.skipSpace();
          const c = t.charCodeAt(this.i);
          if (c === 62) {
            this.i++;
            break;
          }
          if (c === 47) {
            if (t.charCodeAt(this.i + 1) !== 62) fail(t, this.i, "'>' was expected after '/'");
            this.i += 2;
            selfClosed = true;
            break;
          }
          if (this.i === before) fail(t, this.i, "a space was expected between attributes");
          if (this.i >= n) fail(t, n, "a start tag is not closed");
          const apos = this.i;
          const aname = this.name();
          if (aname === "__proto__") fail(t, apos, "the attribute name __proto__ is reserved");
          if (Object.prototype.hasOwnProperty.call(el.attrs, aname)) fail(t, apos, `the attribute ${aname} is repeated`);
          this.skipSpace();
          if (t.charCodeAt(this.i) !== 61) fail(t, this.i, `'=' was expected after the attribute ${aname}`);
          this.i++;
          this.skipSpace();
          const q = t.charCodeAt(this.i);
          if (q !== 34 && q !== 39) fail(t, this.i, `the value of ${aname} must be in quotes`);
          const end = t.indexOf(q === 34 ? '"' : "'", this.i + 1);
          if (end === -1) fail(t, this.i, `the value of ${aname} is not closed`);
          const rawv = t.slice(this.i + 1, end);
          const bad = rawv.indexOf("<");
          if (bad !== -1) fail(t, this.i + 1 + bad, "'<' is not allowed in an attribute value");
          el.attrs[aname] = rawv.indexOf("&") === -1 ? norm(rawv) : decode(t, rawv, this.i + 1);
          el.attrOrder.push(aname);
          this.i = end + 1;
        }
        if (this.stack.length) this.stack[this.stack.length - 1].children.push(el);
        else this.root = el;
        if (!selfClosed) this.stack.push(el);
      }
    }
    if (this.i >= n && this.stack.length) fail(t, n, `the element <${this.stack[this.stack.length - 1].name}> is not closed`);
    if (this.i >= n && this.root === null) fail(t, n, "there is no root element");
    return true;
  }
}

/**
 * Reads XML text into the neutral DOM with the portable scanner, ignoring any host parser.
 *
 * @param text The XML.
 * @returns The root element.
 * @throws {XmlError} `BAD_XML` with `line` and `col`.
 */
export function parseScript(text: string): XNode {
  const s = new XmlScanner(text);
  s.run(0);
  return s.result();
}

/**
 * Reads XML text into the neutral DOM. A host that provides `abi.xml.parse` (a proposed ABI entry) parses
 * natively; otherwise the portable scanner is used. Both return the same DOM.
 *
 * @param text The XML.
 * @returns The root element.
 * @throws {XmlError} `BAD_XML` with `line` and `col`.
 *
 * @example
 * const dom = cairn.xml.parse('<layout id="a"><label text="hi"/></layout>');
 */
export function parse(text: string): XNode {
  if (abi.xml) {
    let r: any;
    try {
      r = abi.xml.parse(text);
    } catch (e: any) {
      throw new XmlError(String(e && e.message ? e.message : e), (e && e.line) || 1, (e && e.col) || 1);
    }
    if (r && typeof r.name === "string" && r.attrs && Array.isArray(r.children)) return r as XNode;
    throw new XmlError("the host's XML parser returned an unknown shape", 1, 1);
  }
  return parseScript(text);
}

/** The XML reader's public names, as installed on the cairn object. */
export const xml = { parse, parseScript, XmlError, MAX_XML_CHARS, MAX_XML_DEPTH };
