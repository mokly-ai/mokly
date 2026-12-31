import assert from "node:assert/strict";
import { test } from "node:test";

import { readCatalogueIndex } from "../src/catalogue/index_reader.js";
import { shellCatalogueModel } from "../src/catalogue/shell_model.js";
import {
  MoklyVersionError,
  VERSION_ERROR_MESSAGE,
} from "../src/catalogue/version_error.js";

import { rawIndexFixture } from "./catalogue_reader_fixture.js";

const HASH = "a".repeat(64);

test("the index reader accepts the protocol fixture field for field", () => {
  const raw = rawIndexFixture();
  const index = readCatalogueIndex(raw);
  assert.deepEqual(index, raw);
  assert.notStrictEqual(index, raw);
  assert.notStrictEqual(index.identity, raw.identity);
  assert.notStrictEqual(index.screens[0]!.views, raw.screens[0]!.views);
  assert.equal(index.schemaVersion, 11);
  assert.deepEqual(index.identity, raw.identity);
  assert.equal(index.deploymentId, raw.deploymentId);
  assert.equal(index.revision, 0);
  assert.equal(index.live, undefined);
  assert.deepEqual(
    index.screens.map((screen) => screen.path),
    raw.screens.map((screen) => screen.path),
  );
  assert.deepEqual(
    index.screens[0]!.views.map((view) => [view.viewport, view.colorScheme]),
    raw.screens[0]!.views.map((view) => [view.viewport, view.colorScheme]),
  );
  assert.deepEqual(
    index.removedEntries.map((removed) => removed.snapshotId),
    raw.removedEntries.map((removed) => removed.snapshotId),
  );
  const live = readCatalogueIndex({
    ...rawIndexFixture(),
    live: { generation: HASH },
    revision: 4,
  });
  assert.deepEqual(live.live, { generation: HASH });
  assert.equal(live.revision, 4);
  const unpublished = rawIndexFixture();
  unpublished.comparisonUrl = null;
  for (const removed of unpublished.removedEntries) delete removed.preview;
  assert.equal(readCatalogueIndex(unpublished).comparisonUrl, null);
  assert.equal(
    readCatalogueIndex(rawIndexFixture()).baseCommit,
    "b".repeat(40),
  );
});

test("the shell knows which current view is live before its detail arrives", () => {
  const raw = rawIndexFixture();
  raw.screens[0]!.views[0]!.live = true;
  const index = readCatalogueIndex(raw);
  const shell = shellCatalogueModel(index, new Map());
  const [live, other] = shell.screens[0]!.views;
  assert.equal(live?.live, true);
  assert.deepEqual(live?.usage, { status: "omitted" });
  assert.equal(other?.live, undefined);
});

test("the version gate runs before any other field is read", () => {
  for (const value of [
    undefined,
    null,
    "10",
    7,
    [],
    {},
    { schemaVersion: 6 },
    { schemaVersion: 10 },
    { schemaVersion: 12, tree: "not a tree" },
    { schemaVersion: "11" },
    { ...rawIndexFixture(), schemaVersion: 6 },
    { ...rawIndexFixture(), schemaVersion: 9 },
  ])
    assert.throws(
      () => readCatalogueIndex(value),
      (error) =>
        error instanceof MoklyVersionError &&
        error.boundary === "catalogue" &&
        error.supported === 11 &&
        error.code === "unsupported-mokly-version",
    );
  assert.equal(
    VERSION_ERROR_MESSAGE,
    "This catalogue needs a compatible viewer",
  );
});
