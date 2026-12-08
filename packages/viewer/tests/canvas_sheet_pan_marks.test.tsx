import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { render } from "@testing-library/react";
import { createRef } from "react";

import { CanvasSelection } from "@mokly/ui/canvas-selection";
import { HighlightLabel, LabelLayer } from "@mokly/ui/highlight-label";

import type { CanvasSelected } from "../src/shell/canvas_selection.js";
import { measureSheetPan } from "../src/shell/canvas_sheet_pan.js";

import { registerDom } from "./canvas_frame_fixture.js";

/**
 * The boxes that the drawn parts give: the selected instance spans y 200 to
 * 250, the label of the outermost Toolbar y 330 to 349, below it, and the
 * label of the outermost Navigation y 150 to 169, above it. Each other part,
 * such as a handle or a tag, has no box.
 */
const BOXES: Record<string, { top: number; bottom: number }> = {
  bar: { top: 48, bottom: 100 },
  panel: { top: 334.5, bottom: 844 },
  selection: { top: 200, bottom: 250 },
  navigation: { top: 150, bottom: 169 },
  toolbar: { top: 330, bottom: 349 },
};

/** The drawn selection, and the highlight layer that labels one depth. */
function drawn(t: TestContext) {
  registerDom(t);
  t.mock.method(
    Element.prototype,
    "getBoundingClientRect",
    function (this: Element) {
      const part =
        this.getAttribute("data-part") ??
        (this.getAttribute("role") === "img" ? "selection" : null) ??
        this.getAttribute("data-instance-key");
      const box = part === null ? undefined : BOXES[part];
      const top = box?.top ?? 0;
      const height = box ? box.bottom - box.top : 0;
      return { top, bottom: top + height, height, width: box ? 390 : 0 };
    },
  );
  const bar = createRef<HTMLDivElement>();
  const panel = createRef<HTMLElement>();
  const selection = createRef<HTMLDivElement>();
  const layer = createRef<HTMLDivElement>();
  const view = render(
    <>
      <div data-part="bar" ref={bar} />
      <section data-part="panel" ref={panel} />
      <CanvasSelection
        box={{ x: 0, y: 0, width: 120, height: 26 }}
        kind="instance"
        name="Action"
        ref={selection}
        size={{ width: 120, height: 26 }}
      />
      <LabelLayer ref={layer}>
        <HighlightLabel
          instanceKey="navigation"
          left={0}
          text="Navigation · main"
          top={0}
        />
        <HighlightLabel
          instanceKey="toolbar"
          left={0}
          text="Toolbar · main"
          top={0}
        />
      </LabelLayer>
    </>,
  );
  // The sheet's top at its compact height is its own top here.
  Object.defineProperty(panel.current, "offsetParent", { value: null });
  const marks = (selected: CanvasSelected) =>
    measureSheetPan(
      {
        entryBar: bar.current,
        labelLayer: layer.current,
        panel: panel.current,
        selectedFrameLabel: null,
        selection: selection.current,
      },
      selected,
    )?.marks;
  return { marks, unmount: () => view.unmount() };
}

test("an outermost selection counts the highlight labels, which the layer draws at its depth", (t) => {
  const { marks, unmount } = drawn(t);
  try {
    // The labels widen the marks; the selection's own top stays the anchor.
    assert.deepEqual(
      marks({ kind: "instance", frame: "f", key: "toolbar", copy: undefined }),
      { anchor: 200, bottom: 349, top: 150 },
    );
  } finally {
    unmount();
  }
});

test("a nested selection counts no highlight label of the outermost depth", (t) => {
  const { marks, unmount } = drawn(t);
  try {
    assert.deepEqual(
      marks({ kind: "instance", frame: "f", key: "action", copy: undefined }),
      { anchor: 200, bottom: 250, top: 200 },
    );
  } finally {
    unmount();
  }
});
