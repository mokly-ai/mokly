import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";

import { AgentStartSteps } from "../src/agent-start-steps/agent-start-steps.js";

test("the start draws its title, and each step in order with the glyph and the word of its state", () => {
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
      words={{ done: "Done", running: "Running", waiting: "Waiting" }}
    />,
  );
  const start = container.firstElementChild!;
  // Assistive technology can ignore a busy element, so the progress is not one.
  assert.equal(container.querySelectorAll("[aria-busy]").length, 0);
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
        step.getAttribute("aria-current"),
        step.getAttribute("data-step"),
        step.querySelector("[data-glyph]")?.getAttribute("data-glyph"),
      ]),
    [
      ["Created the branch, Done", null, "done", "done"],
      ["Cloning the repository, Running", "step", "running", "running"],
      ["Installing dependencies, Waiting", null, "waiting", "waiting"],
    ],
  );
});
