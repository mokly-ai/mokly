import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";

import { AgentStartSteps } from "../src/agent-start-steps/agent-start-steps.js";

test("the start is busy, with its title and each step in order with the glyph of its state", () => {
  const { container } = render(
    <AgentStartSteps
      glyphs={{
        done: <svg data-glyph="done" />,
        running: <svg data-glyph="running" />,
        waiting: <svg data-glyph="waiting" />,
      }}
      steps={[
        { label: "Created the branch", state: "done" },
        { label: "Cloning the repository", state: "running" },
        { label: "Installing dependencies", state: "waiting" },
      ]}
      title="Starting the sandbox"
    />,
  );
  const start = container.firstElementChild!;
  assert.equal(start.getAttribute("aria-busy"), "true");
  const title = start.firstElementChild!;
  assert.equal(title.textContent, "Starting the sandbox");
  assert.equal(
    title.querySelector("[data-glyph]")?.getAttribute("data-glyph"),
    "running",
  );
  assert.deepEqual(
    screen
      .getAllByRole("listitem")
      .map((step) => [
        step.textContent,
        step.getAttribute("data-step"),
        step.querySelector("[data-glyph]")?.getAttribute("data-glyph"),
      ]),
    [
      ["Created the branch", "done", "done"],
      ["Cloning the repository", "running", "running"],
      ["Installing dependencies", "waiting", "waiting"],
    ],
  );
});
