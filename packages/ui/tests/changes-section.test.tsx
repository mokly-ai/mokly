import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";
import { createRef } from "react";

import {
  ChangesSection,
  ComparisonDetails,
} from "../src/changes-section/changes-section.js";

import { assertSameElement } from "./dom-assertions.js";

/** The text of each part of the section, in its order. */
function parts() {
  const section = screen.getByRole("region", { name: "Changes" });
  return [...(section.querySelector(".mbk-changes")?.children ?? [])].map(
    (part) => part.textContent,
  );
}

test("the section holds the host slot, the compare modes, then the details under its heading", () => {
  render(
    <ChangesSection
      details={<p>details</p>}
      modes={<p>modes</p>}
      slot={<p>check</p>}
    />,
  );
  screen.getByRole("heading", { level: 3, name: "Changes" });
  assert.deepEqual(parts(), ["check", "modes", "details"]);
});

test("an absent part draws nothing, so an empty slot draws no container", () => {
  for (const slot of [undefined, null, false, true, ""]) {
    const { unmount } = render(
      <ChangesSection details={<p>details</p>} slot={slot} />,
    );
    assert.deepEqual(parts(), ["details"], `slot: ${JSON.stringify(slot)}`);
    unmount();
  }
});

test("the host slot holds the host's content without the reset class, and slotRef receives its container", () => {
  const slotRef = createRef<HTMLDivElement>();
  render(
    <ChangesSection
      slot={<button type="button">Re-run check</button>}
      slotRef={slotRef}
    />,
  );
  const container = screen.getByRole("button", {
    name: "Re-run check",
  }).parentElement;
  assertSameElement(slotRef.current, container);
  assert.deepEqual(
    [
      container?.getAttribute("data-mokly-slot"),
      container?.getAttribute("class"),
    ],
    ["changesStart", null],
  );
});

test("the details fold starts closed and counts the changed files that it lists", () => {
  const cases = [
    { files: undefined, head: "Comparison details" },
    { files: 0, head: "Comparison details" },
    { files: 1, head: "Comparison details 1 file" },
    { files: 2, head: "Comparison details 2 files" },
  ];
  for (const { files, head } of cases) {
    const { container, unmount } = render(
      <ComparisonDetails files={files}>
        <p>evidence</p>
      </ComparisonDetails>,
    );
    const fold = container.querySelector("details");
    assert.equal(fold?.open, false);
    assert.equal(fold.querySelector("summary")?.textContent, head);
    unmount();
  }
});
