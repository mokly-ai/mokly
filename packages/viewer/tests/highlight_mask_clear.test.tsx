import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, render } from "@testing-library/react";
import { useState, type ReactNode } from "react";

import {
  CanvasSelection,
  type CanvasSelectionBox,
} from "@mokly/ui/canvas-selection";

import { frameInspectionMask } from "../src/shell/frame_inspection_mask.js";
import {
  ShellFrameRegistry,
  type ShellFrameSession,
} from "../src/shell/frame_registry.js";
import { ShellRootProvider, useShellRoot } from "../src/shell/root_context.js";
import {
  ViewerInspectionLayer,
  type ViewerInspectionPresentation,
} from "../src/viewer/inspection_layer.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { flush } from "./data_fakes.js";
import { adapter } from "./frame_inspection_fixture.js";
import {
  drawnFrame,
  frameSession,
  PAGE,
  pageBoundaries,
  PRIMARY,
} from "./label_places_fixture.js";
import { elementMap } from "./layers_fixture.js";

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

/** The first and the second Action's boxes in the frame's document. */
const FIRST: CanvasSelectionBox = { x: 32, y: 180, width: 107, height: 26 };
const SECOND: CanvasSelectionBox = { x: 32, y: 212, width: 107, height: 26 };

/**
 * The cutouts of the host's mask, in the mask's pixels, which are the
 * document's, because the frame stands at x 100, y 0 at 100%: the first
 * Action that the host highlights, then the ring of the selection's outline
 * and its name tag, at the first Action and moved to the second.
 */
const HIGHLIGHTED = ["32", "180", "107", "26"];
const AT_FIRST = [
  ["30", "178", "111", "2"],
  ["30", "206", "111", "2"],
  ["30", "180", "2", "26"],
  ["139", "180", "2", "26"],
  ["31", "154", "70", "20"],
];
const AT_SECOND = [
  ["30", "210", "111", "2"],
  ["30", "238", "111", "2"],
  ["30", "212", "2", "26"],
  ["139", "212", "2", "26"],
  ["31", "186", "70", "20"],
];

/**
 * Lay out the host's label layer at x 10, y 20, and the drawn selection at
 * the box that it holds, with its name tag 26px to 6px above it. Every other
 * part has no box.
 */
function layout(t: TestContext): void {
  t.mock.method(
    Element.prototype,
    "getBoundingClientRect",
    function (this: Element) {
      if (this.hasAttribute("data-mokly-label-layer"))
        return new DOMRect(10, 20, 1000, 700);
      const selection = this.closest(".mbk-canvas-selection");
      if (!(selection instanceof HTMLElement)) return new DOMRect();
      const read = (name: string) =>
        Number(selection.style.getPropertyValue(`--mbk-selection-${name}`));
      const left = 100 + read("x");
      const top = read("y");
      if (this === selection)
        return new DOMRect(left, top, read("width"), read("height"));
      if (this.classList.contains("mbk-canvas-selection-name"))
        return new DOMRect(left - 1, top - 26, 70, 20);
      return new DOMRect();
    },
  );
}

/** The move of the selection, which the test calls. */
interface Moves {
  move?: (box: CanvasSelectionBox) => void;
}

/** The canvas selection, which moves in a render of its own. */
function Selection({ moves }: { moves: Moves }) {
  const elements = useShellRoot()?.elements;
  const [box, setBox] = useState(FIRST);
  moves.move = setBox;
  return (
    <CanvasSelection
      box={box}
      kind="instance"
      name="Action"
      ref={elements?.selection}
      size={{ width: box.width, height: box.height }}
    />
  );
}

/** The shell's page, which the watch of a host's layer observes. */
function Root({ children }: { children: ReactNode }) {
  const root = useShellRoot();
  return <div ref={root?.ref}>{children}</div>;
}

/**
 * Render a host's layer beside the canvas selection at the first Action,
 * move the selection to the second Action in a render of the selection
 * alone, and expect the mask's cutouts at the new place after one
 * animation frame.
 */
async function expectHostScrimFollows(
  t: TestContext,
  presentation: (session: ShellFrameSession) => ViewerInspectionPresentation,
  measure: (registry: ShellFrameRegistry) => void,
) {
  // The view unmounts before the DOM goes, as the hooks run in this order.
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  layout(t);
  const registry = new ShellFrameRegistry(adapter);
  measure(registry);
  const session = frameSession(drawnFrame(t, { left: 100, scale: 1, top: 0 }));
  registry.add(session);
  const moves: Moves = {};
  const view = render(
    <ShellRootProvider>
      <Root>
        <Selection moves={moves} />
        <ViewerInspectionLayer
          model={{ components: [] }}
          onError={() => undefined}
          onSelect={() => undefined}
          onUnavailable={() => undefined}
          presentation={presentation(session)}
          registry={registry}
        />
      </Root>
    </ShellRootProvider>,
  );
  unmount = view.unmount;
  await act(flush);
  const cutouts = () =>
    [...view.container.querySelectorAll(".mbk-highlight-cutout")].map((rect) =>
      ["x", "y", "width", "height"].map((name) => rect.getAttribute(name)),
    );
  assert.deepEqual(cutouts(), [HIGHLIGHTED, ...AT_FIRST]);
  act(() => moves.move?.(SECOND));
  // The page's change reaches the watch in a microtask, and the watch reads
  // the selection again at the next animation frame.
  await act(async () => {
    await Promise.resolve();
    await new Promise(requestAnimationFrame);
  });
  await act(flush);
  assert.deepEqual(cutouts(), [HIGHLIGHTED, ...AT_SECOND]);
}

test("a host's instance highlight follows a move of the canvas selection that renders apart from it, and keeps its marks clear of the scrim", async (t) => {
  await expectHostScrimFollows(
    t,
    () => ({
      kind: "instances",
      instances: [
        {
          colorScheme: "light",
          key: PRIMARY,
          screenPath: "screens/welcome",
          viewport: "mobile",
        },
      ],
    }),
    (registry) => {
      t.mock.method(registry.geometry, "snapshot", () => ({
        pending: false,
        cycle: 1,
        result: { kind: "ready", boundaries: pageBoundaries() },
      }));
    },
  );
});

test("a host's element highlight follows a move of the canvas selection that renders apart from it, and keeps its marks clear of the scrim", async (t) => {
  await expectHostScrimFollows(
    t,
    (session) => ({
      kind: "elements",
      elements: [],
      frames: [
        {
          session,
          numbers: new Set([0]),
          map: elementMap(PAGE.ranges, [["span.label", null, 2]]),
          boundaries: [{ element: 0, boxes: [FIRST] }],
        },
      ],
    }),
    (registry) => {
      // The highlight's own boundaries place its mask, as before a
      // measurement.
      t.mock.method(registry.elementGeometry, "snapshot", () => ({
        pending: false,
        cycle: 1,
        result: { kind: "unavailable" },
      }));
    },
  );
});
