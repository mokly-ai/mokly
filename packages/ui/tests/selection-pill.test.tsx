import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen } from "@testing-library/react";

import { CanvasIcon } from "../src/icons/canvas-icons.js";
import { SelectionPill } from "../src/selection-pill/selection-pill.js";

test("the pill names the selection's component, first prop and padding, and opens the sheet", () => {
  let opened = 0;
  render(
    <SelectionPill
      component="Action"
      onOpen={() => (opened += 1)}
      padding={10}
      prop={{ name: "label", value: '"View details"' }}
    />,
  );
  const pill = screen.getByRole("button", {
    name: 'Action label "View details" padding 10',
  });
  fireEvent.click(pill);
  assert.equal(opened, 1);
});

test("the pill of a selected element names the element with its glyph, its holder and its padding, and opens the sheet", () => {
  let opened = 0;
  const { rerender } = render(
    <SelectionPill
      holder="Action"
      kind="element"
      name="a.firna-view"
      onOpen={() => (opened += 1)}
      padding={10}
    />,
  );
  const pill = screen.getByRole("button", {
    name: "a.firna-view in Action padding 10",
  });
  const element = render(<CanvasIcon name="element" size={12} />).container;
  assert.equal(pill.querySelector("svg")?.outerHTML, element.innerHTML);
  fireEvent.click(pill);
  assert.equal(opened, 1);
  // Slot content names its holding component, and a padding of 0 still reads.
  rerender(
    <SelectionPill
      holder="Toolbar"
      kind="element"
      name="p"
      onOpen={() => undefined}
      padding={0}
    />,
  );
  assert.equal(pill.textContent, "p in Toolbar padding 0");
  // An element without a box model has no padding to give.
  rerender(
    <SelectionPill
      holder="Welcome"
      kind="element"
      name="main.example-welcome"
      onOpen={() => undefined}
    />,
  );
  assert.equal(pill.textContent, "main.example-welcome in Welcome");
});
