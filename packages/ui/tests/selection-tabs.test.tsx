import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";

import {
  InspectSelection,
  type InspectSelectionState,
  type SelectionTab,
} from "../src/inspect-selection/inspect-selection.js";

const FRAME = {
  kind: "frame",
  entry: { kind: "screen", title: "Welcome" },
  frame: "Desktop · Light",
} as const satisfies InspectSelectionState;
const INSTANCE = {
  kind: "instance",
  component: { title: "Action" },
  frame: "Desktop · Light",
  props: [],
} as const satisfies InspectSelectionState;
const ELEMENT = {
  kind: "element",
  classes: [],
  frame: "Desktop · Light",
  holder: { kind: "entry", title: "Welcome" },
  tag: "main",
} as const satisfies InspectSelectionState;

/**
 * The section as a host holds it, which keeps the chosen tab. The host gives
 * the form of a frame, and not one of an instance, whose props are then a list.
 */
function Host({ selection }: { selection: InspectSelectionState }) {
  const [tab, setTab] = useState<SelectionTab>("detail");
  return (
    <InspectSelection
      {...(selection.kind === "frame" && {
        props: <input aria-label="Empty workspace" />,
      })}
      onTab={setTab}
      selection={selection}
      tab={tab}
    />
  );
}

const tab = (name: string) => screen.getByRole("tab", { name });

/** The name of the one tab body that shows. */
const shownBody = () =>
  screen.getByRole("tabpanel").getAttribute("data-selection-tab");

test("a press and the arrow keys change the tab, and the hidden body keeps its form", () => {
  render(<Host selection={FRAME} />);
  assert.equal(shownBody(), "detail");
  const field = screen.getByLabelText<HTMLInputElement>("Empty workspace");
  fireEvent.click(tab("Props"));
  assert.equal(shownBody(), "props");
  assert.equal(tab("Props").getAttribute("aria-selected"), "true");
  field.value = "kept";
  fireEvent.keyDown(tab("Props"), { key: "ArrowRight" });
  assert.equal(shownBody(), "detail");
  assert.equal(document.activeElement === tab("Detail"), true);
  fireEvent.keyDown(tab("Detail"), { key: "End" });
  assert.equal(shownBody(), "props");
  assert.equal(
    screen.getByLabelText<HTMLInputElement>("Empty workspace").value,
    "kept",
  );
});

test("the chosen tab stays from one selection to the next, and an element, which has no props, shows Detail with Props off", () => {
  const { rerender } = render(<Host selection={FRAME} />);
  fireEvent.click(tab("Props"));
  rerender(<Host selection={INSTANCE} />);
  assert.equal(shownBody(), "props");
  assert.equal(screen.getByRole("tabpanel").textContent, "No props supplied.");
  rerender(<Host selection={ELEMENT} />);
  assert.equal(shownBody(), "detail");
  assert.equal(tab("Props").hasAttribute("disabled"), true);
  // The keys pass the tab that is off.
  fireEvent.keyDown(tab("Detail"), { key: "ArrowRight" });
  assert.equal(shownBody(), "detail");
  rerender(<Host selection={FRAME} />);
  assert.equal(shownBody(), "props");
});

test("the form that the host gives for an instance takes the place of its list of props", () => {
  render(
    <InspectSelection
      onTab={() => undefined}
      props={<input aria-label="Label" />}
      selection={INSTANCE}
      tab="props"
    />,
  );
  assert.equal(screen.getAllByLabelText("Label").length, 1);
  assert.equal(screen.queryAllByText("No props supplied.").length, 0);
});

test("with nothing selected the section has no tabs", () => {
  render(<Host selection={{ kind: "none" }} />);
  assert.equal(screen.queryAllByRole("tab").length, 0);
});
