/**
 * An element with more boxes than a frame measures. The frame rejects the
 * whole list that names it, and the limit reaches only the markers and the
 * highlight of that element.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { ElementLayers } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import type { ElementRef } from "../src/host/types.js";

import {
  elementHost,
  fixtureLayers,
  mainElement,
  usage,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { labels, settle } from "./frame_element_page_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";

/** A page of five parts in the Action's region, with session ids 1 to 5. */
const parts: ElementLayers = {
  layers: [1, 2, 3, 4, 5].map((element) => ({
    ...fixtureLayers.layers[0]!,
    element,
    id: `part-${element}`,
  })),
  places: [],
};

/** The description of the part with this session id. */
const part = (element: number): ElementRef => ({
  ...mainElement("desktop"),
  id: `part-${element}`,
  path: [element - 1],
});

/** A mount of `parts` that records each list of elements that it measures. */
function limitedMount(long: ReadonlySet<number>) {
  const frame = { lists: [] as number[][], pending: 0, most: 0 };
  const mounted = elementMount(async () => parts);
  mounted.listElementBoundaries = async (elements) => {
    frame.lists.push([...elements]);
    frame.most = Math.max(frame.most, ++frame.pending);
    await Promise.resolve();
    frame.pending--;
    if (elements.some((element) => long.has(element)))
      throw new FrameError("limit");
    return elements.map((element) => ({ element, boxes: [visibleBox] }));
  };
  return { frame, mounted };
}

test("an element over the box limit fails only its own marker, keeps the highlight of another element, and is measured alone from then on", async (t) => {
  const { frame, mounted } = limitedMount(new Set([5]));
  const host = await elementHost(t, {
    mounted,
    page: { usage, list: parts },
  });
  const markers = (...elements: number[]) =>
    host.update(
      elements.map((element) => ({
        id: `pin-${element}`,
        element: part(element),
        content: <span>{element}</span>,
      })),
    );
  const measured = async (change: () => void) => {
    frame.lists.length = 0;
    change();
    await settle();
    return [...frame.lists];
  };
  await act(() => host.handle().highlightElements([part(1)]));
  await settle();

  // Four elements within the limit keep one shared list.
  assert.deepEqual(await measured(() => markers(2, 3, 4)), [[1, 2, 3, 4]]);
  assert.deepEqual(host.errors, []);

  // The empty list tells an element over the limit from a frame that takes
  // no more requests.
  assert.deepEqual(await measured(() => markers(2, 3, 4, 5)), [
    [1, 2, 3, 4, 5],
    [1, 2, 3],
    [4, 5],
    [4],
    [5],
    [],
  ]);
  const visible = (id: number) => ({
    id: `pin-${id}`,
    status: "visible",
    match: "exact",
  });
  const states = [
    visible(2),
    visible(3),
    visible(4),
    { id: "pin-5", status: "unavailable", cause: "unknown" },
  ];
  assert.deepEqual(host.markerStates.at(-1), states);
  assert.deepEqual(labels(host.rendered.container), ["main.action"]);
  assert.deepEqual(
    host.errors.map(({ code }) => code),
    ["markers"],
  );

  assert.deepEqual(await measured(() => host.emit({ type: "geometry" })), [
    [1, 2, 3, 4],
    [5],
  ]);
  assert.deepEqual(host.markerStates.at(-1), states);
  assert.deepEqual(labels(host.rendered.container), ["main.action"]);
  assert.deepEqual(
    host.errors.map(({ code }) => code),
    ["markers", "markers"],
  );
  assert.equal(frame.most, 1);
});

test("an element highlight reports one error and hides when its own element passes the box limit beside a good marker", async (t) => {
  const long = new Set<number>();
  const { mounted } = limitedMount(long);
  const host = await elementHost(t, {
    mounted,
    page: { usage, list: parts },
  });
  host.update([{ id: "pin", element: part(2), content: <span>pin</span> }]);
  await act(() => host.handle().highlightElements([part(1), part(3)]));
  await settle();
  assert.equal(labels(host.rendered.container).length, 2);

  long.add(3);
  host.emit({ type: "geometry" });
  await settle();
  assert.deepEqual(labels(host.rendered.container), []);
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "pin", status: "visible", match: "exact" },
  ]);
  assert.deepEqual(
    host.errors.map(({ code }) => code),
    ["frame"],
  );

  long.clear();
  host.emit({ type: "geometry" });
  await settle();
  assert.equal(labels(host.rendered.container).length, 2);
  assert.equal(host.errors.length, 1);
});
