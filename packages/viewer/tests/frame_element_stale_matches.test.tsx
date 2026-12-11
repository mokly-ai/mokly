/**
 * Stale matches: a frame that answers a request for a listed element with
 * `missing-instance`, because its page replaced the element, makes the
 * highlight, the marker, and the scroll wait for the frame's next list and
 * follow the description to the new element, with no error.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { Box, ElementLayers } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import {
  elementHost,
  fixtureLayers,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";
import { settled } from "./frame_inspection_fixture.js";

/** The page after a script put an equal `main`, session id 5, in place. */
const replaced: ElementLayers = {
  layers: [{ ...fixtureLayers.layers[0]!, element: 5 }],
  places: [],
};
/** The new `main` stands 40 pixels right of the old one. */
const boxOf = (element: number): Box =>
  element === 5 ? { ...visibleBox, x: 60 } : visibleBox;

/**
 * A mount whose page the test changes. A list gives the page's layers, and a
 * request for an element that the page does not hold rejects with
 * `missing-instance`. The frame answers each request in a later task.
 */
function pageMount() {
  const page = {
    layers: fixtureLayers,
    reads: [] as number[][],
    rejected: 0,
    scrolls: [] as number[],
  };
  const holds = (element: number) =>
    page.layers.layers.some((layer) => layer.element === element);
  const mounted = elementMount(async () => page.layers);
  mounted.listElementBoundaries = async (elements) => {
    await flush();
    page.reads.push([...elements]);
    if (!elements.every(holds)) {
      page.rejected++;
      throw new FrameError("missing-instance");
    }
    return elements.map((element) => ({ element, boxes: [boxOf(element)] }));
  };
  mounted.scrollToElement = async (element) => {
    await flush();
    page.scrolls.push(element);
    if (!holds(element)) throw new FrameError("missing-instance");
  };
  return { mounted, page };
}

function labels(container: HTMLElement): (string | null)[] {
  return Array.from(
    container.querySelectorAll("[data-mokly-label-layer] .mbk-highlight-label"),
    (label) => label.textContent,
  );
}

async function settleGeometry(): Promise<void> {
  await act(async () => {
    await new Promise(requestAnimationFrame);
    await flush();
  });
}

/** Settle a few frames, as the frame answers each request in a later task. */
async function settle(rounds = 3): Promise<void> {
  for (let round = 0; round < rounds; round++) await settleGeometry();
}

test("a highlight of two frames follows an element that one page replaced while the other frame listed", async (t) => {
  const desktop = pageMount();
  const mobile = pageMount();
  const host = await elementHost(t, {
    mounted: desktop.mounted,
    mobileMounted: mobile.mounted,
    viewport: "both",
  });
  await act(() =>
    host.handle().highlightElements([host.element, host.mobileElement]),
  );
  await settle();
  const shown = labels(host.rendered.container);
  // The desktop page puts an equal `main` in place. The mobile frame lists
  // again first, so the new match reads the old desktop `main`.
  desktop.page.layers = replaced;
  host.emit({ type: "layers" }, "mobile");
  await settle();
  const waiting = {
    rejected: desktop.page.rejected,
    labels: labels(host.rendered.container),
  };
  host.emit({ type: "layers" });
  await settle();
  const followed = {
    labels: labels(host.rendered.container),
    read: desktop.page.reads.at(-1),
  };
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightElements([]));
  const both = ["main.action", "main.action"];
  assert.deepEqual(shown, both);
  assert.deepEqual(waiting, { rejected: 1, labels: both });
  assert.deepEqual(followed, { labels: both, read: [5] });
  assert.deepEqual(host.errors, []);
});

test("a marker and a highlight whose element the page replaced wait for the next list and follow the new element with no error", async (t) => {
  const { mounted, page } = pageMount();
  const host = await elementHost(t, { mounted });
  host.update([
    { id: "comment", element: host.element, content: <span>Comment</span> },
  ]);
  await act(() => host.handle().highlightElements([host.element]));
  await settle();
  const marker = () => ({
    states: host.markerStates.at(-1),
    left: host.rendered.queryByText("Comment")?.parentElement?.style.left,
    labels: labels(host.rendered.container),
  });
  // The page puts an equal `main` in place, and a geometry event reads the
  // old `main` before the frame's `layers` event comes.
  page.layers = replaced;
  host.emit({ type: "geometry" });
  await settle();
  const waiting = { ...marker(), rejected: page.rejected };
  host.emit({ type: "layers" });
  await settle();
  const followed = { ...marker(), read: page.reads.at(-1) };
  await act(() => host.handle().highlightElements([]));
  const states = [{ id: "comment", status: "visible", match: "exact" }];
  assert.deepEqual(waiting, {
    states,
    left: "20px",
    labels: ["main.action"],
    rejected: 1,
  });
  assert.deepEqual(followed, {
    states,
    left: "60px",
    labels: ["main.action"],
    read: [5],
  });
  assert.deepEqual(host.errors, []);
});

/** A mount whose page replaces its `main` once the frame has listed it. */
function replacingMount() {
  const mount = pageMount();
  const { page } = mount;
  mount.mounted.listElements = async () => {
    const listed = page.layers;
    page.layers = replaced;
    return listed;
  };
  return mount;
}

test("a scroll follows the element that the page put in place of the matched one during the call", async (t) => {
  const { mounted, page } = replacingMount();
  const host = await elementHost(t, { mounted });
  let call!: Promise<void>;
  await act(async () => {
    call = host.handle().scrollToElement(host.element);
    call.catch(() => undefined);
  });
  await settle();
  const waiting = [...page.scrolls];
  host.emit({ type: "layers" });
  await act(async () => {
    await call;
  });
  assert.deepEqual(
    { waiting, scrolls: page.scrolls },
    { waiting: [1], scrolls: [1, 5] },
  );
  assert.deepEqual(host.errors, []);
});

test("a highlight call waits five seconds for the next list of a frame that rejects its element, then rejects with missing-instance", async (t) => {
  // The frame sends no `layers` event after its page replaced the `main`.
  const { mounted, page } = replacingMount();
  const host = await elementHost(t, { mounted });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let call!: Promise<void>;
  await act(async () => {
    call = host.handle().highlightElements([host.element]);
    call.catch(() => undefined);
  });
  await settle();
  t.mock.timers.tick(4_999);
  const beforeLimit = await settled(call);
  t.mock.timers.tick(1);
  const atLimit = await settled(call).catch(
    (error: { code?: unknown }) => error.code,
  );
  // The real clock comes back before the page's globals go.
  t.mock.timers.reset();
  assert.deepEqual(
    { beforeLimit, atLimit, rejected: page.rejected },
    { beforeLimit: "pending", atLimit: "missing-instance", rejected: 1 },
  );
  assert.deepEqual(labels(host.rendered.container), []);
});
