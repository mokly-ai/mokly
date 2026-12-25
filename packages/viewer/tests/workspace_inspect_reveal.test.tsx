/**
 * The request to show the selection in Inspect's Selection section: a
 * request that arrives while Inspect hides waits, and Inspect scrolls
 * Selection to the top of its scroller once, when it next shows.
 */

import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { render } from "@testing-library/react";

import type { InspectSelectionState } from "@mokly/ui/inspect-selection";

import { WorkspaceInspect } from "../src/shell/workspace_inspect.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { layersInput } from "./layers_input_fixture.js";

/**
 * Inspect in the panel's scroller, which hides as its tab's body does while
 * another tab is selected, with the request count and the shown flag.
 */
function inspect(
  reveal: number,
  shown: boolean,
  selection: InspectSelectionState = { kind: "none" },
) {
  return (
    <div data-panel="" hidden={!shown} style={{ overflowY: "auto" }}>
      <WorkspaceInspect
        model={{
          layers: layersInput(undefined),
          props: null,
          reveal,
          selection,
          shown,
        }}
      />
    </div>
  );
}

/** A selected frame. */
const FRAME: InspectSelectionState = {
  kind: "frame",
  entry: { kind: "screen", title: "Welcome" },
  frame: "Mobile · Light",
};

/** The details, which scroll apart from the Layers tree. */
const DETAILS = ".mbk-inspect-details";

/** Record each write of an element's scroll offset. */
function recordScrolls(element: Element): number[] {
  const writes: number[] = [];
  let offset = 0;
  Object.defineProperty(element, "scrollTop", {
    get: () => offset,
    set: (value: number) => {
      offset = value;
      writes.push(value);
    },
  });
  return writes;
}

/**
 * Observe sizes, which happy-dom does not do. The returned function reports
 * each observed element, as the browser does before it paints.
 */
function observeSizes(t: TestContext): () => void {
  const observing = new Set<() => void>();
  const saved = globalThis.ResizeObserver;
  t.after(() => {
    globalThis.ResizeObserver = saved;
  });
  globalThis.ResizeObserver = class implements ResizeObserver {
    private readonly run: () => void;
    constructor(callback: ResizeObserverCallback) {
      this.run = () => callback([], this);
    }
    observe() {
      observing.add(this.run);
    }
    unobserve() {}
    disconnect() {
      observing.delete(this.run);
    }
  };
  return () => {
    for (const run of [...observing]) run();
  };
}

test("a request waits while Inspect hides, scrolls Selection once when Inspect shows, and a new request scrolls again", (t) => {
  registerDom(t);
  // The top of the details' scroller stands at y 100 and Selection's at y 300, so each
  // scroll to Selection moves the scroller's offset by 200.
  t.mock.method(
    Element.prototype,
    "getBoundingClientRect",
    function (this: Element) {
      const top = this.matches(DETAILS) ? 100 : 300;
      return { top, bottom: top + 50, left: 0, right: 100, height: 50 };
    },
  );
  // Only an element that shows has a box, and so a height.
  t.mock.getter(
    HTMLElement.prototype,
    "clientHeight",
    function (this: HTMLElement) {
      return this.closest("[hidden]") ? 0 : 50;
    },
  );
  const reportSizes = observeSizes(t);
  const view = render(inspect(0, true));
  // Each write of a scroller's offset, which a scroll to Selection makes.
  const writes = recordScrolls(view.container.querySelector(DETAILS)!);
  const panelWrites = recordScrolls(
    view.container.querySelector("[data-panel]")!,
  );
  const steps: [string, number, boolean, number, InspectSelectionState?][] = [
    ["a request while Inspect hides", 1, false, 0],
    ["Inspect shows", 1, true, 1],
    ["Inspect hides", 1, false, 1],
    ["Inspect shows again", 1, true, 1],
    ["a new request while Inspect shows", 2, true, 2],
    ["another request while Inspect hides", 3, false, 2],
    ["Inspect shows in the render of a later request", 4, true, 3],
    ["a request for a frame while Inspect hides", 5, false, 3, FRAME],
    ["the frame's details go while they load again", 5, false, 3],
    ["Inspect shows with the frame's details", 5, true, 4, FRAME],
  ];
  for (const [step, reveal, shown, scrolls, selection] of steps) {
    view.rerender(inspect(reveal, shown, selection));
    reportSizes();
    assert.equal(writes.length, scrolls, step);
  }
  assert.deepEqual(writes, [200, 400, 600, 800]);
  assert.deepEqual(panelWrites, []);
  view.unmount();
});
