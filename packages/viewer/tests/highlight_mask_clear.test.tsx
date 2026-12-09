import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, render } from "@testing-library/react";

import { CanvasSelection } from "@mokly/ui/canvas-selection";

import { frameInspectionMask } from "../src/shell/frame_inspection_mask.js";
import { ShellFrameRegistry } from "../src/shell/frame_registry.js";
import { ShellRootProvider, useShellRoot } from "../src/shell/root_context.js";
import { ViewerInspectionLayer } from "../src/viewer/inspection_layer.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { flush } from "./data_fakes.js";
import { adapter } from "./frame_inspection_fixture.js";
import {
  drawnFrame,
  frameSession,
  pageBoundaries,
  PRIMARY,
} from "./label_places_fixture.js";

/**
 * The first Action's name tag on the phone frame at x 100 of the viewport,
 * at 100%: 26px to 6px above the Action's box at x 132, y 180.
 */
const NAME_TAG = { left: 131, top: 154, right: 201, bottom: 174 };

test("a highlight's mask leaves the selection's marks clear of its scrim, in its own pixels, and only the marks over its frame", (t) => {
  registerDom(t);
  const session = frameSession(drawnFrame(t, { left: 100, scale: 1, top: 0 }));
  const elsewhere = { left: 600, top: 154, right: 650, bottom: 174 };
  const keys = [PRIMARY];
  const shell = frameInspectionMask(
    session,
    pageBoundaries(),
    keys,
    undefined,
    [NAME_TAG, elsewhere],
  );
  // The mask covers the frame's shown part from x 100, y 0.
  assert.deepEqual(shell?.clear, [{ x: 31, y: 154, width: 70, height: 20 }]);
  // A host's layer at x 10, y 20 places the mask, which keeps its own pixels.
  const host = frameInspectionMask(
    session,
    pageBoundaries(),
    keys,
    new DOMRect(10, 20),
    [NAME_TAG],
  );
  assert.deepEqual(
    [host?.placement.left, host?.placement.top, host?.clear],
    [90, -20, [{ x: 31, y: 154, width: 70, height: 20 }]],
  );
});

/**
 * Lay out the drawn selection of the first Action, with its name tag, and
 * the host's label layer at x 10, y 20. Every other part has no box.
 */
function layout(t: TestContext): void {
  t.mock.method(
    Element.prototype,
    "getBoundingClientRect",
    function (this: Element) {
      if (this.hasAttribute("data-mokly-label-layer"))
        return new DOMRect(10, 20, 1000, 700);
      if (this.classList.contains("mbk-canvas-selection"))
        return new DOMRect(132, 180, 107, 26);
      if (this.classList.contains("mbk-canvas-selection-name"))
        return new DOMRect(131, 154, 70, 20);
      return new DOMRect();
    },
  );
}

/** The drawn canvas selection, and a host's instance highlight. */
function HostHighlight({ registry }: { registry: ShellFrameRegistry }) {
  const elements = useShellRoot()?.elements;
  return (
    <>
      <CanvasSelection
        box={{ x: 32, y: 180, width: 107, height: 26 }}
        kind="instance"
        name="Action"
        ref={elements?.selection}
        size={{ width: 107, height: 26 }}
      />
      <ViewerInspectionLayer
        model={{ components: [] }}
        onError={() => undefined}
        onSelect={() => undefined}
        onUnavailable={() => undefined}
        presentation={{
          kind: "instances",
          instances: [
            {
              colorScheme: "light",
              key: PRIMARY,
              screenPath: "screens/welcome",
              viewport: "mobile",
            },
          ],
        }}
        registry={registry}
      />
    </>
  );
}

test("a host's instance highlight leaves the name tag of the canvas selection clear of its scrim", async (t) => {
  // The view unmounts before the DOM goes, as the hooks run in this order.
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  layout(t);
  const registry = new ShellFrameRegistry(adapter);
  registry.add(frameSession(drawnFrame(t, { left: 100, scale: 1, top: 0 })));
  t.mock.method(registry.geometry, "snapshot", () => ({
    pending: false,
    cycle: 1,
    result: { kind: "ready", boundaries: pageBoundaries() },
  }));
  const view = render(
    <ShellRootProvider>
      <HostHighlight registry={registry} />
    </ShellRootProvider>,
  );
  unmount = view.unmount;
  await act(flush);
  const cutouts = [
    ...view.container.querySelectorAll(".mbk-highlight-cutout"),
  ].map((rect) =>
    ["x", "y", "width", "height"].map((name) => rect.getAttribute(name)),
  );
  // The Action's own cutout, the ring of the outline, and the name tag.
  assert.deepEqual(cutouts, [
    ["32", "180", "107", "26"],
    ["30", "178", "111", "2"],
    ["30", "206", "111", "2"],
    ["30", "180", "2", "26"],
    ["139", "180", "2", "26"],
    ["31", "154", "70", "20"],
  ]);
});
