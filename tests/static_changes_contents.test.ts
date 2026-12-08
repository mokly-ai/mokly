import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { detailJson } from "./helpers/detail_files.js";
import { build, fixture } from "./helpers/static_changes.js";
import { files } from "./helpers/static_faults.js";
import { checkIdentity } from "./helpers/static_identity.js";
import { command } from "./helpers/static_publication.js";
import { timings } from "./helpers/static_timings.js";

test(
  "static comparisons retain removed records and evidence with historical and current resources",
  { timeout: 120_000 },
  async () => {
    const { root, base } = await fixture();
    try {
      const ready = await build(root);
      assert.ok(ready.index.comparisonUrl);
      const prefix = ready.index.comparisonUrl.slice(0, -1);
      assert.equal(ready.index.schemaVersion, 11);
      assert.deepEqual(
        [
          ...ready.index.screens,
          ...ready.index.components,
          ...ready.index.pages,
          ...ready.index.documents,
          ...ready.index.useCases,
          ...ready.index.removedEntries.map((record) => record.entry),
        ]
          .filter(
            (entry) =>
              entry.changes.status === "ready" && entry.changes.included,
          )
          .map((entry) => entry.path)
          .sort(),
        ["home", "old", "old-note", "retired"],
      );
      assert.equal(ready.index.base, "fixture-base");
      assert.equal(ready.index.baseCommit, base);
      const output = await files(ready.output);
      assert.equal(output.has(`${prefix}/snapshot.json`), false);
      await checkIdentity(
        ready.output,
        ready.index.comparisonUrl,
        ready.index.deploymentId,
      );
      assert.match(
        output
          .get(
            `${prefix}/snapshots/before/mokly-generated/home/index.desktop.html`,
          )!
          .toString(),
        /Before/u,
      );
      assert.match(
        output
          .get("static/mokly-generated/home/index.desktop.html")!
          .toString(),
        /After/u,
      );
      assert.match(
        output.get(`${prefix}/snapshots/before/logo.svg`)!.toString(),
        /Before asset/u,
      );
      assert.match(output.get("static/logo.svg")!.toString(), /After asset/u);
      const detail = await detailJson(
        ready.output,
        "mokly-viewer/entries/home.json",
      );
      const home = ready.index.screens.find((entry) => entry.path === "home");
      assert.ok(home && "detailId" in home);
      assert.equal(detail.detailId, home.detailId);
      assert.deepEqual(detail.reasons, [
        { kind: "dependency", path: "static/logo.svg" },
        { kind: "material" },
      ]);
      for (const view of detail.views)
        assert.ok(
          view.resourceEvidence!.resources.some(
            (entry) => entry.path === "static/logo.svg",
          ),
        );
      assert.deepEqual(
        ready.index.removedEntries.map((entry) => entry.entry.path).sort(),
        ["old", "old-note", "retired"],
      );
      for (const removed of ready.index.removedEntries) {
        assert.ok(output.has(`view/${removed.entry.path}/index.html`));
        const historical = await detailJson(
          ready.output,
          `${prefix}/entries/${removed.entry.path}.json`,
        );
        assert.equal(historical.detailId, removed.entry.detailId);
        assert.equal(historical.entry.snapshotId, removed.snapshotId);
        assert.equal(historical.revision, undefined);
        assert.deepEqual(historical.reasons, [{ kind: "removed" }]);
        assert.equal(removed.preview!.kind, removed.entry.kind);
        if (removed.entry.kind !== "screen")
          assert.ok(
            output.has(`${prefix}/previews/${removed.entry.path}/index.json`),
          );
      }
      await fs.rm(path.join(root, "specs"), { recursive: true });
      await fs.rm(path.join(root, "logo.svg"));
      assert.deepEqual(await files(ready.output), output);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  },
);

test(
  "build review timing spans descend from the one output transaction and pin the base once",
  { timeout: 120_000 },
  async () => {
    const { root } = await fixture();
    try {
      const result = await command(root, "build", [
        "--out=.context/site",
        "--debug-timings",
      ]).result;
      assert.equal(result.code, 0, result.stderr);
      const trace = timings(result.stderr);
      const starts = trace.filter((record) => record.event === "start");
      const writes = starts.filter((record) => record.stage === "output.write");
      assert.equal(writes.length, 1);
      assert.equal(
        starts.filter((record) => record.stage === "review.base-commit").length,
        1,
      );
      assert.equal(
        trace.some((record) => record.stage === "review.capture-side"),
        false,
      );
      const classification = starts.find(
        (record) => record.stage === "changes.classify",
      );
      const preparation = starts.find(
        (record) => record.stage === "review.base-tree",
      );
      const comparison = starts.find(
        (record) => record.stage === "review.compare-views",
      );
      const assembly = starts.find((record) => record.stage === "output.stage");
      assert.ok(classification && preparation && comparison && assembly);
      for (const stage of [preparation, comparison]) {
        assert.equal(stage.parentId, classification.id);
        assert.equal(stage.session, classification.session);
      }
      const end = (start: (typeof starts)[number]) => {
        const position = trace.findIndex(
          (record) =>
            record.event === "end" &&
            record.session === start.session &&
            record.id === start.id,
        );
        assert.ok(position > trace.indexOf(start), start.stage);
        return position;
      };
      assert.ok(end(preparation) < trace.indexOf(comparison));
      assert.ok(end(comparison) < end(classification));
      assert.ok(end(classification) < trace.indexOf(assembly));
      const documents = starts.filter(
        (record) => record.stage === "render.document",
      );
      assert.ok(documents.length > 0, "core document renders were recorded");
      for (const document of documents) {
        assert.ok(trace.indexOf(comparison) < trace.indexOf(document));
        assert.ok(end(document) < end(comparison));
        let parent = document.parentId;
        while (parent !== undefined && parent !== comparison.id) {
          const record = starts.find(
            (record) =>
              record.session === document.session && record.id === parent,
          );
          assert.ok(record, `missing parent of render.document ${document.id}`);
          parent = record.parentId;
        }
        assert.equal(
          parent,
          comparison.id,
          "the comparison owns the document render",
        );
      }
      for (const stage of [
        "review.base-commit",
        "changes.classify",
        "review.base-tree",
        "review.compare-views",
        "review.resource-graph",
        "review.capture",
      ]) {
        const records = starts.filter((record) => record.stage === stage);
        assert.ok(records.length > 0, stage);
        for (const record of records) {
          let parent = record.parentId;
          while (parent && parent !== writes[0]!.id)
            parent = starts.find((record) => record.id === parent)?.parentId;
          assert.equal(parent, writes[0]!.id, stage);
        }
      }
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  },
);
