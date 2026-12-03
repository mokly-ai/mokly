"""Join cross-side document key equality with the byte equality of each view.

Usage: python3 -I keys_vs_bytes.py DUMP_DIR HEAD_ROOT OUTPUT_DIR

Reads the plan and fallback dumps of one build and the entry details under
OUTPUT_DIR/mokly-viewer/entries. A view with `sameDocument: true` in its detail
has equal bytes on both sides. Prints the 2x2 table of key equality against
byte equality, and lists any route with an equal key and unequal bytes.
"""

import collections
import glob
import json
import os
import sys


def main():
    directory, head_root, output = sys.argv[1], os.path.realpath(sys.argv[2]), sys.argv[3]
    source_of = {}
    for path in glob.glob(os.path.join(directory, "fallback-*.json")):
        with open(path, encoding="utf-8") as handle:
            item = json.load(handle)
        source_of[item["fingerprint"]] = os.path.realpath(item["sourceRoot"])
    sides = {}
    for path in sorted(glob.glob(os.path.join(directory, "plan-*.json"))):
        with open(path, encoding="utf-8") as handle:
            plan = json.load(handle)
        side = "head" if source_of.get(plan["fallback"]) == head_root else "base"
        sides.setdefault(side, {r["route"]: r for r in plan["routes"]})
    head, base = sides["head"], sides["base"]
    same = {}
    for path in glob.glob(os.path.join(output, "mokly-viewer", "entries", "**", "*.json"), recursive=True):
        with open(path, encoding="utf-8") as handle:
            detail = json.load(handle)
        entry = detail.get("entry", {}).get("path")
        for view in detail.get("views", []):
            viewport = view.get("viewport")
            scheme = view.get("colorScheme")
            same[(entry, viewport, scheme)] = view.get("sameDocument") is True
    table = collections.Counter()
    bad = []
    for route, record in base.items():
        if route not in head:
            continue
        axes = record["axes"]
        viewport = axes.split("/")[0].replace("Some(", "").replace(")", "").lower()
        scheme = axes.split("/")[1].lower()
        view = (record["path"], None if viewport == "none" else viewport, scheme)
        if view not in same:
            table[("key-equal" if head[route]["documentKey"] == record["documentKey"] else "key-differs", "no-view-record")] += 1
            continue
        key_equal = head[route]["documentKey"] == record["documentKey"]
        bytes_equal = same[view]
        table[("key-equal" if key_equal else "key-differs", "bytes-equal" if bytes_equal else "bytes-differ")] += 1
        if key_equal and not bytes_equal:
            bad.append(route)
    for row, count in sorted(table.items()):
        print(f"  {count:6d}  {row[0]:11s}  {row[1]}")
    print(f"equal key with unequal bytes: {len(bad)}", bad[:20])


if __name__ == "__main__":
    main()
