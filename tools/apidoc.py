#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Writes docs/api/<module>.md and docs/api/README.md from the exported declarations of src/*.ts,
# with their JSDoc comments. Run: python3 tools/apidoc.py
import glob, os, re

SRC, OUT = "src", "docs/api"
DECL = re.compile(r"^export\s+(?:default\s+)?(?:async\s+)?(function|class|const|let|type|interface)\s+([A-Za-z_]\w*)", re.M)
os.makedirs(OUT, exist_ok=True)
index = ["# API reference", "", "Generated from `src/` by `tools/apidoc.py`. Each module lists its exported names.", ""]
for path in sorted(glob.glob(f"{SRC}/*.ts")):
    mod = os.path.splitext(os.path.basename(path))[0]
    if mod in ("host",):
        continue
    text = open(path).read()
    entries = []
    for m in DECL.finditer(text):
        kind, name = m.group(1), m.group(2)
        # the JSDoc immediately above the declaration, if any
        before = text[:m.start()].rstrip()
        doc = ""
        if before.endswith("*/"):
            start = before.rfind("/**")
            doc = re.sub(r"^\s*\* ?", "", before[start:-2].replace("/**", ""), flags=re.M).strip()
        sig = text[m.start():text.find("\n", m.start())].strip()
        entries.append((kind, name, doc, sig))
    if not entries:
        continue
    lines = [f"# {mod}", "", f"Source: `src/{mod}.ts`.", ""]
    for kind, name, doc, sig in entries:
        lines += [f"## `{name}`", "", f"*{kind}*", ""]
        if doc:
            lines += [doc, ""]
        lines += ["```ts", sig, "```", ""]
    open(f"{OUT}/{mod}.md", "w").write("\n".join(lines))
    index.append(f"- [{mod}]({mod}.md): {len(entries)} exported names")
index.append("")
open(f"{OUT}/README.md", "w").write("\n".join(index))
print("api docs written:", len(index) - 5, "modules")
