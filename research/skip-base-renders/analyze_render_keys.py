"""Find why the render input keys of the head and the base side differ.

Usage: python3 -I analyze_render_keys.py DUMP_DIR HEAD_ROOT

Reads renderkeys-*.json, fallback-*.json, environment-*.json, and plan-*.json.
For each exporter module, it decides whether the closure content is equal on
both sides, so that a key without side-specific parts would be equal.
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


def chain(path):
    """Resolution candidates of a module, as render_closure::chain computes them."""
    if path.startswith("node_modules/.mokly-roots/"):
        rest = path[len("node_modules/.mokly-roots/"):]
        root = "node_modules/.mokly-roots/" + rest.split("/")[0]
    elif path.startswith("node_modules/"):
        root = "node_modules"
    else:
        root = ""
    directory = path.rsplit("/", 1)[0] if "/" in path else ""
    out = []
    while True:
        for name in ("package.json", "tsconfig.json"):
            out.append(f"{directory}/{name}" if directory else name)
        if len(directory) <= len(root):
            return out
        directory = directory.rsplit("/", 1)[0] if "/" in directory else ""


def main():
    directory, head_root = sys.argv[1], os.path.realpath(sys.argv[2])
    fallbacks = load(os.path.join(directory, "fallback-*.json"))
    side_of = {}
    for name, item in fallbacks:
        side = "head" if os.path.realpath(item["repoRoot"]) == head_root and os.path.realpath(item["sourceRoot"]) == head_root else "base"
        side_of[item["generationId"]] = side
        print(f"fallback {name}: side={side} source={item['sourceRoot']} generation={item['generationId'][:16]} classMaps={item['classMapsDigest'][:16]} bindings={item['bindingsTable'][:16]} persistence={str(item['persistenceIdentity'])[:16]}")
    for name, item in load(os.path.join(directory, "environment-*.json")):
        print(f"environment {name}: working={item['workingRoot']} cache={item['cacheNamespace']} external={item['external']}")
        print("  settings:", json.dumps(item["settings"], sort_keys=True)[:1500])
    keys = {}
    for name, item in load(os.path.join(directory, "renderkeys-*.json")):
        side = side_of.get(item["generationId"], "unknown")
        print(f"renderkeys {name}: side={side} env={item['environment'][:16]} shared={item['shared'][:16]} exporters={item['exporterCount']} unnamedRenderer={item['unnamedRenderer']} renderer={item['renderer']} modules={len(item['modules'])}")
        keys.setdefault(side, item)
    if "head" not in keys or "base" not in keys:
        print("missing a side")
        return
    h, b = keys["head"], keys["base"]
    print("environment equal:", h["environment"] == b["environment"])
    print("shared equal:", h["shared"] == b["shared"])
    print("sharedResolution equal:", h["sharedResolution"] == b["sharedResolution"])
    for name in sorted(set(h["sharedResolution"]) | set(b["sharedResolution"])):
        if h["sharedResolution"].get(name) != b["sharedResolution"].get(name):
            print(f"  shared resolution differs: {name}")
    print("unattributed equal:", h["unattributed"] == b["unattributed"])
    print("renderer members equal:", h["rendererMembers"] == b["rendererMembers"], len(h["rendererMembers"]), len(b["rendererMembers"]))
    differing = {p for p in set(h["modules"]) | set(b["modules"]) if h["modules"].get(p) != b["modules"].get(p)}
    print(f"module records: head={len(h['modules'])} base={len(b['modules'])} differing={len(differing)}")
    for path in sorted(differing)[:60]:
        print(f"  module differs: {path} head={'y' if path in h['modules'] else 'n'} base={'y' if path in b['modules'] else 'n'}")
    resolution_diff = {n for n in set(h["resolution"]) | set(b["resolution"]) if h["resolution"].get(n) != b["resolution"].get(n)}
    print(f"resolution records differing: {len(resolution_diff)}", sorted(resolution_diff)[:20])
    binding_diff = {m for m in set(h["bindings"]) | set(b["bindings"]) if h["bindings"].get(m) != b["bindings"].get(m)}
    print(f"binding records differing: {len(binding_diff)}", sorted(binding_diff)[:20])
    renderer_hit = sorted(set(h["rendererMembers"]) & differing)
    print(f"differing modules inside the renderer closure: {len(renderer_hit)}", renderer_hit[:20])
    base_exporters = {e["module"]: e for e in b["exporters"]}
    verdict = collections.Counter()
    reasons = collections.Counter()
    equal_content = set()
    for exporter in h["exporters"]:
        module = exporter["module"]
        other = base_exporters.get(module)
        if other is None:
            verdict["base lacks exporter"] += 1
            continue
        common = h["previewMembers"] if exporter["story"] else h["rendererMembers"]
        members = set(common) | set(exporter["extra"])
        other_common = b["previewMembers"] if other["story"] else b["rendererMembers"]
        other_members = set(other_common) | set(other["extra"])
        why = []
        if members != other_members:
            why.append("members")
        if members & differing:
            why.append("module records")
        candidates = {c for m in members for c in chain(m)}
        if candidates & resolution_diff:
            why.append("resolution")
        if members & binding_diff:
            why.append("bindings")
        if exporter["key"] == other["key"]:
            verdict["equal key"] += 1
        elif not why:
            verdict["content equal, key differs"] += 1
            equal_content.add(module)
        else:
            verdict["content differs"] += 1
            for reason in why:
                reasons[reason] += 1
    print("exporter verdicts:", dict(verdict))
    print("content difference reasons:", dict(reasons))
    impact = collections.Counter()
    for exporter in h["exporters"]:
        members = (set(h["previewMembers"] if exporter["story"] else h["rendererMembers"]) | set(exporter["extra"])) & differing
        for path in members:
            impact[path] += 1
    print("differing modules by number of exporter closures that reach them:")
    for path, count in impact.most_common(30):
        print(f"  {count:5d} {path}")
    with open(os.path.join(directory, "content-equal-exporters.json"), "w", encoding="utf-8") as handle:
        json.dump(sorted(equal_content), handle)


if __name__ == "__main__":
    main()
