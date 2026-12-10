import assert from "node:assert/strict";
import { test } from "node:test";

import { readEntryDetail } from "../src/catalogue/detail_reader.js";
import { readCatalogueIndex } from "../src/catalogue/index_reader.js";
import { MoklyVersionError } from "../src/catalogue/version_error.js";
import { loadFencedDetail, loadRefresh } from "../src/shell/data_loading.js";
import { routeFromUrl } from "../src/shell/routes.js";

import {
  catalogueFixture,
  detailFileFixture,
  detailRecordsFixture,
  indexFixture,
} from "./catalogue_reader_fixture.js";
import { FakeDataSource, flush } from "./data_fakes.js";

test("positions that name no record and cycles fail route detail delivery", async () => {
  const request = { path: "product/browse/home" };
  const file = detailFileFixture(request);
  const [head, ...members] = file.entries;
  const [view, ...views] = head!.views;
  /** The routed file, with other records and other positions in its first view. */
  const detail = (records: unknown, usage: unknown) =>
    readEntryDetail({
      ...file,
      records,
      entries: [{ ...head, views: [{ ...view, usage }, ...views] }, ...members],
    });
  const instance = {
    id: "action",
    componentId: "components/action",
    owner: { kind: "entry" },
    props: {},
  };
  const position = (at: unknown) =>
    detail(
      { ...file.records, instances: [instance] },
      {
        status: "ready",
        instances: [at],
        slots: [],
        ranges: [],
      },
    );
  // The fixture's records, with its first view's valid positions.
  const records = (name: "cycle" | "outside-table") => {
    const fixture = detailRecordsFixture(name);
    return detail(fixture.records, fixture.entries[0]!.views[0]!.usage);
  };
  const outcomes = [];
  for (const [name, received] of [
    [1, position(1)],
    ["length", position("length")],
    ["0", position("0")],
    ["cycle", records("cycle")],
    ["outside-table", records("outside-table")],
  ] as const) {
    const source = new FakeDataSource();
    const loading = loadFencedDetail(
      source,
      indexFixture(),
      request,
      new AbortController().signal,
    );
    source.detail(request.path).resolve(received);
    outcomes.push([name, (await loading).kind]);
  }
  assert.deepEqual(outcomes, [
    [1, "failed"],
    ["length", "failed"],
    ["0", "failed"],
    ["cycle", "failed"],
    ["outside-table", "failed"],
  ]);
});

test("an unreadable loaded detail rejects instead of becoming an entry failure", async () => {
  const source = new FakeDataSource();
  const request = { path: "product/browse/home" };
  const loading = loadFencedDetail(
    source,
    indexFixture(),
    request,
    new AbortController().signal,
  );
  source
    .detail(request.path)
    .resolve(
      readEntryDetail({ ...detailFileFixture(request), identity: null }),
    );
  await assert.rejects(loading, {
    name: "TypeError",
    message: "Cannot read properties of null (reading 'id')",
  });
});

test("an unreadable loaded refresh route rejects instead of becoming a refresh failure", async () => {
  const source = new FakeDataSource();
  const route = routeFromUrl(
    catalogueFixture(),
    new URL("/view/product/browse/home/", "https://catalogue.test"),
  );
  const loading = loadRefresh(
    source,
    indexFixture(),
    () => route,
    1,
    new AbortController().signal,
  );
  source
    .index()
    .resolve(
      readCatalogueIndex({ ...indexFixture(), revision: 1, screens: null }),
    );
  await assert.rejects(loading, {
    name: "TypeError",
    message: "index.screens is not iterable",
  });
});

test("transport and version errors from retrying the index retain their delivery outcomes", async () => {
  const request = { path: "product/browse/home" };
  const route = routeFromUrl(
    catalogueFixture(),
    new URL(`/view/${request.path}/`, "https://catalogue.test"),
  );
  const version = new MoklyVersionError("catalogue", 12, 11);
  for (const [error, expected] of [
    [new Error("offline"), { kind: "failed" }],
    [version, { kind: "version", error: version }],
  ] as const) {
    const detailSource = new FakeDataSource();
    const loadingDetail = loadFencedDetail(
      detailSource,
      indexFixture(),
      request,
      new AbortController().signal,
    );
    detailSource.detail(request.path).resolve({
      ...detailFileFixture(request),
      revision: 1,
    });
    await flush();
    detailSource.index().reject(error);
    let detailOutcome;
    await assert.doesNotReject(async () => {
      detailOutcome = await loadingDetail;
    });
    assert.deepEqual(detailOutcome, expected);

    const refreshSource = new FakeDataSource();
    const loadingRefresh = loadRefresh(
      refreshSource,
      indexFixture(),
      () => route,
      1,
      new AbortController().signal,
    );
    refreshSource.index().resolve(indexFixture());
    await flush();
    refreshSource.detail(request.path).resolve(detailFileFixture(request));
    await flush();
    refreshSource.index().reject(error);
    let refreshOutcome;
    await assert.doesNotReject(async () => {
      refreshOutcome = await loadingRefresh;
    });
    assert.deepEqual(refreshOutcome, expected);
  }
});
