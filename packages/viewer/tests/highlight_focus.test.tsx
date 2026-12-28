import assert from "node:assert/strict";
import { test } from "node:test";

import type { CanvasMode } from "../src/shell/canvas_modes.js";
import type { CanvasSelected } from "../src/shell/canvas_selection.js";
import { ShellFrameRegistry } from "../src/shell/frame_registry.js";
import {
  canvasHighlightFocus,
  highlightFocus,
  highlightKeys,
} from "../src/shell/highlight_focus.js";
import { presentWorkspaceInspection } from "../src/shell/workspace_inspection_runtime.js";

import { adapter } from "./frame_inspection_fixture.js";
import {
  BADGE,
  LAYERS,
  LINK,
  OUTERMOST,
  pageSession,
  PRIMARY,
  SECONDARY,
  selectedElement,
  selectedInstance,
  TOOLBAR,
  TOOLBAR_DEPTH,
} from "./highlight_focus_fixture.js";

test("a selected nested instance focuses its frame's highlight on itself and its siblings, the instances that its holding component holds", () => {
  const registry = new ShellFrameRegistry(adapter);
  const session = pageSession(registry, "phone");
  const other = pageSession(registry, "desktop");
  const keys = (selected: CanvasSelected) => {
    const focus = highlightFocus(selected, session, undefined);
    return [highlightKeys(session, focus), highlightKeys(other, focus)];
  };
  // The Toolbar holds both Actions, and through its slot the Badge too.
  assert.deepEqual(keys(selectedInstance(PRIMARY, "r-2")), [
    TOOLBAR_DEPTH,
    OUTERMOST,
  ]);
  assert.deepEqual(keys(selectedInstance(BADGE)), [TOOLBAR_DEPTH, OUTERMOST]);
  assert.deepEqual(keys(selectedInstance(LINK)), [[LINK], OUTERMOST]);
  // An outermost instance and a frame keep the outermost depth.
  assert.deepEqual(keys(selectedInstance(TOOLBAR)), [OUTERMOST, OUTERMOST]);
  assert.deepEqual(keys({ kind: "frame", frame: "phone" }), [
    OUTERMOST,
    OUTERMOST,
  ]);
});

test("a selected element focuses the highlight on its holding component only when that component is nested", () => {
  const registry = new ShellFrameRegistry(adapter);
  const session = pageSession(registry, "phone");
  const keys = (element: number) =>
    highlightKeys(
      session,
      highlightFocus(selectedElement(element), session, LAYERS),
    );
  // The first Action's label, session id 2.
  assert.deepEqual(keys(2), TOOLBAR_DEPTH);
  // The Toolbar's heading, the entry's paragraph, and the paragraph in the
  // Toolbar's slot, which the Toolbar holds, leave the outermost depth.
  assert.deepEqual(keys(1), OUTERMOST);
  assert.deepEqual(keys(3), OUTERMOST);
  assert.deepEqual(keys(4), OUTERMOST);
  // Without listed layers, an element focuses nothing.
  assert.equal(
    highlightFocus(selectedElement(2), session, undefined),
    undefined,
  );
});

test("only Inspect focuses the highlight: the Browse tab and a compare mode keep the outermost depth", () => {
  const registry = new ShellFrameRegistry(adapter);
  const session = pageSession(registry, "phone");
  const picks = {
    state: { selected: selectedInstance(SECONDARY, "r-3") },
    sessions: new Map([["phone", session]]),
  };
  const keys = (mode: CanvasMode) =>
    highlightKeys(session, canvasHighlightFocus({ mode, picks }, registry));
  assert.deepEqual(keys("inspect"), TOOLBAR_DEPTH);
  assert.deepEqual(keys("browse"), OUTERMOST);
  assert.deepEqual(keys("compare"), OUTERMOST);
});

test("a presentation highlights the focused frame at its nested depth and every other frame at the outermost depth", async () => {
  const registry = new ShellFrameRegistry(adapter);
  const session = pageSession(registry, "phone");
  const other = pageSession(registry, "desktop");
  const focus = highlightFocus(selectedInstance(PRIMARY), session, undefined);
  await presentWorkspaceInspection(
    {
      claim: registry.inspection.claim("workspace"),
      focus,
      registry,
      sessions: [session, other],
    },
    () => true,
    undefined,
  );
  assert.deepEqual(
    [session.presentations.at(-1), other.presentations.at(-1)],
    [
      { keys: TOOLBAR_DEPTH, mode: "pick" },
      { keys: OUTERMOST, mode: "pick" },
    ],
  );
});
