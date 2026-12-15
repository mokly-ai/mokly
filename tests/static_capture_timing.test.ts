import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";

import { assertCapture } from "./helpers/capture_timings.js";
import { build, fixture } from "./helpers/static_changes.js";
import { timings } from "./helpers/static_timings.js";

test(
  "a head-only build reports its bounded head capture",
  { timeout: 120_000 },
  async (context) => {
    const { root } = await fixture();
    try {
      const result = await build(
        root,
        ["--no-changes", "--debug-timings"],
        "rich",
        context.signal,
      );
      const records = timings(result.stderr);
      const capture = assertCapture(records, "head", "output.write", 2);
      const start = records.findIndex(
        (record) =>
          record.stage === "changes.classify" && record.event === "start",
      );
      assert.ok(records.indexOf(capture.start) < start);
      const starts = records.filter(
        (record) => record.role === "core" && record.event === "start",
      );
      const documents = starts.filter(
        (record) => record.stage === "render.document",
      );
      assert.ok(documents.length > 0, "core document renders were recorded");
      for (const document of documents) {
        const ancestors: number[] = [];
        let parentId = document.parentId;
        while (parentId !== undefined) {
          const parent = starts.find(
            (record) =>
              record.session === document.session && record.id === parentId,
          );
          assert.ok(parent, `missing parent of render.document ${document.id}`);
          ancestors.push(parent.id);
          parentId = parent.parentId;
        }
        assert.ok(
          ancestors.includes(capture.start.id),
          `render.document ${document.id} must belong to the head capture`,
        );
      }
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  },
);
