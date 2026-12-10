import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { render } from "@testing-library/react";
import { createRef, useRef } from "react";

import {
  CanvasHoverOutline,
  CanvasSelection,
} from "@mokly/ui/canvas-selection";
import { HighlightLabel, LabelLayer } from "@mokly/ui/highlight-label";

import type { Area, LabelSize } from "../src/shell/highlight_label_places.js";
import {
  nameTagArea,
  useLabelMeasures,
} from "../src/shell/use_label_measures.js";

import { registerDom } from "./canvas_frame_fixture.js";

const BOX = { x: 0, y: 0, width: 107, height: 26 };
const SIZE = { width: 107, height: 26 };

/** The selection's name tag in the layer, whose corner stands at x 10, y 20. */
const NAME_TAG: Area = { left: 89, top: 154, right: 159, bottom: 174 };

/**
 * Lay out the parts: the label layer's corner at x 10, y 20; the selected
 * box at x 100, y 200; its name tag 26px to 6px above it, with its glyph;
 * its handles on its edges; its size tag below it; the hover outline's name
 * tag higher up; and each label 96px wide and 24px high, taller than the
 * package's stylesheet draws it.
 */
function layout(t: TestContext): void {
  t.mock.method(
    Element.prototype,
    "getBoundingClientRect",
    function (this: Element) {
      const is = (name: string) => this.classList.contains(name);
      if (this.hasAttribute("data-mokly-label-layer"))
        return new DOMRect(10, 20, 1000, 700);
      if (is("mbk-canvas-selection")) return new DOMRect(100, 200, 107, 26);
      if (is("mbk-canvas-selection-name")) return new DOMRect(99, 174, 70, 20);
      if (this.closest(".mbk-canvas-selection-name"))
        return new DOMRect(105, 178, 11, 11);
      if (is("mbk-canvas-selection-handle")) return new DOMRect(96, 196, 8, 8);
      if (is("mbk-canvas-selection-size")) return new DOMRect(130, 234, 60, 20);
      if (is("mbk-canvas-hover-name")) return new DOMRect(99, 150, 60, 20);
      if (is("mbk-highlight-label")) return new DOMRect(0, 0, 96, 24);
      return new DOMRect();
    },
  );
}

test("the selection's name tag stands in the layer's pixels, and the hover outline's name tag is no selection's name tag", (t) => {
  registerDom(t);
  layout(t);
  const selection = createRef<HTMLDivElement>();
  const layer = createRef<HTMLDivElement>();
  render(
    <>
      <CanvasSelection
        box={BOX}
        kind="element"
        name="span.label"
        ref={selection}
        size={SIZE}
      />
      <CanvasHoverOutline box={BOX} kind="instance" name="Action" />
      <LabelLayer ref={layer} />
    </>,
  );
  assert.deepEqual(nameTagArea(selection.current, layer.current), NAME_TAG);
});

test("a label's drawn size and a name tag drawn in the same commit reach the labels in one more render before the page paints", (t) => {
  registerDom(t);
  layout(t);
  const seen: { nameTag: Area | undefined; size: LabelSize }[] = [];
  function Probe() {
    const layer = useRef<HTMLDivElement>(null);
    const selection = useRef<HTMLDivElement>(null);
    const measures = useLabelMeasures({ layer, selection });
    seen.push({
      nameTag: measures.nameTag,
      size: measures.size("Action · primary"),
    });
    measures.record([{ id: "a", text: "Action · primary" }]);
    return (
      <>
        <CanvasSelection
          box={BOX}
          kind="instance"
          name="Action"
          ref={selection}
          size={SIZE}
        />
        <LabelLayer ref={layer}>
          <HighlightLabel
            labelKey="a"
            left={0}
            onSelect={() => undefined}
            text="Action · primary"
            top={0}
          />
        </LabelLayer>
      </>
    );
  }
  const view = render(<Probe />);
  view.rerender(<Probe />);
  assert.deepEqual(seen, [
    // The first render guesses the size of a label and sees no name tag yet.
    { nameTag: undefined, size: { width: 14, height: 19 } },
    // Its commit drew both, so one more render reads them.
    { nameTag: NAME_TAG, size: { width: 96, height: 24 } },
    // A later render reads the drawn page as it is, and asks for no more.
    { nameTag: NAME_TAG, size: { width: 96, height: 24 } },
  ]);
});
