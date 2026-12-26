import assert from "node:assert/strict";
import { mock } from "node:test";

import { act } from "@testing-library/react";

import type { InstanceBoundary } from "@mokly/frame";
import type { CatalogueUsage } from "@mokly/model";

import type { CanvasSelected } from "../src/shell/canvas_selection.js";
import { LABELS_READ_LIMIT } from "../src/shell/sheet_pan_request.js";

import { flush } from "./data_fakes.js";
import { deferred, firstKey, model } from "./instance_box_model_fixture.js";
import { testPan } from "./sheet_pan_hook_fixture.js";

/** The usage of the frame's page, which draws the instance. */
const USAGE: CatalogueUsage = {
  status: "ready",
  instances: [
    {
      key: firstKey,
      componentId: "action",
      id: "action",
      order: 0,
      owner: { kind: "entry" },
      props: {},
      propsKey: "c".repeat(64),
    },
  ],
  ranges: [{ id: "r-0", target: { kind: "instance", instanceKey: firstKey } }],
  slots: [],
};

type WaitingPan = Parameters<Parameters<typeof testPan>[1]>[0];

/**
 * Request the pan of an instance whose page scroll ended and whose drawn box
 * is the new one, while Highlight components reads the labels, whose list the
 * test answers. The label still stands at its place before the scroll.
 */
async function panBeforeLabels(pan: WaitingPan) {
  const { layout, node, probe, session, target, view } = pan;
  const { geometry } = probe.registry!;
  const release = geometry.acquire({}, view.container, () => [session]);
  layout.runFrames();
  await act(flush);
  const list = deferred<readonly InstanceBoundary[]>();
  let reads = 0;
  session.mounted!.listInstanceBoundaries = () => {
    reads += 1;
    return list.promise;
  };

  const instance: CanvasSelected = {
    kind: "instance",
    frame: target.frame,
    key: firstKey,
    copy: undefined,
  };
  layout.placeLabel({ top: 580, bottom: 600.5 });
  view.rerender(node(instance, undefined, model.box));
  // The frame gives the instance's box at once.
  session.mounted!.boxModel = async () => model;
  const done = Promise.resolve();
  await act(async () => {
    probe.pan!.request({ scroll: { done, session }, target: instance });
    await flush();
  });
  // The read of the labels starts on the next frame, where the pan of a
  // selection without a highlight would move.
  layout.runFrames();
  await act(flush);
  layout.runFrames();
  assert.equal(reads, 1);
  assert.deepEqual(probe.pans, []);
  return { geometry, list, release };
}

/** End the label read, after which the label layer draws the label again. */
async function drawLabels(
  { layout }: WaitingPan,
  { geometry, list }: Awaited<ReturnType<typeof panBeforeLabels>>,
) {
  const stop = geometry.subscribe(() =>
    layout.placeLabel({ top: 480, bottom: 500.5 }),
  );
  await act(async () => {
    list.resolve([]);
    await flush();
  });
  layout.runFrames();
  stop();
}

/**
 * A test of a pan that waits for the labels. The clock stands still, so only
 * the test ends the limit of the wait.
 */
function testLabels(
  name: string,
  run: (
    pan: WaitingPan,
    labels: Awaited<ReturnType<typeof panBeforeLabels>>,
  ) => Promise<void>,
) {
  testPan(
    name,
    async (pan) => {
      mock.timers.enable({ apis: ["setTimeout"] });
      try {
        const labels = await panBeforeLabels(pan);
        await run(pan, labels);
        labels.release();
      } finally {
        mock.timers.reset();
      }
    },
    USAGE,
  );
}

testLabels(
  "after a page scroll, a pan waits until the highlight labels are measured again and places their new marks, although the drawn box is the new one",
  async (pan, labels) => {
    await drawLabels(pan, labels);
    // The label's bottom, the lowest mark, stands 8px above the sheet.
    assert.deepEqual(pan.probe.pans, [[0, -174, "host"]]);
  },
);

testLabels(
  "a pan waits for the highlight labels also when new usage of the frame supersedes their read",
  async (pan, labels) => {
    const { layout, probe, session } = pan;
    session.usageRevision += 1;
    await act(async () => {
      probe.registry!.changed();
      await flush();
    });
    layout.runFrames();
    await act(flush);
    layout.runFrames();
    assert.deepEqual(probe.pans, []);
    await drawLabels(pan, labels);
    assert.deepEqual(probe.pans, [[0, -174, "host"]]);
  },
);

testLabels(
  "a pan whose highlight labels are never measured again moves at the end of the limit",
  async ({ layout, probe }) => {
    const wait = async (time: number) => {
      await act(async () => {
        mock.timers.tick(time);
        await flush();
      });
      layout.runFrames();
    };
    await wait(LABELS_READ_LIMIT - 1);
    assert.deepEqual(probe.pans, []);
    await wait(1);
    assert.deepEqual(probe.pans, [[0, -274, "host"]]);
  },
);
