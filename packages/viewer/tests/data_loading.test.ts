import assert from "node:assert/strict";
import { test } from "node:test";

import type { EntryDetailV6 } from "@mokly/model";

import { MoklyVersionError } from "../src/catalogue/version_error.js";
import { loadFencedDetail, loadRefresh } from "../src/shell/data_loading.js";
import { routeDetailRequests, routeKey } from "../src/shell/data_requests.js";

import {
  detailFileFixture,
  fixtureRoute,
  indexFixture,
} from "./catalogue_reader_fixture.js";
import { scripted } from "./scripted_data_source.js";

const OTHER = "e".repeat(64);

function revised(path: string, revision: number): EntryDetailV6 {
  return { ...detailFileFixture({ path }), revision };
}

const signal = new AbortController().signal;

test("an accepted detail installs against the index it was fenced with", async () => {
  const index = indexFixture();
  const request = { path: "guide" };
  const { source, calls } = scripted([index], () => detailFileFixture(request));
  const outcome = await loadFencedDetail(source, index, request, signal);
  assert.equal(outcome.kind, "accepted");
  assert.equal(outcome.kind === "accepted" && outcome.index, index);
  assert.equal(calls.indexes, 0);
});

test("a revision mismatch refetches the index exactly once", async () => {
  const request = { path: "guide" };
  const newer = indexFixture((raw) => (raw.revision = 1));
  const first = scripted([newer], () => revised("guide", 1));
  const outcome = await loadFencedDetail(
    first.source,
    indexFixture(),
    request,
    signal,
  );
  assert.equal(outcome.kind === "accepted" && outcome.index, newer);
  assert.equal(first.calls.indexes, 1);
  const stale = scripted([indexFixture()], () => revised("guide", 2));
  assert.deepEqual(
    await loadFencedDetail(stale.source, indexFixture(), request, signal),
    { kind: "failed" },
  );
  assert.equal(stale.calls.indexes, 1);
});

test("another deployment in a detail or a refetched index is reported", async () => {
  const request = { path: "guide" };
  const detail = { ...detailFileFixture(request), detailId: OTHER };
  const moved = scripted([indexFixture()], () => detail);
  assert.deepEqual(
    await loadFencedDetail(moved.source, indexFixture(), request, signal),
    { kind: "deployment" },
  );
  const index = indexFixture((raw) => {
    raw.deploymentId = OTHER;
    raw.revision = 1;
  });
  const replaced = scripted([index], () => ({
    ...revised("guide", 1),
    detailId: OTHER,
  }));
  assert.deepEqual(
    await loadFencedDetail(replaced.source, indexFixture(), request, signal),
    { kind: "deployment" },
  );
});

test("a rejected, failed or newer-format detail does not install", async () => {
  const request = { path: "guide" };
  const wrong = scripted([indexFixture()], () =>
    detailFileFixture({ path: "product" }),
  );
  assert.deepEqual(
    await loadFencedDetail(wrong.source, indexFixture(), request, signal),
    { kind: "deployment" },
  );
  const other = scripted([indexFixture()], () => {
    const detail = detailFileFixture(request);
    return {
      ...detail,
      identity: { ...detail.identity, title: "Another catalogue" },
    };
  });
  assert.deepEqual(
    await loadFencedDetail(other.source, indexFixture(), request, signal),
    { kind: "failed" },
  );
  assert.equal(other.calls.indexes, 0);
  const failed = scripted([indexFixture()], () => new Error("offline"));
  assert.deepEqual(
    await loadFencedDetail(failed.source, indexFixture(), request, signal),
    { kind: "failed", detailTransport: true },
  );
  const version = new MoklyVersionError("detail", 7, 6);
  const newer = scripted([indexFixture()], () => version);
  assert.deepEqual(
    await loadFencedDetail(newer.source, indexFixture(), request, signal),
    { kind: "version", error: version },
  );
});

test("a refresh adopts the index and the route's details at the message revision", async () => {
  const installed = indexFixture();
  const index = indexFixture((raw) => (raw.revision = 3));
  const { source, calls } = scripted([index], (request) =>
    revised(request.path, 3),
  );
  const outcome = await loadRefresh(
    source,
    installed,
    () => fixtureRoute("/view/tour/"),
    3,
    signal,
  );
  assert.equal(outcome.kind, "accepted");
  if (outcome.kind !== "accepted") return;
  assert.equal(outcome.index, index);
  assert.deepEqual(
    outcome.details.map(({ request }) => request),
    routeDetailRequests(index, fixtureRoute("/view/tour/")),
  );
  assert.deepEqual(
    calls.details,
    outcome.details.map(({ request }) => request),
  );
});

test("a refresh below the message revision retries once, then fails", async () => {
  const { source, calls } = scripted(
    [indexFixture((raw) => (raw.revision = 2))],
    (request) => revised(request.path, 2),
  );
  assert.deepEqual(
    await loadRefresh(
      source,
      indexFixture(),
      () => fixtureRoute("/view/guide/"),
      3,
      signal,
    ),
    { kind: "failed" },
  );
  assert.equal(calls.indexes, 2);
});

test("a refresh restarts when the route changes while it loads", async () => {
  const index = indexFixture((raw) => (raw.revision = 1));
  let current = fixtureRoute("/view/guide/");
  const { source, calls } = scripted([index], (request) => {
    if (request.path === "guide") current = fixtureRoute("/view/product/");
    return revised(request.path, 1);
  });
  const outcome = await loadRefresh(
    source,
    indexFixture(),
    () => current,
    1,
    signal,
  );
  assert.equal(outcome.kind, "accepted");
  assert.deepEqual(
    outcome.kind === "accepted" &&
      outcome.details.map(({ request }) => request),
    [{ path: "product" }],
  );
  assert.equal(calls.indexes, 2);
  assert.equal(routeKey(current), "product\u0000");
});

test("a refresh reads one index and one family while the route moves to a family member", async () => {
  const index = indexFixture((raw) => (raw.revision = 1));
  let current = fixtureRoute("/view/product/browse/home/");
  const destination = fixtureRoute("/view/product/browse/home/empty/");
  const { source, calls } = scripted([index], (request) => {
    current = destination;
    return revised(request.path, 1);
  });
  const outcome = await loadRefresh(
    source,
    indexFixture(),
    () => current,
    1,
    signal,
  );
  assert.equal(outcome.kind, "accepted");
  assert.deepEqual(calls, {
    indexes: 1,
    details: [{ path: "product/browse/home" }],
  });
});

test("a refresh from another deployment or format does not install", async () => {
  const moved = scripted(
    [indexFixture((raw) => (raw.deploymentId = OTHER))],
    (request) => revised(request.path, 1),
  );
  assert.deepEqual(
    await loadRefresh(
      moved.source,
      indexFixture(),
      () => fixtureRoute("/view/guide/"),
      1,
      signal,
    ),
    { kind: "deployment" },
  );
  assert.equal(moved.calls.details.length, 0);
  const version = new MoklyVersionError("catalogue", 12, 11);
  const newer = scripted([version], () => new Error("unused"));
  assert.deepEqual(
    await loadRefresh(
      newer.source,
      indexFixture(),
      () => fixtureRoute("/view/guide/"),
      1,
      signal,
    ),
    { kind: "version", error: version },
  );
});
