import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";

import { CanvasSection } from "../src/canvas-section/canvas-section.js";
import { ChangeStatus } from "../src/change-status/change-status.js";

import { assertSameElement } from "./dom-assertions.js";

test("a screen's section names the entry in its head, and its path chip copies the path", () => {
  const copied: string[] = [];
  const { container } = render(
    <CanvasSection
      frames={[
        {
          key: "desktop-light",
          column: 0,
          row: 0,
          width: 1280,
          height: 800,
          node: <i>desktop</i>,
        },
        {
          key: "mobile-dark",
          column: 1,
          row: 1,
          width: 390,
          height: 844,
          node: <i>mobile</i>,
        },
        {
          key: "desktop-dark",
          column: 0,
          hidden: true,
          row: 1,
          width: 1280,
          height: 800,
          node: <i>hidden</i>,
        },
      ]}
      kind="screen"
      onCopyPath={(path) => copied.push(path)}
      path="example/screens/welcome"
      status={<ChangeStatus status="Changed" />}
      title="Welcome"
    />,
  );
  const section = container.querySelector("section");
  assert.equal(section?.getAttribute("data-canvas-section"), "screen");
  const head = container.querySelector(".mbk-canvas-section-head");
  assert.equal(head?.textContent, "Welcomeexample/screens/welcomeChanged");
  // The path shows as written, with no `#` prefix, and copies itself.
  const chip = screen.getByRole("button", {
    name: "Copy path example/screens/welcome",
  });
  assert.equal(chip.textContent, "example/screens/welcome");
  fireEvent.click(chip);
  assert.deepEqual(copied, ["example/screens/welcome"]);
  // Each frame takes its cell, and a hidden frame keeps its cell out of
  // sight; the padding and the gaps are the section's.
  const cells = [
    ...container.querySelectorAll<HTMLElement>(".mbk-canvas-cell"),
  ];
  assert.deepEqual(
    cells.map((cell) => [
      cell.textContent,
      cell.style.gridColumn,
      cell.style.gridRow,
      cell.hidden,
    ]),
    [
      ["desktop", "1", "1", false],
      ["mobile", "2", "2", false],
      ["hidden", "1", "2", true],
    ],
  );
  assert.equal(section?.style.padding, "64px 22px 22px");
  const grid = container.querySelector<HTMLElement>(".mbk-canvas-frames");
  assert.equal(grid?.style.columnGap, "44px");
  assert.equal(grid?.style.rowGap, "48px");
});

test("a variant set names its kind, and a reading frame takes the reading size", () => {
  const { container } = render(
    <>
      <CanvasSection
        frames={[]}
        kind="component"
        path="example/components/action"
        title="Action"
      />
      <CanvasSection
        frames={[{ key: "reading", column: 0, row: 0, node: <i>document</i> }]}
        kind="document"
        path="example/workspace-guide"
        reading={{ width: 760, height: 620 }}
        title="Workspace guide"
      />
    </>,
  );
  const [set, document] = container.querySelectorAll("section");
  assert.equal(
    set?.querySelector(".mbk-canvas-section-head")?.textContent,
    "ActionComponentexample/components/action",
  );
  assert.equal(
    set?.querySelector<HTMLElement>(".mbk-canvas-frames")?.style.rowGap,
    "64px",
  );
  assertSameElement(document?.querySelector(".mbk-canvas-kind-tag"), null);
  const cell = document?.querySelector<HTMLElement>(".mbk-canvas-cell");
  assert.equal(cell?.style.getPropertyValue("--mbk-canvas-frame-width"), "760");
  assert.equal(
    cell?.style.getPropertyValue("--mbk-canvas-frame-height"),
    "620",
  );
});

test("the compact layout's section has no head and leaves only the room of its frames' labels", () => {
  const { container } = render(
    <CanvasSection
      compact
      frames={[{ key: "set", column: 0, row: 0, node: <i>frame</i> }]}
      kind="component"
      path="example/components/action"
      quietLabel="Showing previous version"
      title="Action"
    />,
  );
  const section = container.querySelector<HTMLElement>("section");
  assert.equal(section?.getAttribute("data-canvas-compact"), "");
  assertSameElement(section?.querySelector(".mbk-canvas-section-head"), null);
  assert.equal(section?.textContent, "frame");
  assert.equal(section?.style.padding, "22px 0px 0px");
  const frames = section?.querySelector<HTMLElement>(".mbk-canvas-frames");
  assert.equal(frames?.style.rowGap, "34px");
  assert.equal(frames?.style.columnGap, "16px");
});

test("the compact layout's use case section keeps the room of a step's label and description", () => {
  const { container } = render(
    <CanvasSection
      compact
      frames={[{ key: "step-0", column: 0, row: 0, node: <i>Welcome</i> }]}
      kind="use-case"
      path="example/tour"
      title="Example tour"
    />,
  );
  const section = container.querySelector<HTMLElement>("section");
  assert.equal(section?.style.padding, "52px 0px 0px");
});

test("a use case's section has no kind tag and leaves room above its row for each step's description", () => {
  const { container } = render(
    <CanvasSection
      frames={[
        {
          key: "step-0",
          column: 0,
          row: 0,
          width: 1280,
          height: 800,
          node: <i>Welcome</i>,
        },
        {
          key: "step-1",
          column: 1,
          row: 0,
          width: 1280,
          height: 800,
          node: <i>Details</i>,
        },
      ]}
      kind="use-case"
      path="example/tour"
      status={<ChangeStatus status="Changed" />}
      title="Example tour"
    />,
  );
  const section = container.querySelector("section");
  assert.equal(section?.getAttribute("data-canvas-section"), "use-case");
  assert.equal(
    container.querySelector(".mbk-canvas-section-head")?.textContent,
    "Example tourexample/tourChanged",
  );
  assert.equal(section?.style.padding, "92px 22px 22px");
  const grid = container.querySelector<HTMLElement>(".mbk-canvas-frames");
  assert.equal(grid?.style.columnGap, "44px");
});

test("a removed entry's head ends with the quiet label after its status", () => {
  const { container } = render(
    <CanvasSection
      frames={[]}
      kind="screen"
      path="example/screens/timeline"
      quietLabel="Showing previous version"
      status={<ChangeStatus status="Removed" />}
      title="Timeline"
    />,
  );
  const head = container.querySelector(".mbk-canvas-section-head");
  assert.equal(
    head?.textContent,
    "Timelineexample/screens/timelineRemovedShowing previous version",
  );
  assert.equal(head?.lastElementChild?.textContent, "Showing previous version");
});

test("the host's statusEnd content follows the status in the head, and the compact form, which has no head, draws none", () => {
  const slotRef = createRef<HTMLDivElement>();
  const section = (compact: boolean) => (
    <CanvasSection
      compact={compact}
      frames={[]}
      kind="screen"
      path="example/screens/timeline"
      quietLabel="Showing previous version"
      slot={<span>Live</span>}
      slotRef={slotRef}
      status={<ChangeStatus status="Changed" />}
      title="Timeline"
    />
  );
  const { container, rerender } = render(section(false));
  const head = container.querySelector(".mbk-canvas-section-head");
  assert.deepEqual(
    [...(head?.children ?? [])].map(
      (part) => part.getAttribute("data-mokly-slot") ?? part.textContent,
    ),
    [
      "Timeline",
      "example/screens/timeline",
      "Changed",
      "statusEnd",
      "Showing previous version",
    ],
  );
  assert.equal(slotRef.current?.textContent, "Live");
  rerender(section(true));
  assertSameElement(container.querySelector("[data-mokly-slot]"), null);
});
