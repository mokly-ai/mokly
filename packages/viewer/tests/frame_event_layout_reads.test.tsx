/**
 * The layout that the viewer reads for one event of a frame. A hover and a
 * canvas scroll arrive at the frame rate, so the visibility check of an
 * event reads only the frame that sent it, and an event that needs no check
 * reads none.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act } from "@testing-library/react";

import type { FrameEvent } from "@mokly/frame";

import { elementHost } from "./frame_element_host_fixture.js";

/** The frames whose rectangles the viewer reads while `run` runs. */
function layoutReads(t: TestContext, run: () => void): string[] {
  const read: string[] = [];
  const rects = HTMLIFrameElement.prototype.getClientRects;
  const spy = t.mock.method(
    HTMLIFrameElement.prototype,
    "getClientRects",
    function (this: HTMLIFrameElement) {
      const axis = this.dataset["workspaceFrame"];
      if (axis !== undefined) read.push(axis);
      return rects.call(this);
    },
  );
  run();
  spy.mock.restore();
  return read;
}

test("a hover, a click, and a link read the layout of their own frame alone, and an event without a check reads none", async (t) => {
  const host = await elementHost(t, { viewport: "both" });
  host.update(undefined, true);
  const { key } = host.instance;
  const reads = (event: FrameEvent) => layoutReads(t, () => host.emit(event));
  assert.deepEqual(
    {
      hover: reads({ type: "hover", key, boxes: [] }),
      leave: reads({ type: "hover", key: null, boxes: [] }),
      click: reads({ type: "click", key, boxes: [] }),
      link: reads({ type: "external-link", url: "https://example.com/" }),
      geometry: reads({ type: "geometry" }),
      layers: reads({ type: "layers" }),
    },
    {
      hover: ["desktop"],
      leave: ["desktop"],
      click: ["desktop"],
      link: ["desktop"],
      geometry: [],
      layers: [],
    },
  );
  assert.deepEqual(
    host.hovered.map(({ instance }) => instance?.key),
    [key, undefined],
  );
});

test("a hover in a frame that the canvas hides reaches no host", async (t) => {
  const host = await elementHost(t, { viewport: "both" });
  host.update(undefined, true);
  act(() => host.handle().select({ viewport: "desktop" }));
  const hover = { type: "hover", key: null, boxes: [] } as const;
  host.emit(hover, "mobile");
  assert.equal(host.hovered.length, 0);
  host.emit(hover, "desktop");
  assert.equal(host.hovered.length, 1);
});
