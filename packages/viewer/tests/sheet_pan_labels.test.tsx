import assert from "node:assert/strict";

import { act } from "@testing-library/react";

import type { InstanceBoundary } from "@mokly/frame";

import type { CanvasSelected } from "../src/shell/canvas_selection.js";

import { flush } from "./data_fakes.js";
import { deferred, firstKey, model } from "./instance_box_model_fixture.js";
import { testPan } from "./sheet_pan_hook_fixture.js";

testPan(
  "after a page scroll, a pan waits until the highlight labels are measured again, although the drawn box is the new one",
  async ({ layout, node, probe, session, target, view }) => {
    // Highlight components asks for the labels, whose list answers late.
    const lists: ReturnType<typeof deferred<readonly InstanceBoundary[]>>[] =
      [];
    session.mounted!.listInstanceBoundaries = () => {
      const list = deferred<readonly InstanceBoundary[]>();
      lists.push(list);
      return list.promise;
    };
    const geometry = probe.registry!.geometry;
    const release = geometry.acquire({}, view.container, () => [session]);

    const instance: CanvasSelected = {
      kind: "instance",
      frame: target.frame,
      key: firstKey,
      copy: undefined,
    };
    view.rerender(node(instance, undefined, model.box));
    // The page draws the instance, whose box the frame gives at once.
    session.usage = {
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
      ranges: [
        { id: "r-0", target: { kind: "instance", instanceKey: firstKey } },
      ],
      slots: [],
    };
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
    assert.equal(lists.length, 1);
    assert.deepEqual(probe.pans, []);

    await act(async () => {
      lists[0]!.resolve([]);
      await flush();
    });
    layout.runFrames();
    assert.deepEqual(probe.pans, [[0, -162, "host"]]);
    release();
  },
);
