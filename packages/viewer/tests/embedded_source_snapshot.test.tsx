import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { ViewerSourceChange, ViewerSourceSnapshot } from "../src/index.js";

import { flush } from "./data_fakes.js";
import {
  COMPONENT_FAMILY,
  COMPONENT_PATH,
  DETAILS_PATH,
  editableEmbeddedServe,
} from "./embedded_serve.js";
import {
  gate,
  liveSource,
  mountSource,
  storedSource,
  STORED_ORIGIN,
} from "./embedded_source_fixture.js";

function trackInstalls() {
  const snapshots: ViewerSourceSnapshot[] = [];
  return {
    snapshots,
    onSourceChange: (event: ViewerSourceChange) => {
      if (event.kind === "installed") snapshots.push(event.snapshot);
    },
  };
}

test("a stored replacement with the same index publishes only after its own route detail arrives", async (t) => {
  const serve = editableEmbeddedServe(5);
  const saved = storedSource(serve);
  const { snapshots, onSourceChange } = trackInstalls();
  const a = {};
  const b = {};
  const stage = await mountSource(t, serve, saved, {
    sourceTag: a,
    onSourceChange,
  });
  const [first] = snapshots;
  assert.ok(first);
  assert.equal(first.tag, a);

  const pending = gate();
  let reads = 0;
  await stage.change(
    {
      ...saved,
      detail: async (path, snapshot) => {
        reads++;
        await pending.promise;
        return saved.detail(path, snapshot);
      },
    },
    undefined,
    { sourceTag: b, onSourceChange },
  );
  assert.deepEqual(stage.frameOrigins(), [STORED_ORIGIN]);
  assert.deepEqual(snapshots, [first]);
  assert.equal(
    (await first.readDetail(COMPONENT_PATH))?.entry.path,
    COMPONENT_PATH,
  );
  assert.equal(reads, 1);

  await act(async () => {
    pending.resolve();
    await flush();
  });
  assert.equal(snapshots.length, 2);
  const next = snapshots[1]!;
  assert.equal(next.tag, b);
  assert.deepEqual(next.index, first.index);
  assert.notEqual(next.source, first.source);
  assert.equal(
    (await next.readDetail(COMPONENT_PATH))?.entry.path,
    COMPONENT_PATH,
  );
  assert.equal(reads, 1);
});

test("a live revision and a Serve reload renew the snapshot and fence its details", async (t) => {
  const serve = editableEmbeddedServe(5);
  const { snapshots, onSourceChange } = trackInstalls();
  const sourceTag = {};
  await mountSource(t, serve, liveSource(serve), { sourceTag, onSourceChange });
  const [first] = snapshots;
  assert.ok(first);
  const [events] = serve.streams;
  assert.ok(events);
  const familyReads = () =>
    serve.reads.filter(
      ({ url }) => url.href === serve.detailUrl(COMPONENT_FAMILY).href,
    ).length;
  assert.equal(familyReads(), 1);
  assert.equal(
    (await first.readDetail(COMPONENT_PATH))?.entry.path,
    COMPONENT_PATH,
  );
  assert.equal(familyReads(), 1);

  await act(async () => {
    serve.index.revision++;
    events.send(serve.index.revision, serve.index.deploymentId);
    await flush();
  });
  assert.deepEqual(
    snapshots.map(({ index }) => index.revision),
    [5, 6],
  );
  const revision = snapshots[1]!;
  assert.equal(revision.source, first.source);
  assert.equal(revision.tag, sourceTag);
  assert.equal(await first.readDetail(DETAILS_PATH), undefined);
  assert.equal(
    (await revision.readDetail(DETAILS_PATH))?.entry.path,
    DETAILS_PATH,
  );

  await act(async () => {
    serve.index.deploymentId = "1".repeat(64);
    events.send(6, serve.index.deploymentId);
    await flush();
  });
  assert.equal(snapshots.length, 3);
  assert.equal(snapshots[2]?.index.deploymentId, serve.index.deploymentId);
  assert.equal(snapshots[2]?.tag, sourceTag);
});
