import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import type { ViewerMarker } from "../src/host/types.js";

import { flush } from "./data_fakes.js";
import {
  elementHost,
  fixtureLayers,
  hostMount,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

test("element markers measure the visible union and report hidden or unavailable targets", async (t) => {
  const mounted = hostMount();
  let measured = [visibleBox, { x: 36, y: 40, width: 44, height: 30 }];
  const reads: number[][] = [];
  mounted.listElementBoundaries = async (elements) => {
    reads.push([...elements]);
    return [{ element: 1, boxes: measured }];
  };
  const host = await elementHost(t, { mounted });
  const element = host.element;
  const markers: readonly ViewerMarker[] = [
    { id: "present", element, content: <span>Comment</span> },
    {
      id: "wrong-document",
      element: { ...element, documentKey: "c".repeat(64) },
      content: null,
    },
    { id: "wrong-scope", element: { ...element, stepIndex: 0 }, content: null },
    { id: "out-of-range", element: { ...element, element: 2 }, content: null },
  ];
  const states = [
    { id: "present", status: "visible" },
    { id: "wrong-document", status: "unavailable" },
    { id: "wrong-scope", status: "unavailable" },
    { id: "out-of-range", status: "unavailable" },
  ];
  host.update(markers);
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), states);
  assert.deepEqual(
    new Set(reads.map((elements) => elements.join(","))),
    new Set(["1"]),
  );
  const container = host.rendered.getByText("Comment").parentElement;
  assert.deepEqual(
    [
      container?.style.left,
      container?.style.top,
      container?.style.width,
      container?.style.height,
    ],
    ["20px", "30px", "60px", "40px"],
  );
  const evaluations = host.markerStates.length;
  measured = [{ ...visibleBox, x: 60 }];
  host.emit({ type: "geometry" });
  await settleGeometry();
  assert.equal(container?.style.left, "60px");
  assert.equal(host.markerStates.length, evaluations);

  measured = [{ ...visibleBox, x: 400 }];
  host.emit({ type: "geometry" });
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "present", status: "hidden" },
    ...states.slice(1),
  ]);
  assert.equal(host.rendered.queryByText("Comment"), null);
  assert.deepEqual(host.errors, []);
});

test("a retargeted element marker is unavailable while its new list is held", async (t) => {
  const entered = deferred<void>();
  const release = deferred<void>();
  const desktop = elementMount(async () => {
    entered.resolve();
    await release.promise;
    return fixtureLayers;
  });
  const mobile = hostMount();
  mobile.listElementBoundaries = async () => [
    { element: 1, boxes: [visibleBox] },
  ];
  const host = await elementHost(t, {
    mounted: desktop,
    mobileMounted: mobile,
    viewport: "both",
  });
  host.update([
    {
      id: "comment",
      element: host.mobileElement,
      content: <span>comment</span>,
    },
  ]);
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "comment", status: "visible" },
  ]);

  host.update([
    { id: "comment", element: host.element, content: <span>comment</span> },
  ]);
  await entered.promise;
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "comment", status: "unavailable" },
  ]);
  assert.equal(host.rendered.queryByText("comment"), null);
  release.resolve();
  await settleGeometry();
});

test("an unchanged element marker keeps updating while another list is held", async (t) => {
  const entered = deferred<void>();
  const release = deferred<void>();
  const desktop = elementMount(async () => {
    entered.resolve();
    await release.promise;
    return fixtureLayers;
  });
  let mobileX = visibleBox.x;
  const mobile = hostMount();
  mobile.listElementBoundaries = async () => [
    { element: 1, boxes: [{ ...visibleBox, x: mobileX }] },
  ];
  const host = await elementHost(t, {
    mounted: desktop,
    mobileMounted: mobile,
    viewport: "both",
  });
  host.update([
    { id: "second", element: host.mobileElement, content: <span>second</span> },
  ]);
  await settleGeometry();
  assert.equal(
    host.rendered.getByText("second").parentElement?.style.left,
    "20px",
  );

  host.update([
    { id: "first", element: host.element, content: <span>first</span> },
    { id: "second", element: host.mobileElement, content: <span>second</span> },
  ]);
  await entered.promise;
  mobileX = 60;
  host.emit({ type: "geometry" }, "mobile");
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "first", status: "unavailable" },
    { id: "second", status: "visible" },
  ]);
  assert.equal(
    host.rendered.getByText("second").parentElement?.style.left,
    "60px",
  );
  release.resolve();
  await settleGeometry();
});

test("element features report a failed list without measuring or scrolling", async (t) => {
  const mounted = elementMount(async () => {
    throw new FrameError("invalid-message");
  });
  const measures = t.mock.method(mounted, "listElementBoundaries");
  const scroll = t.mock.fn(async () => {});
  mounted.scrollToElement = scroll;
  const host = await elementHost(t, { mounted });
  host.update([{ id: "comment", element: host.element, content: null }]);
  await settleGeometry();
  assert.deepEqual(host.markerStates.at(-1), [
    { id: "comment", status: "unavailable" },
  ]);
  await act(async () => {
    await assert.rejects(host.handle().highlightElements([host.element]), {
      code: "unavailable",
    });
    await assert.rejects(host.handle().scrollToElement(host.element), {
      code: "unavailable",
    });
  });
  assert.equal(measures.mock.callCount(), 0);
  assert.equal(scroll.mock.callCount(), 0);
});

test("scroll and highlight require the exact mounted document and session id", async (t) => {
  let lists = 0;
  const mounted = elementMount(async () => {
    lists++;
    return fixtureLayers;
  });
  const calls: number[] = [];
  mounted.scrollToElement = async (element) => {
    calls.push(element);
  };
  const host = await elementHost(t, { mounted });
  const handle = host.handle();
  assert.equal(lists, 0);
  for (const reference of [
    { ...host.element, documentKey: "f".repeat(64) },
    { ...host.element, viewport: "mobile" as const },
  ]) {
    await assert.rejects(handle.scrollToElement(reference), {
      code: "missing-instance",
    });
    await assert.rejects(handle.highlightElements([reference]), {
      code: "missing-instance",
    });
  }
  assert.equal(lists, 0);
  const outOfRange = { ...host.element, element: 2 };
  await assert.rejects(handle.scrollToElement(outOfRange), {
    code: "missing-instance",
  });
  await assert.rejects(handle.highlightElements([outOfRange]), {
    code: "missing-instance",
  });
  await handle.scrollToElement(host.element);
  assert.deepEqual(calls, [1]);
  assert.equal(lists, 1);
});

async function settleGeometry(): Promise<void> {
  await act(async () => {
    await new Promise(requestAnimationFrame);
    await flush();
  });
}
