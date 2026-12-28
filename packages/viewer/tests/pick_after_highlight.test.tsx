/**
 * A pick that the host starts while its `highlightElements` call still waits,
 * at each microtask from the answer of the frame on: the pick starts, and the
 * call rejects with `disposed` when it did not take the frames over before.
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
import { deferred } from "./frame_inspection_fixture.js";

for (const target of ["instance", "element"] as const)
  test(`an ${target} pick that starts while highlightElements waits stays active, whenever the frame answers`, async (t) => {
    const mounted = hostMount();
    let answer = deferred<void>();
    mounted.listElementBoundaries = async (elements) => {
      await answer.promise;
      return elements.map((element) => ({ element, boxes: [visibleBox] }));
    };
    const host = await elementHost(t, { mounted });
    const ended: { turns: number; outcome: unknown }[] = [];
    for (let turns = 0; turns < 24; turns++) {
      answer = deferred<void>();
      let outcome: unknown = "pending";
      await act(async () => {
        const highlight = host.handle().highlightElements([host.element]);
        highlight.catch(() => undefined);
        await flush();
        answer.resolve();
        for (let turn = 0; turn < turns; turn++) await Promise.resolve();
        host
          .handle()
          .startPick(target)
          .then(
            () => (outcome = "started"),
            (error: unknown) => (outcome = error),
          );
        await flush();
        await flush();
      });
      if (outcome !== "started" || host.picks.at(-1) !== "start")
        ended.push({ turns, outcome });
      act(() => host.handle().cancelPick());
      await act(() => host.handle().highlightInstances([]));
    }
    assert.deepEqual(ended, []);
    assert.deepEqual(host.errors, []);
  });
