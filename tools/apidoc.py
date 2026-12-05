#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Generates the API reference from the JSDoc in src/*.ts.
#
# Writes docs/api/<module>.md for each module with exported names, and docs/api/README.md.
# Each exported declaration and each public class member needs a JSDoc block: the summary,
# then @param, @returns, @throws, @example, @degrades, @internal tags. Undocumented exports are
# reported and fail the run with --strict.
#
# Usage: python3 tools/apidoc.py [--strict]
import glob
import os
import re
import sys

SRC, OUT = "src", "docs/api"
EXPORT = re.compile(r"^export\s+(?:default\s+)?(?:async\s+)?(function|class|const|let|type|interface)\s+([A-Za-z_]\w*)", re.M)
MEMBER = re.compile(r"^  (?:get |set |static |readonly |private |protected )*([A-Za-z_]\w*)\s*(\(|:|=|\s*$)", re.M)
TAG = re.compile(r"^@(\w+)\s*(.*)$")


def jsdoc_before(text, pos):
    """The JSDoc block that ends just before pos, parsed into summary and tags, or None."""
    head = text[:pos].rstrip()
    if not head.endswith("*/"):
        return None
    start = head.rfind("/**")
    if start < 0:
        return None
    body = head[start + 3:-2]
    lines = [re.sub(r"^\s*\* ?", "", l) for l in body.split("\n")]
    summary, tags, cur = [], [], None
    for l in lines:
        m = TAG.match(l.strip())
        if m:
            cur = [m.group(1), m.group(2)]
            tags.append(cur)
        elif cur is not None:
            cur[1] += "\n" + l
        else:
            summary.append(l)
    return {"summary": "\n".join(summary).strip(), "tags": [(t, v.strip()) for t, v in tags]}


def render_tags(tags):
    out = []
    for name, value in tags:
        if name == "param":
            m = re.match(r"(\S+)\s*(.*)", value, re.S)
            if m:
                out.append(f"- `{m.group(1)}`: {m.group(2).strip()}")
        elif name == "returns":
            out.append(f"- Returns: {value}")
        elif name == "throws":
            out.append(f"- Throws: {value}")
        elif name == "degrades":
            out.append(f"- **Degrades:** {value}")
        elif name == "example":
            out.append("```js\n" + value.strip() + "\n```")
        elif name == "internal":
            out.append("*Internal: not part of the public API.*")
    return out


def main():
    strict = "--strict" in sys.argv
    os.makedirs(OUT, exist_ok=True)
    index = ["# API reference", "", "Generated from the JSDoc in `src/` by `tools/apidoc.py`.", ""]
    missing = []
    for path in sorted(glob.glob(f"{SRC}/*.ts")):
        mod = os.path.splitext(os.path.basename(path))[0]
        if mod == "host":
            continue
        text = open(path).read()
        entries = []
        for m in EXPORT.finditer(text):
            kind, name = m.group(1), m.group(2)
            doc = jsdoc_before(text, m.start())
            if doc is None:
                missing.append(f"{mod}.{name}")
            sig = text[m.start():text.find("\n", m.start())].strip()
            members = []
            if kind == "class":
                end = text.find("\n}\n", m.end())
                body = text[m.end():end if end > 0 else len(text)]
                for mm in MEMBER.finditer(body):
                    mname = mm.group(1)
                    if mname in ("constructor",) or mname.startswith("_"):
                        continue
                    if re.search(r"\bprivate\b", mm.group(0)) or re.search(r"\bprotected\b", mm.group(0)):
                        continue
                    mdoc = jsdoc_before(body, mm.start())
                    if mdoc is None:
                        missing.append(f"{mod}.{name}.{mname}")
                    members.append((mname, mm.group(0).strip(), mdoc))
            entries.append((kind, name, doc, sig, members))
        if not entries:
            continue
        lines = [f"# {mod}", "", f"Source: `src/{mod}.ts`.", ""]
        for kind, name, doc, sig, members in entries:
            lines += [f"## `{name}`", "", f"*{kind}*", ""]
            if doc:
                lines += [doc["summary"], ""]
                lines += render_tags(doc["tags"]) + [""]
            lines += ["```ts", sig, "```", ""]
            for mname, msig, mdoc in members:
                lines += [f"### `{name}.{mname}`", ""]
                if mdoc:
                    lines += [mdoc["summary"], ""] + render_tags(mdoc["tags"]) + [""]
                lines += ["```ts", msig, "```", ""]
        open(f"{OUT}/{mod}.md", "w").write("\n".join(lines))
        index.append(f"- [{mod}]({mod}.md): {len(entries)} exported names")
    index += ["", f"Undocumented: {len(missing)}" + (" (run with --strict to fail)" if missing else "")]
    open(f"{OUT}/README.md", "w").write("\n".join(index) + "\n")
    print(f"api docs: {len(index) - 5} modules; undocumented exports: {len(missing)}")
    for m in missing:
        print("  undocumented:", m)
    if strict and missing:
        sys.exit(1)


if __name__ == "__main__":
    main()
