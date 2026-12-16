import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

import { tabAt } from "../../page-window";
import { draw } from "../../server-render";
import { project, reviewer } from "../../viewer/stage-view-fixtures";

/**
 * The Project pane's Delete project section, rendered in Node: who is given
 * it, and the one control it offers, which asks the question in a modal.
 */
test("an administrator gets Delete project in the danger frame", async () => {
  const { ProjectDanger } =
    await import("../../../settings/panes/project-danger");
  const { html, buttons } = draw(
    { location: tabAt() },
    createElement(ProjectDanger, { project }),
  );
  assert.ok(html.includes("fo-note-danger"));
  assert.ok(
    html.includes(
      "All publications in this project become unavailable. This cannot be undone.",
    ),
  );
  assert.deepEqual(
    buttons.map(({ label, tone, testID }) => [label, tone, testID]),
    [["Delete project", "danger", "delete-project"]],
  );
  // The question opens on the press, so nothing asks it yet.
  assert.ok(!html.includes("to confirm"));
});

test("a reader who does not administer the project gets no section", async () => {
  const { ProjectDanger } =
    await import("../../../settings/panes/project-danger");
  const { html, buttons } = draw(
    { location: tabAt() },
    createElement(ProjectDanger, { project: reviewer }),
  );
  assert.equal(html, "");
  assert.deepEqual(buttons, []);
});
