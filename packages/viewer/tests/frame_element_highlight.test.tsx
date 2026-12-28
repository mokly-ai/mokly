import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";

import { flush } from "./data_fakes.js";
import {
  elementHost,
  fixtureLayers,
  hostMount,
  visibleBox,
} from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

test("element highlight is atomic, replaces an instance highlight, and leaves pointer events unrestricted", async (t) => {
  const calls: string[] = [];
  const mounted = hostMount();
  mounted.listInstanceBoundaries = async () => [
    { key: host.instance.key, ranges: [{ id: "r-0", boxes: [visibleBox] }] },
  ];
  mounted.listElementBoundaries = async (elements) =>
    elements.map((element) => ({ element, boxes: [visibleBox] }));
  mounted.highlight = async (_keys, mode) => {
    calls.push(mode);
  };
  const host = await elementHost(t, { mounted, tab: "Inspect" });
  const label = (text: string) => {
    const layer = host.rendered.container.querySelector<HTMLElement>(
      "[data-mokly-label-layer]",
    );
    assert.ok(layer);
    return within(layer).queryByText(text);
  };
  const handle = host.handle();
  await act(() => handle.highlightInstances([host.instance]));
  assert.ok(label("Action · action"));
  await act(async () => {
    await assert.rejects(
      handle.highlightElements([
        host.element,
        { ...host.element, tag: "aside" },
      ]),
      { code: "missing-instance" },
    );
  });
  assert.ok(label("Action · action"));
  await act(() => handle.highlightElements([host.element, host.element]));
  assertSameElement(label("Action · action"), null);
  const drawn = label("main.action");
  assert.ok(drawn);
  // The label only draws, so the package's style lets the pointer through.
  const root = drawn.closest<HTMLElement>(".mbk-highlight-label");
  assert.equal(root?.tagName, "SPAN");
  assert.equal(root.style.pointerEvents, "");
  assert.deepEqual(calls, ["highlight", "off"]);
  await act(() => handle.highlightInstances([]));
  assertSameElement(label("main.action"), null);
  await act(() => handle.highlightInstance(host.instance));
  await act(() => handle.highlightElements([]));
  assertSameElement(label("Action · action"), null);
});

test("a rejected element highlight keeps the prior masks and labels", async (t) => {
  const mounted = hostMount();
  mounted.listElementBoundaries = async (elements) =>
    elements.map((element) => ({ element, boxes: [visibleBox] }));
  const host = await elementHost(t, { mounted });
  const handle = host.handle();
  const shown = {
    masks: [
      {
        hidden: false,
        boxes: [{ x: "20", y: "30", width: "40", height: "20" }],
      },
    ],
    labels: [{ text: "main.action", left: "20px", top: "8px" }],
  };

  await act(() => handle.highlightElements([host.element]));
  await settleGeometry();
  await settleGeometry();
  assert.deepEqual(drawnHighlight(host.rendered.container), shown);

  mounted.listElementBoundaries = async () => {
    throw new FrameError("limit");
  };
  await act(async () => {
    await assert.rejects(handle.highlightElements([host.element]), {
      code: "limit",
    });
  });
  await settleGeometry();
  await settleGeometry();
  assert.deepEqual(drawnHighlight(host.rendered.container), shown);
});

test("a failed list in Inspect clears a shown element highlight, and a later list does not draw it again", async (t) => {
  let lists = 0;
  const mounted = elementMount(async () => {
    if (++lists === 2) throw new FrameError("invalid-message");
    return fixtureLayers;
  });
  mounted.listElementBoundaries = async (elements) =>
    elements.map((element) => ({ element, boxes: [visibleBox] }));
  const host = await elementHost(t, { mounted });
  const drawn = () => {
    const { masks, labels } = drawnHighlight(host.rendered.container);
    return {
      lists,
      masks: masks.length,
      labels: labels.map(({ text }) => text),
    };
  };
  await act(() => host.handle().highlightElements([host.element]));
  fireEvent.click(host.rendered.getByRole("tab", { name: "Inspect" }));
  await settleGeometry();
  const shown = drawn();
  host.emit({ type: "layers" });
  await settleGeometry();
  const afterFailedList = drawn();
  host.emit({ type: "layers" });
  await settleGeometry();
  const afterLaterList = drawn();
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightElements([]));
  assert.deepEqual(shown, { lists: 1, masks: 1, labels: ["main.action"] });
  assert.deepEqual(afterFailedList, { lists: 2, masks: 0, labels: [] });
  assert.deepEqual(afterLaterList, { lists: 3, masks: 0, labels: [] });
});

