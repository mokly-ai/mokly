/**
 * A workspace reports its selection to the stage presence: a selected
 * instance with its key, a selected element with its description, and each
 * with the names of its frame's entry and of the selected component. The
 * page's elements are `main` (1), `div.toolbar` (2), `p` (3), and
 * `button.action` (4), by session id.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import type { StageSelection } from "../src/index.js";
import { stageFrameRef } from "../src/shell/canvas_stage_geometry.js";
import { StagePresence } from "../src/shell/stage_presence.js";

import { flush } from "./data_fakes.js";
import { ACTION } from "./element_canvas_fixture.js";
import { renderElementWorkspace } from "./element_workspace_fixture.js";

const click = (key: string | null, element: number) => ({
  type: "click" as const,
  key,
  boxes: [],
  element,
});

test("a selected instance reports its key, and a selected element its description, each with the names of its entry and its component", async (t) => {
  const reports: (StageSelection | null)[] = [];
  const presence = new StagePresence(() => ({
    onStageSelectionChange: (selection) => reports.push(selection),
  }));
  t.after(presence.start());
  const workspace = await renderElementWorkspace(t, { presence });
  const { emit, plan, registry, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  const frame = stageFrameRef(plan);
  const names = {
    screen: plan.entry.title,
    component: { path: "components/action", title: "Action" },
  };

  emit(click(ACTION, 4));
  await act(flush);
  assert.deepEqual(reports.at(-1), { frame, key: ACTION, names });

  emit(click(ACTION, 4));
  await act(flush);
  const element = reports.at(-1);
  assert.deepEqual(element && { ...element, element: undefined }, {
    frame,
    element: undefined,
    names,
  });
  assert.equal(element?.element?.tag, "button");
  assert.equal(element?.element?.className, "action");
  assert.equal(element?.element?.screenPath, frame.screenPath);
  assert.deepEqual(element?.element?.owner, {
    kind: "instance",
    key: ACTION,
    copy: 0,
  });
});
