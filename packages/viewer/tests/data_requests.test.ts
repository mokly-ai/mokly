import assert from "node:assert/strict";
import { test } from "node:test";

import { routeDetailRequests } from "../src/shell/data_requests.js";

import { fixtureRoute, indexFixture } from "./catalogue_reader_fixture.js";

const RETIRED =
  "9222f823b4a0d8a23e201436f42c7d624b675f318bc496b635d18fb9f5a4806e";

test("each route requests the details its frames and lists read", () => {
  const index = indexFixture();
  const requests = (path: string) =>
    routeDetailRequests(index, fixtureRoute(path));
  assert.deepEqual(requests("/"), []);
  assert.deepEqual(requests("/view/nothing/"), []);
  for (const path of ["product/browse/home", "guide", "product"])
    assert.deepEqual(requests(`/view/${path}/`), [{ path }]);
  assert.deepEqual(requests("/view/components/action/"), [
    { path: "components/action" },
  ]);
  assert.deepEqual(requests("/view/components/action/default/"), [
    { path: "components/action" },
  ]);
  assert.deepEqual(requests("/view/product/browse/home/empty/"), [
    { path: "product/browse/home" },
  ]);
  const tour = index.useCases.find((entry) => entry.path === "tour")!;
  assert.deepEqual(requests("/view/tour/"), [
    { path: "tour" },
    ...[...new Set(tour.steps.map((step) => step.screenPath))].map((path) => ({
      path,
    })),
  ]);
  assert.deepEqual(
    requests(`/view/product/browse/home/retired/?snapshot=${RETIRED}`),
    [{ path: "product/browse/home/retired", snapshotId: RETIRED }],
  );
});

test("a removed route requests nothing without a published comparison", () => {
  const removed = fixtureRoute(
    `/view/product/browse/home/retired/?snapshot=${RETIRED}`,
  );
  const unpublished = { ...indexFixture(), comparisonUrl: null };
  assert.deepEqual(routeDetailRequests(unpublished, removed), []);
});

test("a route requests nothing for an entry the index no longer lists", () => {
  const guide = fixtureRoute("/view/guide/");
  const dropped = indexFixture((raw) => {
    raw.pages = [];
    raw.tree = raw.tree.filter((node) => node.path !== "guide");
  });
  assert.deepEqual(routeDetailRequests(dropped, guide), []);
  const tour = indexFixture();
  const asPage = { ...guide, view: { ...guide.view } };
  if (asPage.view.kind === "target")
    asPage.view.target = {
      ...asPage.view.target,
      entry: { ...tour.useCases[0]!, path: "guide" },
    } as never;
  assert.deepEqual(routeDetailRequests(tour, asPage), []);
});
