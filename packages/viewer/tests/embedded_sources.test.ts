import assert from "node:assert/strict";
import { test } from "node:test";

import { routeDetailRequests } from "../src/shell/data_requests.js";
import { routeFromUrl } from "../src/shell/routes.js";
import { viewerComparisonEnvironment } from "../src/viewer/environment.js";
import { embeddedDataSource } from "../src/viewer/index_source.js";

import {
  catalogueFixture,
  detailFileFixture,
  indexFixture,
  rawDetailFixtures,
  rawIndexFixture,
} from "./catalogue_reader_fixture.js";

const ORIGIN = "https://catalogue.test";
const signal = new AbortController().signal;

test("an embedded detail source may answer with an object, a URL or a promise", async () => {
  const index = indexFixture();
  const loaded = { index, root: new URL(`${ORIGIN}/`) };
  const calls: [string, string | undefined][] = [];
  let deployments = 0;
  let failures = 0;
  const source = embeddedDataSource(
    rawIndexFixture(),
    loaded,
    async (path, snapshotId) => {
      calls.push([path, snapshotId]);
      return rawDetailFixtures().current[path]!;
    },
    {
      deploymentChanged: () => (deployments += 1),
      detailFailed: () => (failures += 1),
    },
  );
  const detail = await source.loadDetail({ path: "guide" }, index, signal);
  assert.deepEqual(detail, detailFileFixture({ path: "guide" }));
  assert.deepEqual(calls, [["guide", undefined]]);
  assert.equal(await source.loadIndex(signal), index);
  source.deploymentChanged();
  source.detailFailed?.({ path: "guide" });
  assert.equal(deployments, 1);
  assert.equal(failures, 1);
  assert.equal(source.live, undefined);
});

test("an embedded object index does not request the deployment file", () => {
  const index = indexFixture();
  const source = embeddedDataSource(
    index,
    { index, root: new URL(`${ORIGIN}/`) },
    () => detailFileFixture({ path: "guide" }),
    { deploymentChanged() {}, detailFailed() {} },
  );
  assert.equal(source.loadDeployment, undefined);
});

test("an embedded object index does not check deployment before comparison", () => {
  const index = indexFixture();
  const environment = viewerComparisonEnvironment(
    { index, root: new URL(`${ORIGIN}/`) },
    { loadDeployment: undefined, live: false, deploymentChanged() {} },
  );
  assert.equal(environment.deploymentCheck, undefined);
});

test("an embedded source receives the parent path for a current variant", async () => {
  const index = indexFixture();
  const route = routeFromUrl(
    catalogueFixture(index, new Map()),
    new URL("/view/product/browse/home/empty/", ORIGIN),
  );
  const family = rawDetailFixtures().current["product/browse/home"]!;
  const calls: [string, string | undefined][] = [];
  const source = embeddedDataSource(
    index,
    { index, root: new URL(ORIGIN) },
    (path, snapshotId) => {
      calls.push([path, snapshotId]);
      return family;
    },
    { deploymentChanged() {}, detailFailed() {} },
  );
  const details = await Promise.all(
    routeDetailRequests(index, route).map((request) =>
      source.loadDetail(request, index, signal),
    ),
  );
  assert.deepEqual(calls, [["product/browse/home", undefined]]);
  assert.deepEqual(details, [family]);
});
