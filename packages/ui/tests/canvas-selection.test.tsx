import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";
import { createRef } from "react";

import {
  CanvasHoverOutline,
  CanvasSelection,
  canvasSelectionBoxes,
} from "../src/canvas-selection/canvas-selection.js";
import { CanvasIcon, type CanvasIconName } from "../src/icons/canvas-icons.js";

import { assertSameElement } from "./dom-assertions.js";

/** The markup of one canvas glyph at a size, drawn on its own. */
function glyph(name: CanvasIconName, size: number): string {
  const { container, unmount } = render(<CanvasIcon name={name} size={size} />);
  const markup = container.innerHTML;
  unmount();
  return markup;
}

test("an instance's selection draws eight handles, its name and size, and its redline", () => {
  const { container, rerender } = render(
    <CanvasSelection
      border={1}
      box={{ x: 20, y: 40, width: 112, height: 30 }}
      kind="instance"
      name="Action"
      padding={10}
      size={{ width: 112, height: 30 }}
    />,
  );
  const selection = screen.getByRole("img", {
    name: "Action selected, 112 by 30",
  });
  assert.equal(selection.querySelectorAll("[data-at]").length, 8);
  assert.equal(selection.textContent, "Action112 × 3010");
  assert.equal(selection.style.getPropertyValue("--mbk-selection-x"), "20");
  assert.equal(
    container.querySelector(".mbk-canvas-selection-pad")?.getAttribute("style"),
    "--mbk-selection-border: 1; --mbk-selection-padding: 10;",
  );
  // Without a left padding there is nothing to measure.
  rerender(
    <CanvasSelection
      box={{ x: 0, y: 0, width: 40, height: 20 }}
      kind="instance"
      name="Action"
      padding={0}
      size={{ width: 40, height: 20 }}
    />,
  );
  assert.equal(container.querySelector(".mbk-canvas-selection-pad"), null);
});

test("an element's selection draws an instance's marks, with the element glyph before the element's name", () => {
  const { container } = render(
    <CanvasSelection
      border={0}
      box={{ x: 24, y: 300, width: 112, height: 30 }}
      kind="element"
      name="a.firna-view"
      padding={10}
      size={{ width: 112, height: 30 }}
    />,
  );
  const selection = screen.getByRole("img", {
    name: "a.firna-view selected, 112 by 30",
  });
  assert.equal(selection.getAttribute("data-canvas-selection"), "element");
  assert.equal(selection.querySelectorAll("[data-at]").length, 8);
  assert.equal(selection.textContent, "a.firna-view112 × 3010");
  assert.equal(selection.style.getPropertyValue("--mbk-selection-y"), "300");
  const tag = container.querySelector(".mbk-canvas-selection-name");
  assert.equal(tag?.querySelector("svg")?.outerHTML, glyph("element", 11));
  assert.equal(
    container.querySelector(".mbk-canvas-selection-pad")?.getAttribute("style"),
    "--mbk-selection-border: 0; --mbk-selection-padding: 10;",
  );
});

test("a frame's selection draws its corners and its size, and no name", () => {
  render(
    <CanvasSelection
      kind="frame"
      name="Disabled · Light"
      size={{ width: 148, height: 86 }}
    />,
  );
  const selection = screen.getByRole("img", {
    name: "Disabled · Light selected, 148 by 86",
  });
  assert.equal(selection.querySelectorAll("[data-at]").length, 4);
  assert.equal(selection.textContent, "148 × 86");
});

test("the hover outline draws its box and a name tag with the glyph of its kind, and no handle, size tag or redline", () => {
  const cases = [
    ["element", "a.firna-view", "element"],
    ["instance", "Action", "component"],
  ] as const;
  for (const [kind, name, glyphName] of cases) {
    const { container, unmount } = render(
      <CanvasHoverOutline
        box={{ x: 24, y: 300, width: 112, height: 30 }}
        kind={kind}
        name={name}
      />,
    );
    const outline = container.firstElementChild;
    assert.ok(outline instanceof HTMLElement, kind);
    // A picture of what a click there selects: it names nothing to
    // assistive technology and holds no control.
    assert.equal(outline.getAttribute("aria-hidden"), "true", kind);
    assertSameElement(outline.querySelector("a, button"), null, kind);
    assert.equal(outline.getAttribute("data-canvas-hover"), kind);
    assert.deepEqual(
      ["x", "y", "width", "height"].map((side) =>
        outline.style.getPropertyValue(`--mbk-selection-${side}`),
      ),
      ["24", "300", "112", "30"],
      kind,
    );
    assert.equal(outline.textContent, name, kind);
    assert.equal(outline.querySelectorAll("[data-at]").length, 0, kind);
    // The tag is the outline's one part, and it follows the canvas's rule
    // for fixed-size tags.
    assert.equal(outline.children.length, 1, kind);
    const tag = outline.children[0];
    assert.ok(tag, kind);
    assert.equal(tag.classList.contains("mbk-canvas-tag"), true, kind);
    assert.equal(tag.querySelector("svg")?.outerHTML, glyph(glyphName, 11));
    unmount();
  }
});

test("the selection's reader gives the boxes of its outline and its handles, and none of a tag that the canvas hides", () => {
  const selection = createRef<HTMLDivElement>();
  render(
    <CanvasSelection
      box={{ x: 0, y: 0, width: 120, height: 26 }}
      kind="instance"
      name="Action"
      ref={selection}
      size={{ width: 120, height: 26 }}
    />,
  );
  assert.ok(selection.current);
  const box = (top: number) => () =>
    ({ top, bottom: top + 8, height: 8, width: 8 }) as DOMRect;
  selection.current.getBoundingClientRect = () =>
    ({ top: 200, bottom: 250, height: 50, width: 120 }) as DOMRect;
  // The handles show; the tags, which the canvas hides below 60% zoom, have
  // no box, as happy-dom gives each element by default.
  const handles = selection.current.querySelectorAll<HTMLElement>(
    ".mbk-canvas-selection-handle",
  );
  handles.forEach((handle, index) => {
    handle.getBoundingClientRect = box(196 + index);
  });
  assert.deepEqual(
    canvasSelectionBoxes(selection.current).map(({ top }) => top),
    [200, 196, 197, 198, 199, 200, 201, 202, 203],
  );
});
