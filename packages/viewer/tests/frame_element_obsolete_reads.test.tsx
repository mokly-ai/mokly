/**
 * A box read of a marker that fails during an element pick: a read that the
 * frame's failed list replaced leaves the end of the pick to the list, a read
 * whose marker is gone ends nothing, and a read that the viewer still waits
 * for ends the pick.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act } from "@testing-library/react";

import type { ElementBoundary, ElementLayers } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import {
  elementHost,
  fixtureLayers,
  hostMount,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { settle } from "./frame_element_page_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

/** An active element pick whose frame reads a marker's box and lists again. */
async function readingPick(t: TestContext) {
  const list = deferred<ElementLayers>();
  const read = deferred<readonly ElementBoundary[]>();
  const lists = [async () => fixtureLayers, () => list.promise];
  const mounted = elementMount(() => lists.shift()!());
  let reads = 0;
  mounted.listElementBoundaries = () => {
    reads += 1;
    return read.promise;
  };
  const host = await elementHost(t, { mounted });
  await act(() => host.handle().startPick("element"));
  host.update([
    { id: "pin", element: host.element, content: <span>pin</span> },
  ]);
  await settle();
  host.emit({ type: "layers" });
  await act(flush);
  assert.equal(reads, 1);
  assert.equal(lists.length, 0);
  assert.deepEqual(host.picks, ["start"]);
  return { host, list, read };
}

test("a box read that fails in the task of the frame's failed list leaves the element pick to end once with evidence", async (t) => {
  const { host, list, read } = await readingPick(t);
  await act(async () => {
    list.reject(new FrameError("invalid-message"));
    read.reject(new FrameError("unavailable"));
    await flush();
  });
  assert.deepEqual(host.picks, ["start", { reason: "evidence" }]);
  assert.deepEqual(host.errors, []);
});

test("a box read that fails while the frame still lists ends the element pick once with error", async (t) => {
  const { host, read } = await readingPick(t);
  await act(async () => {
    read.reject(new FrameError("unavailable"));
    await flush();
  });
  assert.deepEqual(host.picks, ["start", { reason: "error" }]);
});

for (const kind of ["instance", "element"] as const)
  test(`a box read that fails after the host removed its ${kind} marker keeps the element pick`, async (t) => {
    const read = deferred<never>();
    const mounted = hostMount();
    let reads = 0;
    const measure = () => {
      reads += 1;
      return read.promise;
    };
    mounted.listInstanceBoundaries = measure;
    mounted.listElementBoundaries = measure;
    const mobileMounted = hostMount();
    mobileMounted.listInstanceBoundaries = async () => [
      {
        key: host.instance.key,
        ranges: [{ id: "r-0", boxes: [visibleBox] }],
      },
    ];
    const host = await elementHost(t, {
      mounted,
      mobileMounted,
      viewport: "both",
    });
    await act(() => host.handle().startPick("element"));
    const pin = (id: string, viewport: "desktop" | "mobile") => ({
      id,
      content: <span>{id}</span>,
      ...(kind === "instance"
        ? { instance: { ...host.instance, viewport } }
        : { element: { ...host.element, viewport } }),
    });
    // The marker of the Mobile frame keeps the scheduler of its box kind.
    host.update([pin("left", "desktop"), pin("kept", "mobile")]);
    await settle();
    const running = reads;
    host.update([pin("kept", "mobile")]);
    await settle();
    await act(async () => {
      read.reject(new FrameError("unavailable"));
      await flush();
    });
    assert.equal(running, 1);
    assert.deepEqual(host.picks, ["start"]);
    assert.deepEqual(host.errors, []);
  });
