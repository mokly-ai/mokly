import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen, within } from "@testing-library/react";

import { CanvasIcon, type CanvasIconName } from "../src/icons/canvas-icons.js";
import {
  InspectSelection,
  type SelectedElement,
} from "../src/inspect-selection/inspect-selection.js";

import { assertSameElement } from "./dom-assertions.js";

/** The markup of one canvas glyph at a size, drawn on its own. */
function glyph(name: CanvasIconName, size: number): string {
  const { container, unmount } = render(<CanvasIcon name={name} size={size} />);
  const markup = container.innerHTML;
  unmount();
  return markup;
}

/** The first Action's link in Welcome's Toolbar, as a frame measured it. */
const LINK: SelectedElement = {
  kind: "element",
  boxModel: { top: 0, right: 10, bottom: 0, left: 10, width: 92, height: 30 },
  classes: ["firna-view", "firna-link"],
  frame: "Mobile · Light",
  holder: { kind: "instance", id: "primary", title: "Action" },
  idAttribute: "view-details",
  size: { width: 112, height: 30 },
  source: {
    kind: "use",
    line: 27,
    path: "src/components/toolbar/toolbar.mokly.tsx",
  },
  tag: "a",
};

/** The rows of the section, each as its name and its value. */
function rows(section: HTMLElement): (string | null | undefined)[][] {
  return [...section.querySelectorAll("dt")].map((term) => [
    term.textContent,
    term.nextElementSibling?.textContent,
  ]);
}

test("a selected element shows its holding instance's chip, which selects that instance, and its frame, rows, box model and source", () => {
  let selected = 0;
  render(
    <InspectSelection
      onSelectHolder={() => (selected += 1)}
      selection={LINK}
    />,
  );
  const section = screen.getByRole("region", { name: "Selection" });
  const chip = within(section).getByRole("button", {
    name: "Action · primary",
  });
  assert.equal(chip.querySelector("svg")?.outerHTML, glyph("component", 12));
  fireEvent.click(chip);
  assert.equal(selected, 1);
  assert.equal(
    within(section).getByRole("heading", { level: 3 }).textContent,
    "Action · primary Mobile · Light",
  );
  assert.deepEqual(rows(section), [
    ["Tag", "a"],
    ["id", "view-details"],
    ["Classes", "firna-view firna-link"],
    ["Size", "112 × 30"],
  ]);
  assert.deepEqual(
    [...section.querySelectorAll("dd")].map(
      (value) => value.firstElementChild?.tagName,
    ),
    ["CODE", "CODE", "CODE", "CODE"],
  );
  assert.equal(
    within(section).getByRole("img").getAttribute("aria-label"),
    "Padding 0 top and bottom, 10 left and right. Content 92 by 30.",
  );
  // No path, no children, and no Elements row: the head, the rows, the box
  // model's sides around its content, and the source line are the whole
  // text, and the head's chip is the one control.
  assert.equal(
    section.textContent,
    "Action · primary Mobile · Light" +
      "Tagaidview-detailsClassesfirna-view firna-linkSize112 × 30" +
      "01092 × 30100" +
      "Action at src/components/toolbar/toolbar.mokly.tsx:27",
  );
  assert.equal(section.querySelectorAll("a, button").length, 1);
});

test("an element that belongs to the entry names the entry in a picture of the chip, and shows only the rows that it has", () => {
  render(
    <InspectSelection
      onSelectHolder={() => undefined}
      selection={{
        kind: "element",
        classes: [],
        frame: "Desktop · Dark",
        holder: { kind: "entry", title: "Welcome" },
        source: { kind: "entry", path: "src/screens/welcome.mokly.tsx" },
        tag: "main",
      }}
    />,
  );
  const section = screen.getByRole("region", { name: "Selection" });
  assertSameElement(section.querySelector("a, button"), null);
  const head = within(section).getByRole("heading", { level: 3 });
  assert.equal(head.textContent, "Welcome Desktop · Dark");
  assert.equal(head.querySelector("svg")?.outerHTML, glyph("screen", 12));
  assert.deepEqual(rows(section), [["Tag", "main"]]);
  assertSameElement(within(section).queryByRole("img"), null);
});

test("an element's source line gives its own line, the line where its holding component is used, or the entry's file, a part for each folder and for the file", () => {
  const cases = [
    {
      source: { kind: "element", line: 14, path: "src/screens/invoice.html" },
      text: "src/screens/invoice.html:14",
      parts: ["src/", "screens/", "invoice.html:14"],
      owner: null,
      glyph: "document",
    },
    {
      source: {
        kind: "use",
        line: 27,
        path: "src/components/toolbar/toolbar.mokly.tsx",
      },
      text: "Action at src/components/toolbar/toolbar.mokly.tsx:27",
      parts: ["src/", "components/", "toolbar/", "toolbar.mokly.tsx:27"],
      owner: "Action at ",
      glyph: "component",
    },
    {
      source: { kind: "entry", path: "src/screens/welcome.mokly.tsx" },
      text: "src/screens/welcome.mokly.tsx",
      parts: ["src/", "screens/", "welcome.mokly.tsx"],
      owner: null,
      glyph: "document",
    },
  ] as const;
  for (const { glyph: name, owner, parts, source, text } of cases) {
    const { unmount } = render(
      <InspectSelection selection={{ ...LINK, source }} />,
    );
    const line = screen
      .getByRole("region", { name: "Selection" })
      .querySelector(".mbk-inspect-source");
    assert.ok(line, source.kind);
    assert.equal(line.textContent, text, source.kind);
    assert.deepEqual(
      [...line.querySelectorAll(".mbk-inspect-source-part")].map(
        (part) => part.textContent,
      ),
      parts,
      source.kind,
    );
    assert.equal(
      line.querySelector(".mbk-inspect-source-owner")?.textContent ?? null,
      owner,
      source.kind,
    );
    assert.equal(line.querySelector("svg")?.outerHTML, glyph(name, 13));
    unmount();
  }
});
