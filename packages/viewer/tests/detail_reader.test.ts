import assert from "node:assert/strict";
import { test } from "node:test";

import type { UsageRow } from "@mokly/model";

import {
  decodeEntryDetail,
  readEntryDetail,
} from "../src/catalogue/detail_reader.js";
import { MoklyVersionError } from "../src/catalogue/version_error.js";

import { rawDetailFixtures } from "./catalogue_reader_fixture.js";

const HASH = "b".repeat(64);
const RETIRED =
  "9222f823b4a0d8a23e201436f42c7d624b675f318bc496b635d18fb9f5a4806e";

type Raw = Record<string, unknown>;

function current(path: string): Raw {
  return rawDetailFixtures().current[path] as unknown as Raw;
}

function removed(): Raw {
  return rawDetailFixtures().removed[RETIRED] as unknown as Raw;
}

function firstMember(detail: Raw): Raw {
  return (detail.entries as Raw[])[0]!;
}

function views(detail: Raw): Raw[] {
  return firstMember(detail).views as Raw[];
}

test("every detail fixture reads back unchanged", () => {
  const fixtures = rawDetailFixtures();
  for (const detail of [
    ...Object.values(fixtures.current),
    ...Object.values(fixtures.removed),
  ]) {
    const copy = readEntryDetail(detail);
    assert.deepEqual(copy, detail);
    assert.notStrictEqual(copy, detail);
    assert.notStrictEqual(copy.identity, detail.identity);
    assert.notStrictEqual(copy.entries, detail.entries);
    assert.notStrictEqual(copy.entries[0]!.views, detail.entries[0]!.views);
  }
});

test("the detail version gate runs before any other field is read", () => {
  for (const value of [
    undefined,
    null,
    [],
    { schemaVersion: 1 },
    { schemaVersion: 2 },
    { schemaVersion: 3 },
    { schemaVersion: 4 },
    { schemaVersion: 6 },
    { schemaVersion: 0, entry: "not an entry" },
    { ...current("guide"), schemaVersion: "1" },
    { ...current("guide"), schemaVersion: 3 },
    { ...current("components/action"), schemaVersion: 3 },
  ])
    assert.throws(
      () => readEntryDetail(value),
      (error) =>
        error instanceof MoklyVersionError &&
        error.boundary === "detail" &&
        error.supported === 5,
    );
});

test("version 5 permits a current variant without workspace lists", () => {
  const family = readEntryDetail(current("components/action"));
  const variant = decodeEntryDetail(family).find(
    ({ entry }) => entry.path === "components/action/default",
  )!;
  assert.equal(variant.workspace!.usedBy, undefined);
  assert.equal(variant.workspace!.affected, undefined);
  assert.ok(variant.workspace);
});

test("a removed detail copy keeps an omitted workspace", () => {
  const withoutWorkspace = removed();
  delete firstMember(withoutWorkspace).workspace;
  assert.equal(
    decodeEntryDetail(readEntryDetail(withoutWorkspace))[0]!.workspace,
    undefined,
  );
});

test("detail copies accept additive generation and deployment fields", () => {
  const withGeneration = current("product/browse/home");
  withGeneration.generation = HASH;
  assert.doesNotThrow(() => readEntryDetail(withGeneration));
  const removedDeployment = removed();
  removedDeployment.deploymentId = HASH;
  assert.doesNotThrow(() => readEntryDetail(removedDeployment));
});

test("the decoder projects only the pending usage status", () => {
  const pending = current("product/browse/home");
  views(pending)[0]!.usage = { status: "pending", ranges: [0] };
  const home = decodeEntryDetail(readEntryDetail(pending))[0]!;
  assert.deepEqual(home.views[0]!.usage, {
    status: "pending",
  });
});

test("the decoder keeps view evidence records and owners", () => {
  const detail = current("components/action");
  const evidence = {
    rules: [
      {
        stylesheet: "styles/action.css",
        selector: ".action",
        status: "matched",
        owner: { kind: "component", path: "components/action" },
      },
    ],
    resources: [{ path: "assets/icon.svg", owner: { kind: "entry" } }],
  };
  views(detail)[0]!.resourceEvidence = evidence;
  const action = decodeEntryDetail(readEntryDetail(detail))[0]!;
  assert.deepEqual(action.views[0]!.resourceEvidence, evidence);
});

test("a detail copy keeps workspace rows", () => {
  const row: UsageRow = {
    entryPath: "product/browse/home",
    entryKind: "screen",
    title: "Home",
    viewport: "mobile",
    colorScheme: "light",
    instanceKey: HASH,
    direct: true,
    removed: false,
    comparisonEligible: true,
    instances: 2,
    views: 4,
  };
  const detail = current("components/action");
  detail.usedBy = [row];
  assert.deepEqual(
    decodeEntryDetail(readEntryDetail(detail))[0]!.workspace?.usedBy,
    [row],
  );
});

test("the decoder keeps the view state and base address", () => {
  const home = decodeEntryDetail(
    readEntryDetail(current("product/browse/home")),
  )[0]!;
  assert.deepEqual(
    { state: home.views[0]?.state, basePath: home.before?.path },
    { state: "changed", basePath: "product/browse/home" },
  );
});
