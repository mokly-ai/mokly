import assert from "node:assert/strict";
import { test } from "node:test";

import { render } from "@testing-library/react";

import { ShellFrameRegistry } from "../src/shell/frame_registry.js";
import { WorkspaceInspectionOverlay } from "../src/shell/workspace_inspection_labels.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { adapter, sessionFixture } from "./frame_inspection_fixture.js";

test("without a label handler, as in an entry without Inspect, a highlight label only draws and lets the pointer through to the page", (t) => {
  registerDom(t);
  const session = sessionFixture(new ShellFrameRegistry(adapter), "frame");
  const label = {
    copy: "r-1",
    id: "toolbar",
    key: "toolbar",
    left: 24,
    session,
    text: "Toolbar · toolbar",
    top: 40,
  };
  const pressed: string[] = [];
  const control = render(
    <WorkspaceInspectionOverlay
      labels={[label]}
      measured={[]}
      onSelect={(selected) => pressed.push(selected.key)}
    />,
  );
  control.getByRole("button", { name: "Toolbar · toolbar" }).click();
  assert.deepEqual(pressed, ["toolbar"]);
  control.unmount();

  const drawn = render(
    <WorkspaceInspectionOverlay labels={[label]} measured={[]} />,
  );
  assert.deepEqual(
    drawn.queryAllByRole("button").map((button) => button.textContent),
    [],
  );
  assert.equal(
    drawn.getByText("Toolbar · toolbar").style.pointerEvents,
    "none",
  );
});
