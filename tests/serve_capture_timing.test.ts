import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";

import { assertCapture } from "./helpers/capture_timings.js";
import { completed, serve } from "./helpers/mokly_serve.js";
import { fixture } from "./helpers/static_changes.js";
import { timings } from "./helpers/static_timings.js";

test(
  "Serve reports base capture counts beneath its Changes classification",
  { timeout: 120_000 },
  async (context) => {
    const { root } = await fixture();
    const running = await serve(context, root, process.env, [
      "--debug-timings",
    ]);
    try {
      const url = await running.ready();
      const { index } = await completed(url, context.signal, "home");
      assert.equal(index.changesStatus, "ready");
      await running.wait(
        "stderr",
        /^\[mokly:timing\] (?=.*"event":"end")(?=.*"stage":"changes.classify").+$/mu,
      );
      const records = timings(running.output.stderr).filter(
        (record) => record.role === "core",
      );
      assert.ok(
        records.some(
          (record) =>
            record.stage === "render.store" && record.event === "state",
        ),
      );
      const { start, parent } = assertCapture(
        records,
        "base",
        "review.base-tree",
        6,
      );
      const classification = records.find(
        (record) => record.event === "start" && record.id === parent.parentId,
      );
      assert.ok(classification);
      assert.equal(classification.stage, "changes.classify");
      assert.equal(start.session, classification.session);
      assert.equal(parent.session, classification.session);
      assert.ok(records.indexOf(classification) < records.indexOf(start));
    } finally {
      await running.close();
      await fs.rm(root, { recursive: true, force: true });
    }
  },
);
