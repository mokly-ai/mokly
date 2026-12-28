/**
 * The rules of a canvas's hover outline that a reader or a host sees beyond
 * its target: the compact layout draws no outline, the pointer's moves over
 * one target keep its outline and measure it once, a usage revision under the
 * resting pointer takes the box of an instance with one copy from the
 * frame's boundary list, a host pick that starts under the resting pointer
 * ends the outline of an instance and an element pick outlines the element
 * there, over a frame whose ready usage is
 * malformed a change of the tab throws nothing, and a failed measurement
 * during a host's element pick shows no outline and ends no pick. The
 * elements of `element_canvas_fixture.tsx` are `main` (1), `div.toolbar` (2),
 * `p` (3), and `button.action` (4), by session id.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act } from "@testing-library/react";

import type { Box, MountedFrame } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { elementBox, elementBoxes, hover } from "./canvas_hover_fixture.js";
import { flush } from "./data_fakes.js";
import {
  ACTION,
  MALFORMED_USAGE,
  renderElementCanvas,
  TOOLBAR,
} from "./element_canvas_fixture.js";

/** The Action's box, which a hover over it carries. */
const ACTION_BOX: Box = { x: 5, y: 6, width: 70, height: 20 };

/** A canvas in Inspect whose pointer rests on the Action, with its outline. */
async function restingOnAction(
  t: TestContext,
  shape?: (mounted: MountedFrame) => void,
) {
  const canvas = await renderElementCanvas(t, shape ? { shape } : {});
  const { emit, hovered, plan, registry, session } = canvas;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  emit(hover(ACTION, 4, [ACTION_BOX]));
  await act(flush);
  assert.deepEqual(hovered(), {
    frame: plan.key,
    kind: "instance",
    name: "Action",
    box: ACTION_BOX,
  });
  return canvas;
}

test("in the compact layout a hover over a component shows no outline", async (t) => {
  const canvas = await renderElementCanvas(t, { narrow: true });
  const { emit, hovered, registry, session } = canvas;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  emit(hover(ACTION, 4, [ACTION_BOX]));
  await act(flush);
  assert.equal(hovered(), undefined);
});

test("the pointer's moves over one element keep its outline and measure it once", async (t) => {
  const measured: (readonly number[])[] = [];
  const canvas = await renderElementCanvas(t, {
    shape: (mounted) => {
      mounted.listElementBoundaries = async (elements) => {
        measured.push(elements);
        return elementBoxes(elements);
      };
    },
  });
  const { emit, hovered, plan, registry, session } = canvas;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  emit({ type: "click", key: TOOLBAR, boxes: [], element: 2 });
  emit(hover(TOOLBAR, 2));
  await act(flush);
  const outline = {
    frame: plan.key,
    kind: "element",
    name: "div.toolbar",
    box: elementBox(2),
  };
  assert.deepEqual(hovered(), outline);
  emit(hover(TOOLBAR, 2));
  assert.deepEqual(hovered(), outline);
  await act(flush);
  assert.deepEqual(hovered(), outline);
  assert.deepEqual(measured, [[2]]);
});

test("after a usage revision under the resting pointer, the outline of an instance with one copy takes its box from the frame's boundary list", async (t) => {
  const moved: Box = { x: 5, y: 60, width: 70, height: 20 };
  const canvas = await renderElementCanvas(t, {
    shape: (mounted) => {
      mounted.listInstanceBoundaries = async () => [
        { key: ACTION, ranges: [{ id: "r-2", boxes: [moved] }] },
      ];
    },
  });
  const { emit, hovered, registry, session } = canvas;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  // The Action has one copy, so its outline takes the event's boxes.
  emit(hover(ACTION, 4, [ACTION_BOX]));
  await act(flush);
  assert.deepEqual(hovered()?.box, ACTION_BOX);
  // The event's boxes belong to the usage before the revision.
  act(() => {
    session.usageRevision += 1;
    registry.changed();
  });
  await act(flush);
  assert.deepEqual(hovered()?.box, moved);
});

test("a host pick that starts under the resting pointer ends the outline of an instance", async (t) => {
  const { hovered, registry } = await restingOnAction(t);
  // A host's pick claims the frames before it watches their elements.
  act(() => void registry.inspection.claim("pick"));
  await act(flush);
  assert.equal(hovered(), undefined);
});

test("a host's element pick that starts under the resting pointer outlines the element at once, before another hover", async (t) => {
  const canvas = await restingOnAction(t, (mounted) => {
    mounted.listElementBoundaries = async (elements) => elementBoxes(elements);
  });
  const { hovered, registry, session } = canvas;
  act(() => void registry.inspection.claim("pick"));
  await act(flush);
  assert.equal(hovered(), undefined);
  // The pick watches its frames only once each of them picks.
  act(() => {
    t.after(registry.elements.watchPick([session], () => undefined));
  });
  await act(flush);
  assert.equal(hovered()?.name, "button.action");
});

test("over a frame whose ready usage is malformed, a change of the tab under the resting pointer throws nothing", async (t) => {
  const { session, showTab } = await restingOnAction(t);
  session.usage = MALFORMED_USAGE;
  // A throw of the outline's layout effect would reach the catcher of the
  // viewer's root, which then shows its failure state.
  assert.doesNotThrow(() => showTab("browse"));
});

test("during a host's element pick, a failed measurement of the element under the pointer shows no outline and reports no error to the pick", async (t) => {
  const errors: unknown[] = [];
  const canvas = await renderElementCanvas(t, {
    mode: "browse",
    shape: (mounted) => {
      mounted.listElementBoundaries = async () => {
        throw new FrameError("unavailable");
      };
    },
  });
  const { emit, hovered, registry, session } = canvas;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  act(() => void registry.inspection.claim("pick"));
  const unwatch = registry.elements.watchPick(
    [session],
    () => undefined,
    (error) => errors.push(error),
  );
  t.after(unwatch);
  emit(hover(TOOLBAR, 2));
  await act(flush);
  assert.equal(hovered(), undefined);
  assert.deepEqual(errors, []);
});
