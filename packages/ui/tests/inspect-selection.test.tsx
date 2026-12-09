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
    "SelectionClick an element on a frame to inspect it.",
  );
});

test("a selected instance shows its component, frame, props, size, box model and source", () => {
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
    "Action Mobile · Light",
  );
  assert.deepEqual(
    [...section.querySelectorAll("dt")].map((term) => [
      term.textContent,
      term.nextElementSibling?.textContent,
    ]),
    [
      ["label", '"View details"'],
      ["tone", '"primary"'],
      ["Size", "112 × 30"],
    ],
  );
  assert.equal(
    within(section).getByRole("img").getAttribute("aria-label"),
    "Padding 0 top and bottom, 10 left and right. Content 90 by 28.",
  );
  assert.match(section.textContent ?? "", /icon · Supplied by this page/u);
  assert.match(
    section.textContent ?? "",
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

test("a selected frame shows its size, variant and scheme", () => {
  render(
    <InspectSelection
      selection={{
        kind: "frame",
        scheme: "Light",
        size: { width: 148, height: 86 },
        variant: "Disabled",
      }}
    />,
  );
  const section = screen.getByRole("region", { name: "Selection" });
  assert.equal(
    within(section).getByRole("heading").textContent,
    "Frame 148 × 86",
  );
  assert.deepEqual(
    [...section.querySelectorAll("dt")].map((term) => [
      term.textContent,
      term.nextElementSibling?.textContent,
    ]),
    [
      ["Variant", "Disabled"],
      ["Scheme", "Light"],
    ],
  );
});

test("while element details load, a plain note stands directly below the head in each state", () => {
  const states = {
    none: { kind: "none" },
    frame: {
      kind: "frame",
      scheme: "Light",
      size: { width: 148, height: 86 },
      variant: "Draft",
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
    assert.equal(note.previousElementSibling?.tagName, "H3", name);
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
  assert.equal(note.previousElementSibling?.tagName, "H3");
  assertSameElement(note.closest("[aria-live], [role=status]"), null);
  cleanup();
  const others = [
    { kind: "none" },
    {
      kind: "frame",
      scheme: "Light",
      size: { width: 148, height: 86 },
      variant: "Draft",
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
