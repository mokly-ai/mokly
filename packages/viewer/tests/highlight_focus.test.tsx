import assert from "node:assert/strict";
import { test } from "node:test";

import { renderHook } from "@testing-library/react";

import type { CanvasMode } from "../src/shell/canvas_modes.js";
import type { CanvasSelected } from "../src/shell/canvas_selection.js";
import { ShellFrameRegistry } from "../src/shell/frame_registry.js";
import {
  highlightFocus,
  highlightKeys,
  useHighlightFocus,
} from "../src/shell/highlight_focus.js";
import { presentWorkspaceInspection } from "../src/shell/workspace_inspection_runtime.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { adapter } from "./frame_inspection_fixture.js";
import {
  BADGE,
  LINK,
  MAP,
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
      highlightFocus(selectedElement(element), session, MAP),
    );
  assert.deepEqual(keys(1), TOOLBAR_DEPTH);
  // The Toolbar's heading, the entry's paragraph, and the paragraph in the
  // Toolbar's slot, which the Toolbar holds, leave the outermost depth.
  assert.deepEqual(keys(0), OUTERMOST);
  assert.deepEqual(keys(2), OUTERMOST);
  assert.deepEqual(keys(3), OUTERMOST);
  // Without a checked map, an element focuses nothing.
  assert.equal(
    highlightFocus(selectedElement(1), session, undefined),
    undefined,
  );
});

test("only Inspect focuses the highlight: the Browse tab and Changes keep the outermost depth", (t) => {
  registerDom(t);
  const registry = new ShellFrameRegistry(adapter);
  const session = pageSession(registry, "phone");
  const picks = {
    state: { selected: selectedInstance(SECONDARY, "r-3") },
    sessions: new Map([["phone", session]]),
  };
  const { rerender, result } = renderHook(
    ({ mode }: { mode: CanvasMode }) =>
      useHighlightFocus({ mode, picks }, registry),
    { initialProps: { mode: "inspect" } },
  );
  const inspect = result.current;
  assert.deepEqual(inspect && highlightKeys(session, inspect), TOOLBAR_DEPTH);
  // The same focus stays the same object, so the highlight is not presented
  // again.
  rerender({ mode: "inspect" });
  assert.equal(result.current, inspect);
  rerender({ mode: "browse" });
  assert.equal(result.current, undefined);
  rerender({ mode: "changes" });
  assert.equal(result.current, undefined);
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
