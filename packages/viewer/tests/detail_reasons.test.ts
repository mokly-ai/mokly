/**
 * Reason lists on decoded detail members and their treatment by the fence.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { EntryChangeReason } from "@mokly/model";

import { fenceDetail } from "../src/catalogue/detail_fences.js";
import {
  decodeEntryDetail,
  readEntryDetail,
} from "../src/catalogue/detail_reader.js";

import { indexFixture, rawDetailFixtures } from "./catalogue_reader_fixture.js";

const RETIRED =
  "9222f823b4a0d8a23e201436f42c7d624b675f318bc496b635d18fb9f5a4806e";

function current(path: string, reasons?: readonly EntryChangeReason[]) {
  const file = rawDetailFixtures().current[path]!;
  const member = file.entries[0]!;
  if (reasons === undefined) delete member.reasons;
  else member.reasons = [...reasons];
  return file;
}

function decodedReasons(file: unknown) {
  return decodeEntryDetail(readEntryDetail(file)).map((member) => ({
    path: member.entry.path,
    ...(Object.hasOwn(member, "reasons") ? { reasons: member.reasons } : {}),
  }));
}

/** The fixture index while its Changes are still pending. */
function pendingIndex() {
  return indexFixture((raw) => {
    raw.changesStatus = "pending";
    delete raw.baseCommit;
    raw.comparisonUrl = null;
    raw.removedEntries = [];
    for (const entry of [
      ...raw.screens,
      ...raw.components,
      ...raw.pages,
      ...raw.documents,
      ...raw.useCases,
    ]) {
      entry.changes = { status: "pending" };
      delete entry.previousPath;
      if ("comparison" in entry) entry.comparison = { status: "pending" };
      if ("views" in entry)
        for (const view of entry.views) view.comparison = { status: "pending" };
    }
  });
}

test("the decoder keeps different reasons on the component parent and variant", () => {
  const file = current("components/action", [{ kind: "implementation" }]);
  file.entries[1]!.reasons = [{ kind: "inputs" }];
  assert.deepEqual(decodedReasons(file), [
    { path: "components/action", reasons: [{ kind: "implementation" }] },
    { path: "components/action/default", reasons: [{ kind: "inputs" }] },
  ]);
});

test("the decoder distinguishes an empty reason list from an absent list", () => {
  assert.deepEqual(decodedReasons(current("components/action", [])), [
    { path: "components/action", reasons: [] },
    { path: "components/action/default" },
  ]);
  assert.deepEqual(decodedReasons(current("guide")), [{ path: "guide" }]);
});

test("the decoder keeps ordered review reasons on the screen parent", () => {
  const reasons = [
    { kind: "added" },
    { kind: "dependency", path: "static/a.css" },
    { kind: "dependency", path: "static/b.css" },
    { kind: "implementation" },
    { kind: "inputs" },
    { kind: "material" },
    { kind: "metadata" },
    { kind: "removed" },
    { kind: "structure" },
  ] as const;
  assert.deepEqual(decodedReasons(current("product/browse/home", reasons)), [
    { path: "product/browse/home", reasons },
    { path: "product/browse/home/empty" },
  ]);
});

test("the decoder keeps the use case's ordered screen reasons", () => {
  const reasons = [
    { kind: "screen", screenPath: "product/browse/details" },
    { kind: "screen", screenPath: "product/browse/home" },
  ] as const;
  assert.deepEqual(decodedReasons(current("tour", reasons)), [
    { path: "tour", reasons },
  ]);
});

test("the decoder preserves the dependency paths in their supplied order", () => {
  const reasons = [
    { kind: "dependency", path: "static/\u{10000}.css" },
    { kind: "dependency", path: "static/\u{e000}.css" },
  ] as const;
  assert.deepEqual(decodedReasons(current("product/browse/home", reasons)), [
    { path: "product/browse/home", reasons },
    { path: "product/browse/home/empty" },
  ]);
});

test("decoded reasons keep additive fields", () => {
  const reasons = [
    { kind: "dependency", path: "static/a.css", later: 1 },
    { kind: "material", later: { nested: true } },
  ] as const;
  assert.deepEqual(decodedReasons(current("product/browse/home", reasons)), [
    { path: "product/browse/home", reasons },
    { path: "product/browse/home/empty" },
  ]);
});

test("the fence keeps a pair whose reasons disagree with the index", () => {
  // A detail written before decision D1 has no reasons, and a host can pair
  // its own records; Details then ignore what the index does not list.
  const index = indexFixture();
  const fence = (path: string, reasons?: readonly EntryChangeReason[]) =>
    fenceDetail(index, { path }, readEntryDetail(current(path, reasons))).kind;
  for (const [path, reasons] of [
    ["product/browse/home", [{ kind: "material" }]],
    ["product/browse/home", undefined],
    ["product/browse/details", []],
    ["product/browse/details", undefined],
    ["guide", undefined],
    ["guide", []],
    ["components/action", [{ kind: "material" }]],
  ] as const)
    assert.equal(fence(path, reasons), "accepted", `${path} ${reasons}`);
  const pending = pendingIndex();
  const home = { path: "product/browse/home" };
  for (const reasons of [undefined, [{ kind: "material" }]] as const)
    assert.equal(
      fenceDetail(pending, home, readEntryDetail(current(home.path, reasons)))
        .kind,
      "accepted",
    );
});

test("a removed detail carries its removed reason", () => {
  const index = indexFixture();
  const raw = rawDetailFixtures().removed[RETIRED]!;
  const request = {
    path: "product/browse/home/retired",
    snapshotId: RETIRED,
  };
  assert.deepEqual(decodedReasons(raw), [
    {
      path: "product/browse/home/retired",
      reasons: [{ kind: "removed" }],
    },
  ]);
  assert.equal(
    fenceDetail(index, request, readEntryDetail(structuredClone(raw))).kind,
    "accepted",
  );
  delete raw.entries[0]!.reasons;
  assert.equal(
    fenceDetail(index, request, readEntryDetail(raw)).kind,
    "accepted",
  );
});
