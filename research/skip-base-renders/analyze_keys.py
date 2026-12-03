"""Compare the research dumps of the head and the base side of one build.

Usage: python3 -I analyze_keys.py DUMP_DIR HEAD_ROOT

Reads plan-*.json, renderkeys-*.json, environment-*.json, and fallback-*.json
from DUMP_DIR. Prints which document key parts differ between the sides, and
which render input key parts differ, with counts.
"""

import collections
import glob
import json
import os
import sys


def load(pattern):
    items = []
    for path in sorted(glob.glob(pattern)):
        with open(path, encoding="utf-8") as handle:
            items.append((os.path.basename(path), json.load(handle)))
    return items


def main():
    directory, head_root = sys.argv[1], os.path.realpath(sys.argv[2])
    plans = load(os.path.join(directory, "plan-*.json"))
    print(f"plan dumps: {len(plans)}")
    sides = {}
    source_of = {}
    for _, item in load(os.path.join(directory, "fallback-*.json")):
        source_of[item["fingerprint"]] = os.path.realpath(item["sourceRoot"])
    for name, plan in plans:
        root = source_of.get(plan["fallback"], os.path.realpath(plan["repoRoot"]))
        side = "head" if root == head_root else "base"
        print(f"  {name}: side={side} root={plan['repoRoot']} routes={len(plan['routes'])} fallback={plan['fallback']}")
        sides.setdefault(side, []).append(plan)
    if "head" not in sides or "base" not in sides:
        print("missing a side")
        return
    head = {route["route"]: route for route in sides["head"][0]["routes"]}
    base = {route["route"]: route for route in sides["base"][0]["routes"]}
    common = sorted(set(head) & set(base))
    print(f"routes: head={len(head)} base={len(base)} common={len(common)}")
    equal_keys = sum(1 for route in common if head[route]["documentKey"] == base[route]["documentKey"])
    print(f"equal document keys: {equal_keys}")
    parts = ["config", "routing", "source", "path", "axes", "reload", "entry",
             "public", "observed", "components"]
    differ = collections.Counter()
    only = collections.Counter()
    definition_differs = 0
    link_differs = 0
    for route in common:
        h, b = head[route], base[route]
        changed = [part for part in parts if h[part] != b[part]]
        hd = [d["key"] for d in h["definitions"]]
        bd = [d["key"] for d in b["definitions"]]
        if hd != bd:
            changed.append("definitions")
            definition_differs += 1
        hl = [l["documentKey"] for l in h["links"]]
        bl = [l["documentKey"] for l in b["links"]]
        if hl != bl:
            changed.append("links")
            link_differs += 1
        for part in changed:
            differ[part] += 1
        only[tuple(changed)] += 1
    print("routes in which each document key part differs:")
    for part, count in differ.most_common():
        print(f"  {part}: {count}")
    print("combinations of differing parts:")
    for combination, count in only.most_common(15):
        print(f"  {list(combination)}: {count}")
    sample = next((r for r in common if head[r]["config"] != base[r]["config"]), None)
    if sample:
        print(f"config sample {sample}: head={head[sample]['config']} base={base[sample]['config']}")
    sample = next((r for r in common if head[r]["entry"] != base[r]["entry"]), None)
    if sample:
        print("entry json differs, sample:", sample)
        print("  head:", head[sample]["entryJson"][:600])
        print("  base:", base[sample]["entryJson"][:600])
    sample = next((r for r in common if [l["documentKey"] for l in head[r]["links"]] != [l["documentKey"] for l in base[r]["links"]]), None)
    if sample:
        print("links differ, sample:", sample)
        print("  head:", head[sample]["links"])
        print("  base:", base[sample]["links"])
    sample = next((r for r in common if head[r]["public"] != base[r]["public"]), None)
    if sample:
        print("public differs, sample:", sample, head[sample]["public"][:5], base[sample]["public"][:5])
    sample = next((r for r in common if head[r]["observed"] != base[r]["observed"]), None)
    if sample:
        print("observed differs, sample:", sample, head[sample]["observed"][:5], base[sample]["observed"][:5])


if __name__ == "__main__":
    main()
