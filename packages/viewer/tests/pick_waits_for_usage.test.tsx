/**
 * A host pick that starts while the entry's detail loads. The frames mount
 * beside the detail, and their usage is pending until it arrives, so the pick
 * starts when the frames have their usage.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { flush } from "./data_fakes.js";
import {
  elementHost,
  hostMount,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { instanceKey } from "./frame_inspection_fixture.js";

/** A desktop mount that lists one instance, and adds usage in place if `inPlace`. */
function listedMount(inPlace: boolean) {
  const mounted = hostMount();
  mounted.listInstanceBoundaries = async () => [
    {
      key: instanceKey("action"),
      ranges: [{ id: "r-0", boxes: [visibleBox] }],
    },
  ];
  if (inPlace) mounted.updateUsage = async () => undefined;
  return mounted;
}

for (const inPlace of [true, false])
  test(`a host pick that starts while the detail loads starts when the frames have their usage, ${inPlace ? "added in place" : "after a reload"}`, async (t) => {
    let release!: () => void;
    const detailGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const host = await elementHost(t, {
      mounted: listedMount(inPlace),
      detailGate,
    });
    let outcome: "started" | "failed" | undefined;
    const pick = host
      .handle()
      .startPick()
      .then(
        () => (outcome = "started"),
        () => (outcome = "failed"),
      );
    await act(flush);
    assert.equal(outcome, undefined);
    assert.deepEqual(host.picks, []);

    await act(async () => {
      release();
      await flush();
      await pick;
    });
    assert.equal(outcome, "started");
    assert.deepEqual(host.picks, ["start"]);
    assert.deepEqual(host.errors, []);
  });

test("a host pick that starts while the detail loads does not wait for a failed frame", async (t) => {
  let release!: () => void;
  const detailGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const host = await elementHost(t, { mounted: listedMount(true), detailGate });
  host.emit({ type: "error", code: "timeout" });
  await act(async () => {
    await assert.rejects(host.handle().startPick());
  });
  assert.deepEqual(host.picks, []);
  await act(async () => {
    release();
    await flush();
  });
});
