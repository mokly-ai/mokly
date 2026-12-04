import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";

import { CanvasSelection } from "../src/canvas-selection/canvas-selection.js";

test("other readers' selection of one instance draws an outline for each further out and one tag of every name", () => {
  const { container } = render(
    <CanvasSelection
      box={{ x: 20, y: 40, width: 112, height: 30 }}
      kind="instance"
      name="Toolbar"
      people={[
        { color: 1, kind: "person", name: "Maya Chen" },
        { color: 2, kind: "person", name: "Sam" },
        { color: 4, kind: "agent", name: "Claude" },
      ]}
    />,
  );
  const selection = screen.getByRole("img", {
    name: "Maya Chen, Sam and Claude selected Toolbar",
  });
  assert.equal(selection.style.getPropertyValue("--mbk-selection-x"), "20");
  assert.equal(selection.style.getPropertyValue("--mbk-selection-rings"), "3");
  // The reader's own marks stay out: no handle, size tag or redline.
  assert.equal(selection.querySelectorAll("[data-at]").length, 0);
  assert.equal(
    container.querySelectorAll(
      ".mbk-canvas-selection-size, .mbk-canvas-selection-pad",
    ).length,
    0,
  );
  const rings = [
    ...selection.querySelectorAll<HTMLElement>(".mbk-canvas-selection-ring"),
  ].map((ring) => [
    ring.style.getPropertyValue("--mbk-selection-ring"),
    ring.style.getPropertyValue("--mbk-person"),
  ]);
  assert.deepEqual(rings, [
    ["1", "var(--cv-people-blue-fill)"],
    ["2", "var(--cv-people-orange-fill)"],
    ["3", "var(--cv-people-cyan-fill)"],
  ]);
  const tags = selection.querySelectorAll(".mbk-canvas-tag");
  assert.equal(tags.length, 1);
  assert.deepEqual(
    [...(tags[0]?.children ?? [])].map((name) => name.textContent),
    ["Maya Chen", "Sam", "ClaudeAgent"],
  );
});

test("another reader's selection of a frame names the person and the frame", () => {
  render(
    <CanvasSelection
      kind="frame"
      name="Desktop · Light"
      people={[{ color: 6, kind: "person", name: "Jordan Lee" }]}
    />,
  );
  const selection = screen.getByRole("img", {
    name: "Jordan Lee selected Desktop · Light",
  });
  assert.equal(selection.getAttribute("data-canvas-selection"), "frame");
  assert.equal(selection.hasAttribute("data-selection-box"), false);
  assert.equal(selection.textContent, "Jordan Lee");
});
