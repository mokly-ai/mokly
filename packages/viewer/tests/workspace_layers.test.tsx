/**
 * Inspect's Layers tree in a workspace: a press on an element row selects
 * the element, shows it in Selection, and scrolls the frame's page to it;
 * and while the frame's element details load, the head says so and the tree
 * lists the component rows alone, whose press selects at once, until the
 * first list settles with layers and the element rows join, or fails and the
 * rows stay.
 * `workspace_layers_hover.test.tsx` holds the row's outline.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import type { ElementLayers } from "@mokly/frame";

import { flush } from "./data_fakes.js";
import { TOOLBAR } from "./element_canvas_fixture.js";
import {
  renderElementWorkspace,
  WORKSPACE_PAGE,
} from "./element_workspace_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import { measured, reader } from "./workspace_layers_fixture.js";

const LOADING = "Loading element details…";
/** The row of the one frame, which holds the rows of its page. */
const FRAME = "Action · Light";
const UNAVAILABLE = "Element details aren’t available for this frame.";

test("a press on an element row selects the element on the tree's frame, shows it in Selection, and scrolls the frame's page to it", async (t) => {
  const scrolls: number[] = [];
  const workspace = await renderElementWorkspace(t, {
    shape: measured(scrolls),
  });
  const { container, plan, registry, seen, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  await act(flush);
  const layers = reader(container);
  // The default depth opens the paths down to the outermost component.
  assert.deepEqual(layers.rows(), [FRAME, "main", "Toolbar · top"]);
  await layers.open("Toolbar · top");
  await layers.open("Action · save");
  const reveal = seen.picks?.state.reveal ?? 0;
  await layers.press("button.action");
  assert.deepEqual(workspace.selected(), {
    kind: "element",
    frame: plan.key,
    element: 4,
  });
  assert.deepEqual(scrolls, [4]);
  assert.equal(seen.picks?.state.reveal, reveal + 1);
  assert.equal(layers.marked(), "button.action");
  assert.equal(seen.views?.details.kind, "element");
});

test("a press on a frame's row selects the frame, marks the row, and shows the frame in Selection, and the row closes and opens the rows of its page", async (t) => {
  const workspace = await renderElementWorkspace(t, { shape: measured([]) });
  const { container, plan, registry, seen, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  await act(flush);
  const layers = reader(container);
  await layers.press(FRAME);
  assert.deepEqual(workspace.selected(), { kind: "frame", frame: plan.key });
  assert.equal(layers.marked(), FRAME);
  assert.equal(seen.views?.details.kind, "frame");
  assert.deepEqual(layers.rows(), [FRAME, "main", "Toolbar · top"]);
  await layers.open(FRAME);
  assert.deepEqual(layers.rows(), [FRAME]);
  await layers.open(FRAME);
  assert.deepEqual(layers.rows(), [FRAME, "main", "Toolbar · top"]);
});

test("while element details load, the head and Selection say so, the component rows stand alone and select at once, and the element rows join when the first list settles with layers", async (t) => {
  const list = deferred<ElementLayers>();
  const workspace = await renderElementWorkspace(t, {
    list: () => list.promise,
    shape: measured([]),
  });
  const { container, plan, registry, session } = workspace;
  const prepared = registry.elements.prepare(session);
  await act(flush);
  const layers = reader(container);
  assert.equal(layers.head(), `Layers 1 frame${LOADING}`);
  assert.equal(layers.note(LOADING), true);
  assert.deepEqual(layers.rows(), [FRAME, "Toolbar · top"]);
  await layers.press("Toolbar · top");
  assert.deepEqual(workspace.selected(), {
    kind: "instance",
    frame: plan.key,
    key: TOOLBAR,
    copy: "r-0",
  });
  // The selection opens its own row, which holds the Action.
  assert.deepEqual(layers.rows(), [FRAME, "Toolbar · top", "Action · save"]);
  list.resolve(WORKSPACE_PAGE.list);
  assert.equal((await prepared).kind, "ready");
  await act(flush);
  assert.equal(layers.head(), "Layers 1 frame");
  assert.equal(layers.note(LOADING), false);
  // The element rows join, open on the selection's path and its own row.
  assert.deepEqual(layers.rows(), [
    FRAME,
    "main",
    "Toolbar · top",
    "div.toolbar",
    "children · from Action",
    "p",
    "Action · save",
  ]);
  assert.equal(layers.marked(), "Toolbar · top");
});

test("when the loading line ends without element details, the unavailable line replaces it and the component rows stay", async (t) => {
  const list = deferred<ElementLayers>();
  const workspace = await renderElementWorkspace(t, {
    list: () => list.promise,
    shape: measured([]),
  });
  const { container, registry, session } = workspace;
  const prepared = registry.elements.prepare(session);
  await act(flush);
  const layers = reader(container);
  await layers.open("Toolbar · top");
  assert.deepEqual(layers.rows(), [FRAME, "Toolbar · top", "Action · save"]);
  list.reject(new Error("The page changed."));
  assert.equal((await prepared).kind, "unavailable");
  await act(flush);
  assert.equal(layers.head(), `Layers 1 frame${UNAVAILABLE}`);
  assert.deepEqual(layers.rows(), [FRAME, "Toolbar · top", "Action · save"]);
});
