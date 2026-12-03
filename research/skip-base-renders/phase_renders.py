"""Count sidecar fragment renders and documents by phase and side.

Usage: python3 -I phase_renders.py STDERR_LOG HEAD_ROOT

Reads the `[mokly:timing]` JSON lines of one `--debug-timings` run. Each
`render.fragment` start record of the research build carries `side`, the
source root of its sidecar. The script walks the parent chain of each record
to its phase spans and prints counts per chain of phase stages.
"""

import collections
import json
import os
import sys

PHASES = {
    "review.capture-side", "review.compare-views", "review.base-tree",
    "output.write", "changes.classify", "output.stage", "output.capture",
    "graph.prepare", "review.capture", "build", "publish", "index.build",
    "detail.build", "output.install", "output.recheck",
}


def main():
    path, head_root = sys.argv[1], os.path.realpath(sys.argv[2])
    records = {}
    starts = []
    durations = {}
    with open(path, encoding="utf-8", errors="replace") as handle:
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
            elif record.get("event") == "end" and record.get("id") in records:
                durations[record["id"]] = record.get("durationMs")
    def chain(record):
        names = []
        parent = record.get("parentId")
        while parent is not None and parent in records:
            ancestor = records[parent]
            if ancestor["stage"] in PHASES:
                label = ancestor["stage"]
                if "side" in ancestor:
                    label += f"[{ancestor['side']}]"
                if "action" in ancestor:
                    label += f"[{ancestor['action']}]"
                names.append(label)
            parent = ancestor.get("parentId")
        return " < ".join(names) if names else "(root)"
    fragments = collections.Counter()
    documents = collections.Counter()
    for record in starts:
        if record["stage"] == "render.fragment":
            side = record.get("side")
            if side is None:
                label = "core-html"
            else:
                label = "head" if os.path.realpath(side) == head_root else "base"
            fragments[(chain(record), label)] += 1
        elif record["stage"] == "render.document":
            documents[chain(record)] += 1
    print("sidecar fragment renders by phase chain and side:")
    total = 0
    for (phase, side), count in sorted(fragments.items(), key=lambda item: -item[1]):
        total += count
        print(f"  {count:6d}  {side:9s}  {phase}")
    print(f"  {total:6d}  total")
    print("document compositions by phase chain:")
    for phase, count in documents.most_common():
        print(f"  {count:6d}  {phase}")
    print("phase spans (start order):")
    for record in starts:
        if record["stage"] in PHASES - {"graph.prepare"} or record["stage"] in {"review.base-extraction", "review.base-dependencies", "catalogue.bundle", "graph.prepare"}:
            if record["stage"] in {"index.build", "detail.build"}:
                continue
            extra = {k: record[k] for k in ("side", "action", "cache") if k in record}
            print(f"  {record['elapsedMs']/1000:8.1f}s  {str(durations.get(record['id'], '?')):>8}ms  {record['stage']} {extra}")


if __name__ == "__main__":
    main()
