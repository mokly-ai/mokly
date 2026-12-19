import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { currentDocumentPath } from "../packages/model/dist/index.js";
import { readCatalogueIndex } from "../packages/viewer/src/catalogue/index_reader.js";
import {
  documentRoute,
  snapshotDocumentPath,
} from "../packages/viewer/src/navigation/routes.js";

import { baseBunFixture } from "./helpers/base_bun_fixture.js";
import { command } from "./helpers/static_publication.js";
import { timings } from "./helpers/static_timings.js";

const dependency = "mokly-cold-dependency";

test(
  "a cold isolated Bun workspace base installs its locked dependency inside its private entry when the branch changes bun.lock",
  { timeout: 120_000 },
  async (context) => {
    const fixture = await baseBunFixture(context);
    const result = await command(
      fixture.root,
      "build",
      ["--base=HEAD", "--out=.context/site", "--sidecars=1", "--debug-timings"],
      "plain",
      fixture.env,
      context.signal,
    ).result;
    assert.equal(result.code, 0, result.stderr);
    const span = timings(result.stderr).find(
      (record) =>
        record.stage === "review.base-dependencies" && record.event === "end",
    );
    assert.equal(span?.tier, 2, result.stderr);
    assert.doesNotMatch(result.stderr, /base dependencies/u);
    const tarball = `/${dependency}/-/${dependency}-1.0.0.tgz`;
    assert.ok(
      fixture.registry.requests.some(
        (request) => request.path === tarball && request.authorized,
      ),
      JSON.stringify(fixture.registry.requests),
    );

    const output = path.join(fixture.root, ".context/site");
    const index = readCatalogueIndex(
      JSON.parse(
        await fs.readFile(path.join(output, "mokly-viewer/index.json"), "utf8"),
      ),
    );
    assert.equal(index.baseCommit, fixture.base);
    // The removed document makes the output keep the base snapshots.
    assert.deepEqual(
      index.removedEntries.map(({ entry }) => entry.path),
      ["retired"],
    );
    assert.deepEqual(
      Object.fromEntries(index.pages.map((page) => [page.path, page.changes])),
      {
        dependency: { status: "ready", kind: "changed", included: true },
        source: { status: "ready", kind: "changed", included: true },
        welcome: { status: "ready", kind: "unmodified", included: false },
        workspace: { status: "ready", kind: "changed", included: true },
      },
    );
    const generation = index.comparisonUrl;
    assert.ok(generation);
    const before = (entry: string) =>
      path.join(
        output,
        generation,
        snapshotDocumentPath("before", entry, "light"),
      );
    const current = (entry: string) =>
      path.join(output, currentDocumentPath(documentRoute(entry, "light")));
    for (const [file, text] of [
      [before("dependency"), "Base dependency"],
      [before("workspace"), "Base workspace"],
      [current("dependency"), "Working dependency"],
      [current("workspace"), "Working workspace"],
    ] as const) {
      const document = await fs.readFile(file, "utf8");
      assert.ok(document.includes(`<h1>${text}</h1>`), document);
      assert.doesNotMatch(document, /base-dependencies/u);
    }

    const namespace = result.stdout
      .split("\n")
      .find((line) => line.startsWith("Mokly cache: "))
      ?.slice("Mokly cache: ".length);
    assert.ok(namespace, result.stdout);
    const entries = path.join(namespace, "dependencies/entries");
    const keys = await fs.readdir(entries);
    assert.equal(keys.length, 1);
    const installed = await fs.realpath(path.join(entries, keys[0]!, "data"));
    // The isolated linker keeps the package in the `.bun` folder of the entry,
    // also when the project turns on the global store.
    assert.equal(
      await fs.realpath(path.join(installed, "node_modules", dependency)),
      path.join(
        installed,
        `node_modules/.bun/${dependency}@1.0.0/node_modules/${dependency}`,
      ),
    );
    // The base `.env` is back in the entry, and no Bun command used its cache.
    assert.equal(
      await fs.readFile(path.join(installed, ".env"), "utf8"),
      fixture.environment,
    );
    await assert.rejects(fs.stat(fixture.environmentCache), { code: "ENOENT" });
    for (const relative of [
      ".bun-cache",
      "lifecycle-ran",
      "packages/local/lifecycle-ran",
      `node_modules/${dependency}/lifecycle-ran`,
    ]) {
      await assert.rejects(fs.stat(path.join(installed, relative)), {
        code: "ENOENT",
      });
    }
  },
);
