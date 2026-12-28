/**
 * Hosted Serve and the static build pipeline used by publish produce the same
 * screen bytes from one commit. They also agree on its base commit, current
 * views' comparison facts, and removed entries' compact detail files.
 */

import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test, { type TestContext } from "node:test";

import {
  currentDocumentPath,
  type EntryDetail,
} from "../packages/model/dist/index.js";
import { viewRoute } from "../packages/viewer/src/navigation/routes.js";

import { currentDetail } from "./helpers/detail_files.js";
import { completed, serve } from "./helpers/mokly_serve.js";
import { build, fixture, git } from "./helpers/static_changes.js";

/** The comparison facts of one current detail, without its deployment fences. */
function facts(detail: EntryDetail) {
  return {
    before: detail.before,
    reasons: detail.reasons,
    views: detail.views.map((view) => ({
      viewport: view.viewport,
      colorScheme: view.colorScheme,
      state: view.state,
      ignoredIds: view.ignoredIds,
      resourceEvidence: view.resourceEvidence,
    })),
  };
}

/** Read the hosted screen and its records after the comparison is ready. */
async function served(context: TestContext, root: string) {
  const running = await serve(context, root, process.env, [
    "--host-origin",
    "https://host.example",
  ]);
  try {
    const url = await running.ready();
    const { index, detail } = await completed(url, context.signal, "home");
    assert.equal(index.changesStatus, "ready");
    assert.ok(detail.views.length > 0, "home must have a rendered view");
    const documents: { route: string; bytes: Buffer }[] = [];
    for (const { viewport, colorScheme } of detail.views) {
      const route = currentDocumentPath(
        viewRoute(detail.entry.path, viewport, colorScheme),
      );
      const response = await fetch(new URL(route, `${url}/`), {
        signal: context.signal,
      });
      assert.equal(response.status, 200, route);
      documents.push({
        route,
        bytes: Buffer.from(await response.arrayBuffer()),
      });
    }
    const removed: Record<string, string> = {};
    for (const { entry } of index.removedEntries) {
      const response = await fetch(
        new URL(`${index.comparisonUrl}entries/${entry.path}.json`, `${url}/`),
        { signal: context.signal },
      );
      assert.equal(response.status, 200);
      removed[entry.path] = await response.text();
    }
    return { index, detail, documents, removed };
  } finally {
    await running.close();
  }
}

test(
  "hosted Serve and build produce the same screen bytes and comparison records for one commit",
  { timeout: 120_000 },
  async (context) => {
    const { root, base } = await fixture();
    try {
      assert.equal(await git(root, "status", "--porcelain"), "");
      const live = await served(context, root);
      const built = await build(root, [], "plain", context.signal);
      const comparison = built.index.comparisonUrl;
      assert.ok(comparison);
      assert.equal(built.index.baseCommit, base);
      assert.equal(live.index.baseCommit, base);
      const home = await currentDetail(built.output, "home");
      assert.equal(home.before?.path, "home");
      assert.ok(home.views.every((view) => view.state === "changed"));
      assert.ok(
        home.views.every((view) => view.resourceEvidence?.resources.length),
      );
      assert.deepEqual(facts(live.detail), facts(home));
      assert.deepEqual(
        Object.keys(live.removed).sort(),
        built.index.removedEntries.map(({ entry }) => entry.path).sort(),
      );
      for (const [entry, text] of Object.entries(live.removed)) {
        const file: string = await fs.readFile(
          path.join(built.output, comparison, "entries", `${entry}.json`),
          "utf8",
        );
        assert.ok(file.startsWith('{"'), file.slice(0, 40));
        assert.equal(file.indexOf("\n"), file.length - 1, file.slice(0, 40));
        assert.equal(text, file, entry);
      }
      for (const { route, bytes } of live.documents) {
        assert.match(bytes.toString("utf8"), /<h1>After<\/h1>/u, route);
        assert.deepEqual(
          bytes,
          await fs.readFile(path.join(built.output, route)),
          route,
        );
      }
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  },
);
