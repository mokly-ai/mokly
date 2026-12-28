/**
 * A host's inspection layer beside the canvas selection and the hover
 * outline, which each move in a render of their own, as the canvas renders
 * apart from a host's layer. The phone frame of Welcome stands at x 100 of the viewport at 100%,
 * so the frame's document pixels are the viewport's, shifted by 100 on x. The
 * host's label layer stands at x 10, y 20. The selection stands at the box
 * that it holds, with its name tag 26px to 6px above it, and so does the
 * hover outline while the test hovers one. Each label draws 90
 * by 19 pixels, wider than the guess of a label that has not drawn, so a
 * layer that measures its labels places them and hides them under the name
 * tag at that size. Every other part has no box.
 */

import type { TestContext } from "node:test";

import { act, render } from "@testing-library/react";
import { useState, type ReactNode } from "react";

import {
  CanvasHoverOutline,
  CanvasSelection,
  type CanvasSelectionBox,
} from "@mokly/ui/canvas-selection";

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
import { elementLayers, pageLayers } from "./layers_fixture.js";

/** The first and the second Action's boxes in the frame's document. */
export const FIRST: CanvasSelectionBox = {
  x: 32,
  y: 180,
  width: 107,
  height: 26,
};
export const SECOND: CanvasSelectionBox = {
  x: 32,
  y: 212,
  width: 107,
  height: 26,
};

/** A host's highlight: what it presents, and how the registry measures it. */
export interface HostHighlight {
  presentation(session: ShellFrameSession): ViewerInspectionPresentation;
  measure(t: TestContext, registry: ShellFrameRegistry): void;
}

/** The host's highlight of the first Action, measured at its box. */
export const INSTANCE_HIGHLIGHT: HostHighlight = {
  presentation: () => ({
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
  measure: (t, registry) => {
    t.mock.method(registry.geometry, "snapshot", () => ({
      pending: false,
      cycle: 1,
      result: { kind: "ready", boundaries: pageBoundaries() },
    }));
  },
};

/**
 * The host's highlight of the element `span.label`, with the session id 1,
 * at the first Action's box. The highlight's own boundaries place it, as
 * before a measurement.
 */
export const ELEMENT_HIGHLIGHT: HostHighlight = {
  presentation: (session) => ({
    kind: "elements",
    elements: [],
    frames: [
      {
        session,
        elements: new Set([1]),
        layers: pageLayers(
          PAGE,
          elementLayers(PAGE.ranges, [["span.label", null, 2]]),
        ),
        boundaries: [{ element: 1, boxes: [FIRST] }],
      },
    ],
  }),
  measure: (t, registry) => {
    t.mock.method(registry.elementGeometry, "snapshot", () => ({
      pending: false,
      cycle: 1,
      result: { kind: "unavailable" },
    }));
  },
};

/** Lay out the label layer and the drawn marks, as the header says. */
function layout(t: TestContext): void {
  t.mock.method(
    Element.prototype,
    "getBoundingClientRect",
    function (this: Element) {
      if (this.hasAttribute("data-mokly-label-layer"))
        return new DOMRect(10, 20, 1000, 700);
      if (this.classList.contains("mbk-highlight-label"))
        return new DOMRect(0, 0, 90, 19);
      const outline = this.closest(".mbk-canvas-selection, .mbk-canvas-hover");
      if (!(outline instanceof HTMLElement)) return new DOMRect();
      const read = (name: string) =>
        Number(outline.style.getPropertyValue(`--mbk-selection-${name}`));
      const left = 100 + read("x");
      const top = read("y");
      if (this === outline)
        return new DOMRect(left, top, read("width"), read("height"));
      if (this.matches(".mbk-canvas-selection-name, .mbk-canvas-hover-name"))
        return new DOMRect(left - 1, top - 26, 70, 20);
      return new DOMRect();
    },
  );
}

/** The moves of the selection and of the hover, which the test calls. */
interface Moves {
  hover?: (box: CanvasSelectionBox | undefined) => void;
  move?: (box: CanvasSelectionBox) => void;
}

/** The canvas selection, which moves in a render of its own. */
function Selection({
  moves,
  start,
}: {
  moves: Moves;
  start: CanvasSelectionBox;
}) {
  const elements = useShellRoot()?.elements;
  const [box, setBox] = useState(start);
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

/** The hover outline, which shows and goes in a render of its own. */
function Hover({ moves }: { moves: Moves }) {
  const elements = useShellRoot()?.elements;
  const [box, setBox] = useState<CanvasSelectionBox>();
  moves.hover = setBox;
  return box ? (
    <CanvasHoverOutline
      box={box}
      kind="instance"
      name="Action"
      ref={elements?.hoverOutline}
    />
  ) : null;
}

/** The shell's page, which the watch of a host's layer observes. */
export function Root({ children }: { children: ReactNode }) {
  const root = useShellRoot();
  return <div ref={root?.ref}>{children}</div>;
}

/**
 * Render a host's layer with the highlight beside the canvas selection at
 * `start`, the first Action unless the test gives another box. The Action's
 * component is titled Action.
 */
export async function renderHostHighlight(
  t: TestContext,
  highlight: HostHighlight,
  start: CanvasSelectionBox = FIRST,
) {
  // The view unmounts before the DOM goes, as the hooks run in this order.
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  layout(t);
  const registry = new ShellFrameRegistry(adapter);
  highlight.measure(t, registry);
  const session = frameSession(drawnFrame(t, { left: 100, scale: 1, top: 0 }));
  registry.add(session);
  const moves: Moves = {};
  const view = render(
    <ShellRootProvider>
      <Root>
        <Selection moves={moves} start={start} />
        <Hover moves={moves} />
        <ViewerInspectionLayer
          model={{
            components: [{ path: "components/action", title: "Action" }],
          }}
          onError={() => undefined}
          onSelect={() => undefined}
          onRelisted={() => undefined}
          onUnavailable={() => undefined}
          presentation={highlight.presentation(session)}
          registry={registry}
        />
      </Root>
    </ShellRootProvider>,
  );
  unmount = view.unmount;
  await act(flush);
  // The page's change reaches the watch in a microtask, and the watch reads
  // the drawn marks again at the next animation frame.
  const readAgain = async () => {
    await act(async () => {
      await Promise.resolve();
      await new Promise(requestAnimationFrame);
    });
    await act(flush);
  };
  return {
    container: view.container,
    /**
     * Show the hover outline at the box, or end it without one, in a render
     * of the outline alone, and let the host's layer read the page again.
     */
    hover: async (box: CanvasSelectionBox | undefined) => {
      act(() => moves.hover?.(box));
      await readAgain();
    },
    /**
     * Move the selection to the box in a render of the selection alone, and
     * let the host's layer read the page again.
     */
    moveSelection: async (box: CanvasSelectionBox) => {
      act(() => moves.move?.(box));
      await readAgain();
    },
  };
}
