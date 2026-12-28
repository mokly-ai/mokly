/**
 * The outline of the Layers row under the pointer, in a workspace: it shows
 * what a press of the row selects, none for a slot row or a
 * frame row, over the selection,
 * or in the compact layout; it measures again when the row's frame moves its
 * page; it ends when the row goes from under a resting pointer, so the
 * frame's own hover shows again; and it hides during a host's pick only, so a
 * host's instance highlight and Highlight components keep it.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import type { Box } from "@mokly/frame";

import { flush } from "./data_fakes.js";
import { ACTION } from "./element_canvas_fixture.js";
import { renderElementWorkspace } from "./element_workspace_fixture.js";
import { measured, reader, TOOLBAR_BOX } from "./workspace_layers_fixture.js";

/** The box that the frame's own hover names, away from every measured box. */
const HOVERED_BOX: Box = { x: 90, y: 6, width: 70, height: 20 };

test("the row under the pointer outlines what its press selects, and no outline shows for a frame row, a slot row, or the selection", async (t) => {
  const workspace = await renderElementWorkspace(t, { shape: measured([]) });
  const { container, registry, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  await act(flush);
  const layers = reader(container);
  await layers.enter("Toolbar · top");
  assert.deepEqual(layers.outline(), ["instance", "Toolbar", "0"]);
  await layers.leave("Toolbar · top");
  assert.equal(layers.outline(), undefined);
  await layers.enter("Action · Light");
  assert.equal(layers.outline(), undefined);
  await layers.leave("Action · Light");
  await layers.open("Toolbar · top");
  await layers.open("Action · save");
  // The fixture's box of an element stands at the x of its session id, 4.
  await layers.enter("button.action");
  assert.deepEqual(layers.outline(), ["element", "button.action", "4"]);
  await layers.leave("button.action");
  await layers.enter("children · from Action");
  assert.equal(layers.outline(), undefined);
  await layers.leave("children · from Action");
  // A press would select what is selected already.
  await layers.press("Action · save");
  await layers.enter("Action · save");
  assert.equal(layers.outline(), undefined);
  await layers.enter("Toolbar · top");
  assert.deepEqual(layers.outline(), ["instance", "Toolbar", "0"]);
});

test("the compact layout draws no outline for the row under the pointer", async (t) => {
  const workspace = await renderElementWorkspace(t, {
    narrow: true,
    shape: measured([]),
    wide: false,
  });
  const { container, registry, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  await act(flush);
  const layers = reader(container);
  await layers.enter("Toolbar · top");
  assert.equal(layers.outline(), undefined);
});

test("a geometry event of the row's frame measures the row's outline again at the moved box", async (t) => {
  let toolbar: Box = TOOLBAR_BOX;
  const workspace = await renderElementWorkspace(t, {
    shape: measured([], () => toolbar),
  });
  const { container, emit, registry, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  await act(flush);
  const layers = reader(container);
  await layers.enter("Toolbar · top");
  assert.deepEqual(layers.outline(), ["instance", "Toolbar", "0"]);
  // The page scrolls under the resting pointer, and the row still names the
  // Toolbar.
  toolbar = { ...TOOLBAR_BOX, x: 40 };
  emit({ type: "geometry" });
  await act(flush);
  assert.deepEqual(layers.outline(), ["instance", "Toolbar", "40"]);
});

test("a host's pick hides the row's outline, and a host's instance highlight and Highlight components keep the outline on the row's element", async (t) => {
  const workspace = await renderElementWorkspace(t, { shape: measured([]) });
  const { container, registry, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  await act(flush);
  const layers = reader(container);
  await layers.open("Toolbar · top");
  await layers.open("Action · save");
  await layers.enter("button.action");
  const element = ["element", "button.action", "4"];
  assert.deepEqual(layers.outline(), element);
  // A host's instance highlight claims "highlight", and Highlight
  // components claims "workspace". Neither claim changes what a press of
  // the row selects.
  for (const kind of ["pick", "highlight", "workspace"] as const) {
    const claim = registry.inspection.claim(kind);
    await act(flush);
    assert.deepEqual(
      layers.outline(),
      kind === "pick" ? undefined : element,
      kind,
    );
    registry.inspection.release(claim);
    await act(flush);
    assert.deepEqual(layers.outline(), element, `after ${kind}`);
  }
});

test("a row that goes from under a resting pointer ends its outline, so the frame's hover and a host's element pick outline their own targets", async (t) => {
  const workspace = await renderElementWorkspace(t, { shape: measured([]) });
  const { container, emit, registry, session } = workspace;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  await act(flush);
  const layers = reader(container);
  const button = ["element", "button.action", "4"];
  const action = ["instance", "Action", "5"];
  await layers.open("Toolbar · top");
  await layers.enter("Action · save");
  // The press opens the row under the pointer, which keeps its outline.
  await layers.open("Action · save");
  assert.deepEqual(layers.outline(), action);
  await layers.leave("Action · save");
  await layers.enter("button.action");
  assert.deepEqual(layers.outline(), button);
  // A press closes the slot, so the row goes without a leave.
  await layers.open("children · from Action");
  assert.equal(layers.outline(), undefined);
  const hover = async () => {
    emit({ type: "hover", key: ACTION, boxes: [HOVERED_BOX], element: 4 });
    await act(flush);
  };
  await hover();
  assert.deepEqual(layers.outline(), ["instance", "Action", "90"]);
  emit({ type: "hover", key: null, boxes: [] });
  await act(flush);
  assert.equal(layers.outline(), undefined);
  registry.inspection.claim("pick");
  registry.elements.watchPick([session], () => undefined);
  await hover();
  assert.deepEqual(layers.outline(), button);
});
