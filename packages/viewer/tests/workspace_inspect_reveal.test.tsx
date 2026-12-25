/**
 * The request to show the selection in Inspect's Selection section: a
 * request that arrives while Inspect hides waits, and Inspect scrolls
 * Selection to the top of its scroller once, when it next shows.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { render } from "@testing-library/react";

import { WorkspaceInspect } from "../src/shell/workspace_inspect.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { layersInput } from "./layers_input_fixture.js";

/**
 * Inspect inside a scroller and its tab's body, which hides while another tab
 * is selected, with the request count and the shown flag.
 */
function inspect(reveal: number, shown: boolean) {
  return (
    <div data-scroller="" hidden={!shown} style={{ overflowY: "auto" }}>
      <WorkspaceInspect
        model={{
          layers: layersInput(undefined),
          props: null,
          reveal,
          selection: { kind: "none" },
          shown,
        }}
      />
    </div>
  );
}

test("a request waits while Inspect hides, scrolls Selection once when Inspect shows, and a new request scrolls again", (t) => {
  registerDom(t);
  // The scroller's top stands at y 100 and Selection's at y 300, so each
  // scroll to Selection moves the scroller's offset by 200.
  t.mock.method(
    Element.prototype,
    "getBoundingClientRect",
    function (this: Element) {
      const top = this.hasAttribute("data-scroller") ? 100 : 300;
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
  const view = render(inspect(0, true));
  const scroller =
    view.container.querySelector<HTMLElement>("[data-scroller]")!;
  // Each write of the scroller's offset, which a scroll to Selection makes.
  const writes: number[] = [];
  let offset = 0;
  Object.defineProperty(scroller, "scrollTop", {
    get: () => offset,
    set: (value: number) => {
      offset = value;
      writes.push(value);
    },
  });
  const steps: [string, number, boolean, number][] = [
    ["a request while Inspect hides", 1, false, 0],
    ["Inspect shows", 1, true, 1],
    ["Inspect hides", 1, false, 1],
    ["Inspect shows again", 1, true, 1],
    ["a new request while Inspect shows", 2, true, 2],
  ];
  for (const [step, reveal, shown, scrolls] of steps) {
    view.rerender(inspect(reveal, shown));
    assert.equal(writes.length, scrolls, step);
  }
  view.unmount();
});
