"""Count sidecar renders by phase, side, and cross-side key equality of the route.

Usage: python3 -I phase_renders_by_key.py STDERR_LOG DUMP_DIR HEAD_ROOT

Needs the research core that records `side` (source root) on the start record
and `action` (entry path, viewport, scheme) on the end record of each
`render.fragment` span, and the plan and fallback dumps of the same run.
"""

import collections
import glob
import json
import os
import sys

PHASES = {
    "review.capture-side", "review.compare-views", "review.base-tree",
    "output.stage", "changes.classify", "output.write", "build", "publish",
    "detail.build", "index.build", "review.capture",
}


def load_plans(directory, head_root):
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
        sides.setdefault(side, plan)
    return sides


def main():
    log, directory, head_root = sys.argv[1], sys.argv[2], os.path.realpath(sys.argv[3])
    sides = load_plans(directory, head_root)
    head = {r["route"]: r for r in sides["head"]["routes"]}
    base = {r["route"]: r for r in sides["base"]["routes"]}
    equal_by_view = {}
    for route, record in base.items():
        viewport = record["axes"].split("/")[0].replace("Some(", "").replace(")", "")
        scheme = record["axes"].split("/")[1]
        same = route in head and head[route]["documentKey"] == record["documentKey"]
        equal_by_view[(record["path"], viewport, scheme)] = same
    records, starts, ends = {}, [], {}
    with open(log, encoding="utf-8", errors="replace") as handle:
        for line in handle:
            if not line.startswith("[mokly:timing] "):
                continue
            try:
                record = json.loads(line[len("[mokly:timing] "):])
            except json.JSONDecodeError:
                continue
            if record.get("role") != "core":
                continue
            if record.get("event") == "start":
                records[record["id"]] = record
                starts.append(record)
            elif record.get("event") == "end":
                ends[record["id"]] = record

    def phase(record):
        names = []
        parent = record.get("parentId")
        while parent is not None and parent in records:
            ancestor = records[parent]
            if ancestor["stage"] in PHASES:
                label = ancestor["stage"]
                if "side" in ancestor:
                    label += f"[{ancestor['side']}]"
                names.append(label)
            parent = ancestor.get("parentId")
        return " < ".join(names[:2]) if names else "(root)"

    counts = collections.Counter()
    unmatched = 0
    for record in starts:
        if record["stage"] != "render.fragment" or "side" not in record:
            continue
        side = "head" if os.path.realpath(record["side"]) == head_root else "base"
        action = ends.get(record["id"], {}).get("action", "")
        parts = action.split("|")
        key = None
        if len(parts) == 3:
            key = equal_by_view.get((parts[0], parts[1], parts[2]))
        if key is None:
            unmatched += 1
            label = "unmatched"
        else:
            label = "equal-key" if key else "changed-key"
        counts[(phase(record), side, label)] += 1
    print(f"routes: {len(base)}, equal keys: {sum(equal_by_view.values())}")
    print(f"renders without a matched view: {unmatched}")
    print("sidecar renders by phase, side, and key equality of the route:")
    for (phase_name, side, label), count in sorted(counts.items()):
        print(f"  {count:6d}  {side:4s}  {label:11s}  {phase_name}")
    totals = collections.Counter()
    for (_, side, label), count in counts.items():
        totals[(side, label)] += count
    print("totals:", dict(totals))


if __name__ == "__main__":
    main()