test("a list that no longer holds a highlighted element clears the element highlight", async (t) => {
  // The second list holds an `aside` with a new session id in place of `main`.
  const replaced = {
    layers: [{ ...fixtureLayers.layers[0]!, element: 2, tag: "aside" }],
    places: [],
  };
  let lists = 0;
  const mounted = elementMount(async () =>
    ++lists === 1 ? fixtureLayers : replaced,
  );
  mounted.listElementBoundaries = async (elements) =>
    elements.map((element) => ({ element, boxes: [visibleBox] }));
  const host = await elementHost(t, { mounted });
  await act(() => host.handle().highlightElements([host.element]));
  await settleGeometry();
  const shown = drawnHighlight(host.rendered.container).masks.length;
  host.emit({ type: "layers" });
  await settleGeometry();
  const afterList = drawnHighlight(host.rendered.container);
  // Clear before asserting: a highlight still shown at teardown can stop the failure report.
  await act(() => host.handle().highlightElements([]));
  assert.equal(shown, 1);
  assert.equal(lists, 2);
  assert.deepEqual(afterList, { masks: [], labels: [] });
});

test("an element marker keeps its boxes while an element highlight of its frame shows and after the highlight clears", async (t) => {
  const mounted = hostMount();
  mounted.listElementBoundaries = async (elements) =>
    elements.map((element) => ({ element, boxes: [visibleBox] }));
  const host = await elementHost(t, { mounted });
  // The marker measures first, so the highlight shares the frame's
  // measurement that the marker holds.
  host.update([
    { id: "comment", element: host.element, content: <span>Comment</span> },
  ]);
  await settleGeometry();
  const marker = () => {
    const container = host.rendered.queryByText("Comment")?.parentElement;
    return {
      states: host.markerStates.at(-1),
      left: container?.style.left ?? null,
      top: container?.style.top ?? null,
    };
  };
  const beforeHighlight = marker();
  await act(() => host.handle().highlightElements([host.element]));
  await settleGeometry();
  const underHighlight = marker();
  // The clear reads the instance geometry again, and the markers then read
  // the frame's shared element measurement.
  await act(() => host.handle().highlightElements([]));
  await settleGeometry();
  const atBox = {
    states: [{ id: "comment", status: "visible", match: "exact" }],
    left: "20px",
    top: "30px",
  };
  assert.deepEqual(beforeHighlight, atBox);
  assert.deepEqual(underHighlight, atBox);
  assert.deepEqual(marker(), atBox);
  assert.deepEqual(host.errors, []);
});

test("a list that fails while an element highlight measures rejects it with unavailable and ends the element pick once with evidence", async (t) => {
  let lists = 0;
  const mounted = elementMount(async () => {
    if (++lists > 1) throw new FrameError("invalid-message");
    return fixtureLayers;
  });
  const listing = deferred<void>();
  const listed = deferred<void>();
  mounted.listElementBoundaries = async (elements) => {
    listing.resolve();
    await listed.promise;
    return elements.map((element) => ({ element, boxes: [visibleBox] }));
  };
  const host = await elementHost(t, { mounted });
  const handle = host.handle();
  await act(() => handle.startPick("element"));
  let call!: Promise<void>;
  await act(async () => {
    call = handle.highlightElements([host.element]);
    call.catch(() => undefined);
    await listing.promise;
  });
  host.emit({ type: "layers" });
  await act(flush);
  assert.equal(lists, 2);
  listed.resolve();
  await act(async () => {
    await assert.rejects(call, { code: "unavailable" });
  });
  await settleGeometry();
  assert.deepEqual(drawnHighlight(host.rendered.container), {
    masks: [],
    labels: [],
  });
  assert.deepEqual(host.picks, ["start", { reason: "evidence" }]);
});

/** Each drawn mask with its visibility and outline boxes, and each label. */
function drawnHighlight(container: HTMLElement) {
  return {
    masks: Array.from(
      container.querySelectorAll<HTMLElement>(".mbk-highlight-layer"),
      (mask) => ({
        hidden: mask.hidden,
        boxes: Array.from(
          mask.querySelectorAll(".mbk-highlight-outline"),
          (outline) => ({
            x: outline.getAttribute("x"),
            y: outline.getAttribute("y"),
            width: outline.getAttribute("width"),
            height: outline.getAttribute("height"),
          }),
        ),
      }),
    ),
    labels: Array.from(
      container.querySelectorAll<HTMLElement>(
        "[data-mokly-label-layer] .mbk-highlight-label",
      ),
      (label) => ({
        text: label.textContent,
        left: label.style.left,
        top: label.style.top,
      }),
    ),
  };
}

async function settleGeometry(): Promise<void> {
  await act(async () => {
    await new Promise(requestAnimationFrame);
    await flush();
  });
}
