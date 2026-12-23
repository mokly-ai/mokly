import assert from "node:assert/strict";
import { test } from "node:test";

import type { ViewerMarker } from "../src/host/types.js";
import { createCatalogue } from "../src/shell/catalogue.js";
import type { DetailDelivery } from "../src/shell/data_requests.js";
import { missingViewCause } from "../src/shell/marker_cause.js";
import type { ShellView } from "../src/shell/views.js";

import { shellModelFixture } from "./catalogue_reader_fixture.js";
import { flush } from "./data_fakes.js";
import { elementHost } from "./frame_element_host_fixture.js";

const HOME = "product/browse/home";
const home = {
  screenPath: HOME,
  viewport: "desktop",
  colorScheme: "light",
} as const;

test("a view without a frame is absent, still loads, or gives way to another view", () => {
  const catalogue = createCatalogue(shellModelFixture());
  const open = (path: string): ShellView => {
    const entry = catalogue.byPath.get(path);
    assert.ok(entry, path);
    return { kind: "target", target: { kind: "entry", entry } };
  };
  const tour = catalogue.publicModel.useCases.find(
    ({ path }) => path === "tour",
  );
  assert.ok(tour);
  const [first] = tour.steps;
  assert.ok(first);
  const step = { ...home, screenPath: first.screenPath, stepIndex: 0 };
  const loading: DetailDelivery = { status: "loading" };
  const failed: DetailDelivery = { status: "failed", retry: () => {} };
  const ready: DetailDelivery = { status: "ready" };
  const cause = (
    view: ShellView,
    delivery: DetailDelivery | undefined,
    scope: Parameters<ReturnType<typeof missingViewCause>>[0],
  ) => missingViewCause(catalogue, view, delivery)(scope);

  assert.equal(cause(open(HOME), loading, home), "pending");
  assert.equal(cause(open(HOME), ready, home), "pending");
  assert.equal(cause(open(HOME), failed, home), "unknown");
  assert.equal(cause(open("guide"), loading, home), "other-view");
  assert.equal(cause({ kind: "home" }, undefined, home), "other-view");

  assert.equal(cause(open("tour"), loading, step), "pending");
  assert.equal(cause(open("tour"), ready, step), "other-view");
  assert.equal(cause(open(HOME), loading, step), "other-view");

  for (const scope of [
    { ...home, screenPath: "gone" },
    { ...home, screenPath: "guide" },
    { ...home, colorScheme: "dark" as const },
    { ...step, stepIndex: tour.steps.length },
  ])
    assert.equal(cause(open(HOME), loading, scope), "absent");
});

test("a frame that the canvas leaves out names another view", async (t) => {
  const host = await elementHost(t);
  const markers: readonly ViewerMarker[] = [
    { id: "mobile", element: host.mobileElement, content: null },
  ];
  host.update(markers);
  await flush();
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "mobile", status: "unavailable", cause: "other-view" },
  ]);
});
