import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";
import { createElement } from "react";

/**
 * The setup strip draws a finished step's state as a check, which assistive
 * technology skips, so the step also says it.
 */
test("each finished step says Done, and the reader's step is the current one", async () => {
  const { SetupProgress } =
    await import("../../../screens/account/setup-progress");
  // A workspace that publishes with the CLI reaches the last step without the
  // App, so the step before it is neither finished nor current.
  render(createElement(SetupProgress, { step: 3, complete: [1] }));
  assert.deepEqual(
    screen
      .getAllByRole("listitem")
      .map((step) => [step.textContent, step.getAttribute("aria-current")]),
    [
      ["✓Workspace, Done", null],
      ["2Install", null],
      ["3Repository", "step"],
    ],
  );
});
