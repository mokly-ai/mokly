import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { cleanup, render, screen, within } from "@testing-library/react";

import {
  InspectSelection,
  type InspectSelectionState,
} from "../src/inspect-selection/inspect-selection.js";

import { assertSameElement } from "./dom-assertions.js";

test("with nothing selected the section says how to select", () => {
  render(<InspectSelection selection={{ kind: "none" }} />);
  assert.equal(
    screen.getByRole("region", { name: "Selection" }).textContent,
    "SelectionClick an element on a frame, or select a row in Layers.",
  );
});

/** The label of the selection's frame, which the strip shows. */
const frameLabel = (section: HTMLElement) =>
  section.querySelector(".mbk-inspect-strip [data-selection-frame]")
    ?.textContent;

/** The rows of one tab's body: each name with its value. */
function rowsOf(section: HTMLElement, tab: "detail" | "props") {
  return [...section.querySelectorAll(`[data-selection-tab="${tab}"] dt`)].map(
    (term) => [term.textContent, term.nextElementSibling?.textContent],
  );
}

test("a selected instance shows its frame in the strip, its size, box model and source in Detail, and its props and slots in Props", () => {
  render(
    <InspectSelection
      selection={{
        kind: "instance",
        boxModel: {
          top: 0,
          right: 10,
          bottom: 0,
          left: 10,
          width: 90,
          height: 28,
        },
        component: { href: "/view/action/", title: "Action" },
        frame: "Mobile · Light",
        props: [
          { name: "label", value: '"View details"' },
          { name: "tone", value: '"primary"' },
        ],
        size: { width: 112, height: 30 },
        slots: ["icon · Supplied by this page"],
        source: "src/components/action/action.mokly.tsx",
      }}
    />,
  );
  const section = screen.getByRole("region", { name: "Selection" });
  const chip = within(section).getByRole("link", { name: "Action" });
  assert.equal(chip.getAttribute("href"), "/view/action/");
  assert.equal(
    within(section).getByRole("heading", { level: 3 }).textContent,
    "Action",
  );
  assert.equal(frameLabel(section), "Mobile · Light");
  assert.deepEqual(rowsOf(section, "detail"), [["Size", "112 × 30"]]);
  assert.deepEqual(rowsOf(section, "props"), [
    ["label", '"View details"'],
    ["tone", '"primary"'],
  ]);
  assert.equal(
    within(section).getByRole("img").getAttribute("aria-label"),
    "Padding 0 top and bottom, 10 left and right. Content 90 by 28.",
  );
  const props = section.querySelector('[data-selection-tab="props"]');
  assert.match(props?.textContent ?? "", /icon · Supplied by this page$/u);
  const detail = section.querySelector('[data-selection-tab="detail"]');
  assert.match(
    detail?.textContent ?? "",
    /src\/components\/action\/action\.mokly\.tsx$/u,
  );
  const source = section.querySelector(".mbk-inspect-source");
  assert.ok(source);
  assert.deepEqual(
    [...source.querySelectorAll(".mbk-inspect-source-part")].map(
      (part) => part.textContent,
    ),
    ["src/", "components/", "action/", "action.mokly.tsx"],
  );
});

test("a selected frame shows its page, its label in the strip, and its size, components, box model and source in Detail", () => {
  const frame = {
    kind: "frame",
    components: { instances: 12, components: 5 },
    entry: { kind: "screen", title: "Welcome" },
    frame: "Desktop · Light",
    size: { width: 1280, height: 800 },
    source: "src/screens/welcome.mokly.tsx",
  } as const satisfies InspectSelectionState;
  const { rerender } = render(<InspectSelection selection={frame} />);
  const section = screen.getByRole("region", { name: "Selection" });
  assert.equal(within(section).getByRole("heading").textContent, "Welcome");
  assert.equal(frameLabel(section), "Desktop · Light");
  assert.deepEqual(rowsOf(section, "detail"), [
    ["Size", "1280 × 800"],
    ["Components", "5 in 12 instances"],
  ]);
  assert.equal(
    within(section).getByRole("img").getAttribute("aria-label"),
    "Padding 0 on every side. Content 1280 by 800.",
  );
  assert.match(section.textContent ?? "", /src\/screens\/welcome/u);
  rerender(
    <InspectSelection
      selection={{ ...frame, components: { instances: 0, components: 0 } }}
    />,
  );
  assert.deepEqual(rowsOf(section, "detail").at(-1), ["Components", "None"]);
});

test("while element details load, a plain note stands directly below the head in each state", () => {
  const states = {
    none: { kind: "none" },
    frame: {
      kind: "frame",
      entry: { kind: "component", title: "Action" },
      frame: "Draft · Light",
    },
    instance: {
      kind: "instance",
      component: { title: "Action" },
      frame: "Mobile · Light",
      props: [{ name: "label", value: '"View details"' }],
    },
    element: {
      kind: "element",
      classes: ["firna-view"],
      frame: "Mobile · Light",
      holder: { kind: "instance", id: "primary", title: "Action" },
      tag: "a",
    },
  } as const satisfies Record<string, InspectSelectionState>;
  for (const [name, selection] of Object.entries(states)) {
    render(<InspectSelection elementDetails="loading" selection={selection} />);
    const section = screen.getByRole("region", { name: "Selection" });
    const note = within(section).getByText("Loading element details…");
    assert.equal(note.tagName, "P", name);
    // The section's head is its one heading, and the note follows it.
    const head = within(section).getByRole("heading");
    assertSameElement(note.previousElementSibling, head, name);
    assertSameElement(note.closest("[aria-live], [role=status]"), null, name);
    cleanup();
    render(<InspectSelection selection={selection} />);
    assertSameElement(
      screen.queryByText("Loading element details…"),
      null,
      name + " without loading",
    );
    cleanup();
  }
});

test("on a frame without element details, a plain note stands directly below the head with an instance selected, and in no other state", () => {
  const line = "Element details aren’t available for this frame.";
  render(
    <InspectSelection
      elementDetails="unavailable"
      selection={{
        kind: "instance",
        component: { title: "Toolbar" },
        frame: "Mobile · Light",
        props: [{ name: "title", value: '"Welcome"' }],
      }}
    />,
  );
  const section = screen.getByRole("region", { name: "Selection" });
  const note = within(section).getByText(line);
  assert.equal(note.tagName, "P");
  assertSameElement(
    note.previousElementSibling,
    within(section).getByRole("heading"),
  );
  assertSameElement(note.closest("[aria-live], [role=status]"), null);
  cleanup();
  const others = [
    { kind: "none" },
    {
      kind: "frame",
      entry: { kind: "component", title: "Action" },
      frame: "Draft · Light",
    },
  ] as const satisfies readonly InspectSelectionState[];
  for (const selection of others) {
    render(
      <InspectSelection elementDetails="unavailable" selection={selection} />,
    );
    assertSameElement(screen.queryByText(line), null, selection.kind);
    cleanup();
  }
});
