#!/usr/bin/env python3
"""Checks the compiled forms in tests/vectors/xml against the JSON schemas of the GMCP+ specification.

  python3 tools/check_vectors.py /path/to/gmcp-plus
Needs the `jsonschema` package. Vectors of deliberately odd XML (no id, no screens, no art) are listed in LOOSE.
"""
import json, os, sys
from jsonschema import Draft202012Validator
from referencing import Registry, Resource

here = os.path.dirname(os.path.abspath(__file__))
schemas = os.path.join(sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, "..", "..", "gmcp-plus"), "schemas")
load = lambda n: json.load(open(os.path.join(schemas, n + ".schema.json")))
docs = {n: load(n) for n in ("layout", "widget-defs", "widget-catalogue", "gmcp")}
registry = Registry().with_resources([(d["$id"], Resource.from_contents(d)) for d in docs.values()])
kinds = {"parse": "layout", "defs": "widget-defs", "catalogue": "widget-catalogue", "gmcp": "gmcp"}
LOOSE = {"defs-edge", "e12-no-screen", "e19-no-version-no-id", "e07-actions-args", "e08b-palettes-literal-by"}

bad = 0
d = os.path.join(here, "..", "tests", "vectors", "xml")
for f in sorted(os.listdir(d)):
    if not f.endswith(".json"):
        continue
    v = json.load(open(os.path.join(d, f)))
    kind = kinds.get(v.get("kind", "parse"))
    if not kind or f[:-5] in LOOSE:
        continue
    errors = list(Draft202012Validator(docs[kind], registry=registry).iter_errors(v["expect"]))
    if errors:
        bad += 1
        print(f, errors[0].json_path, errors[0].message[:200])
print("vectors against the schemas:", "ok" if not bad else f"{bad} failed")
sys.exit(1 if bad else 0)
