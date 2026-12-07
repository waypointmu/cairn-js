#!/usr/bin/env python3
"""Writes tests/vectors/xml-dom/*.json: XML text and the DOM (or the error) a conforming reader must produce.
The expectations are written by hand here, as an oracle independent of the reader under test.

DOM node: {name, attrs, attrOrder, children, text, line, col}; a text node is {text}. Lines count "\\n" from 1;
columns count UTF-8 bytes from 1; a byte-order mark is not counted. Errors: {code: "BAD_XML", line, col}.
"""
import json, os
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tests", "vectors", "xml-dom")
os.makedirs(out, exist_ok=True)

def el(name, line, col, attrs=None, children=None, text=""):
    attrs = attrs or []
    return {"name": name, "attrs": dict(attrs), "attrOrder": [k for k, _ in attrs],
            "children": children or [], "text": text, "line": line, "col": col}
def t(s): return {"text": s}
def put(name, xml, expect=None, error=None, ok=False):
    v = {"name": name, "xml": xml}
    if error: v["expectError"] = error
    elif ok: v["expectOk"] = True
    else: v["expect"] = expect
    with open(os.path.join(out, name + ".json"), "w", encoding="utf-8") as f:
        json.dump(v, f, ensure_ascii=False, indent=1); f.write("\n")
def err(line, col): return {"code": "BAD_XML", "line": line, "col": col}

put("d01-minimal", "<a/>", el("a", 1, 1))
put("d02-attrs-quotes", '<a x="1" y=\'two\' z="a>b" w=\'say "hi"\'/>',
    el("a", 1, 1, [("x", "1"), ("y", "two"), ("z", "a>b"), ("w", 'say "hi"')]))
put("d03-whitespace-text", "<r>\n  <a/>\n  <b>hi</b>\n</r>",
    el("r", 1, 1, children=[t("\n  "), el("a", 2, 3), t("\n  "), el("b", 3, 3, children=[t("hi")], text="hi"), t("\n")], text="\n  \n  \n"))
put("d04-comment-merge", "<r>x<!--c-->y</r>", el("r", 1, 1, children=[t("xy")], text="xy"))
put("d05-cdata", "<r>a<![CDATA[<b>&amp;]]>c</r>", el("r", 1, 1, children=[t("a<b>&amp;c")], text="a<b>&amp;c"))
put("d06-entities", '<r a="&lt;&amp;&#65;&#x42;">&gt;&quot;&apos;&#x1F600;</r>',
    el("r", 1, 1, [("a", "<&AB")], [t(">\"'\U0001F600")], ">\"'\U0001F600"))
put("d07-names-raw", '<fspace.bar-list a:b="1" xmlns:x="u"><x:y/></fspace.bar-list>',
    el("fspace.bar-list", 1, 1, [("a:b", "1"), ("xmlns:x", "u")], [el("x:y", 1, 38)]))
put("d08-unicode-columns", "<r>é<a/></r>", el("r", 1, 1, children=[t("é"), el("a", 1, 6)], text="é"))
put("d08b-unicode-names", '<é a="ü日本">日本語 😀</é>', el("é", 1, 1, [("a", "ü日本")], [t("日本語 😀")], "日本語 😀"))
put("d09-prolog", '<?xml version="1.0"?>\n<!-- c -->\n<r/>', el("r", 3, 1))
put("d10-depth-64", "<a>" * 64 + "</a>" * 64, ok=True)
put("d11-crlf", "<r>\r\n<a/>\r\n</r>", el("r", 1, 1, children=[t("\n"), el("a", 2, 1), t("\n")], text="\n\n"))
put("d12-attr-whitespace-kept", '<a x="1\n2\t3"/>', el("a", 1, 1, [("x", "1\n2\t3")]))
put("d13-bom", "\ufeff<a/>", el("a", 1, 1))
put("d14-attr-order", '<a z="1" a="2" m="3"/>', el("a", 1, 1, [("z", "1"), ("a", "2"), ("m", "3")]))
put("d15-empty-attr-and-text", '<a x=""></a>', el("a", 1, 1, [("x", "")]))
put("d16-trailing-whitespace-and-comment", "<a/>\n<!-- end -->\n", el("a", 1, 1))
put("d17-multiline-tag", '<a\n  x="1"\n  y="2"\n>\n<b/>\n</a>', el("a", 1, 1, [("x", "1"), ("y", "2")], [t("\n"), el("b", 5, 1), t("\n")], "\n\n"))
put("d18-cdata-crlf", "<r><![CDATA[a\r\nb]]></r>", el("r", 1, 1, children=[t("a\nb")], text="a\nb"))
put("d19-numeric-ref-in-text", "<r>&#x3C;&#60;</r>", el("r", 1, 1, children=[t("<<")], text="<<"))

put("x01-unclosed", "<a>", error=err(1, 4))
put("x02-mismatch", "<a></b>", error=err(1, 4))
put("x03-depth-65", "<a>" * 65 + "</a>" * 65, error=err(1, 193))
put("x04-unquoted", "<a x=1/>", error=err(1, 6))
put("x05-duplicate-attr", '<a x="1" x="2"/>', error=err(1, 10))
put("x06-unknown-entity", "<a>&bogus;</a>", error=err(1, 4))
put("x07-lt-in-attr", '<a x="<"/>', error=err(1, 7))
put("x08-doctype", "<!DOCTYPE a><a/>", error=err(1, 1))
put("x09-text-before-root", "text<a/>", error=err(1, 1))
put("x10-two-roots", "<a/><b/>", error=err(1, 5))
put("x11-text-after-root", "<a/>junk", error=err(1, 5))
put("x12-empty", "", error=err(1, 1))
put("x13-multiline-mismatch", "<a>\n  <b>\n  </c>\n</a>", error=err(3, 3))
put("x14-unterminated-comment", "<a><!-- x</a>", error=err(1, 4))
put("x15-missing-space", '<a x="1"y="2"/>', error=err(1, 9))
put("x16-bad-name", "<1a/>", error=err(1, 2))
put("x17-unterminated-cdata", "<a><![CDATA[x</a>", error=err(1, 4))
put("x18-bad-name-in-tag", "<a &/>", error=err(1, 4))
put("x19-char-ref-zero", "<a>&#0;</a>", error=err(1, 4))
put("x20-char-ref-bad-digits", "<a>&#xZZ;</a>", error=err(1, 4))
put("x21-unicode-column", "<a>é</b>", error=err(1, 6))
put("x22-entity-no-semicolon", "<a>&amp</a>", error=err(1, 4))
put("x23-reserved-attr", '<a __proto__="1"/>', error=err(1, 4))
put("x24-unclosed-attr-value", '<a x="1/>', error=err(1, 6))
put("x25-attr-no-equals", "<a x/>", error=err(1, 5))
put("x26-cdata-outside-root", "<![CDATA[x]]><a/>", error=err(1, 1))
put("x27-bom-error-col", "\ufeff<a>", error=err(1, 4))
put("x28-lone-slash", "<a/ >", error=err(1, 3))
print("wrote", len(os.listdir(out)))
