import assert from "node:assert/strict";
import { test } from "node:test";

import { act, within } from "@testing-library/react";

import { FrameError } from "@mokly/frame/internal";

import { flush } from "./data_fakes.js";
import { elementHost, visibleBox } from "./frame_element_host_fixture.js";
import { elementMount } from "./frame_elements_fixture.js";

test("element highlight is atomic, replaces an instance highlight, and leaves pointer events unrestricted", async (t) => {
  const calls: string[] = [];
  const mounted = elementMount();
  mounted.listInstanceBoundaries = async () => [
    { key: host.instance.key, ranges: [{ id: "r-0", boxes: [visibleBox] }] },
  ];
  mounted.listElementBoundaries = async (numbers) =>
    numbers.map((element) => ({ element, boxes: [visibleBox] }));
  mounted.highlight = async (_keys, mode) => {
    calls.push(mode);
  };
  const host = await elementHost(t, { mounted });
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
      handle.highlightElements([host.element, { ...host.element, element: 1 }]),
      { code: "missing-instance" },
    );
  });
  assert.ok(label("Action · action"));
  await act(() => handle.highlightElements([host.element, host.element]));
  assert.equal(label("Action · action"), null);
  assert.ok(label("main.action"));
  assert.deepEqual(calls, ["highlight", "off"]);
  await act(() => handle.highlightInstances([]));
  assert.equal(label("main.action"), null);
  await act(() => handle.highlightInstance(host.instance));
  await act(() => handle.highlightElements([]));
  assert.equal(label("Action · action"), null);
});

test("a rejected element highlight keeps the prior masks and labels", async (t) => {
  const mounted = elementMount();
  mounted.listElementBoundaries = async (numbers) =>
    numbers.map((element) => ({ element, boxes: [visibleBox] }));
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
