import assert from "node:assert/strict";
import { test } from "node:test";

import type { CatalogueUsage, ElementMapV1 } from "@mokly/model";

import { elementMapMatchesUsage } from "../src/catalogue/element_map_usage.js";

test("each map region matches the frame range with the same index, kind, and key", () => {
  const instanceKey = "a".repeat(64);
  const slotKey = "b".repeat(64);
  const map: ElementMapV1 = {
    schemaVersion: 1,
    count: 0,
    tagChecksum: 2166136261,
    strings: [],
    rows: [],
    regions: [
      ["root", null, [null, 0]],
      ["instance", instanceKey, [null, 0]],
      ["slot", slotKey, [null, 0]],
    ],
  };
  const root = { id: "r-0", target: { kind: "root" } } as const;
  const instance = {
    id: "r-1",
    parentId: "r-0",
    target: { kind: "instance", instanceKey },
  } as const;
  const slot = {
    id: "r-2",
    parentId: "r-1",
    target: { kind: "slot", slotKey },
  } as const;
  const usage: Extract<CatalogueUsage, { status: "ready" }> = {
    status: "ready",
    instances: [],
    slots: [],
    ranges: [root, instance, slot],
  };
  type Ranges = typeof usage.ranges;
  const candidates: readonly [string, Ranges, boolean][] = [
    ["matching ranges", usage.ranges, true],
    [
      "wrong kind",
      [
        root,
        { ...instance, target: { kind: "slot", slotKey: instanceKey } },
        slot,
      ],
      false,
    ],
    [
      "wrong key",
      [
        root,
        instance,
        { ...slot, target: { kind: "slot", slotKey: instanceKey } },
      ],
      false,
    ],
    ["wrong range id", [root, instance, { ...slot, id: "r-3" }], false],
    ["extra map region", [root, instance], false],
    ["missing map region", [...usage.ranges, { ...slot, id: "r-3" }], false],
  ];
  for (const [name, ranges, expected] of candidates) {
    assert.equal(
      elementMapMatchesUsage(map, { ...usage, ranges }),
      expected,
      name,
    );
  }
});
