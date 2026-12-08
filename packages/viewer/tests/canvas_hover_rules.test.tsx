/**
 * The rules of a canvas's hover outline that a reader or a host sees beyond
 * its target: the compact layout draws no outline, the pointer's moves over
 * one target keep its outline and measure it once, a usage revision under the
 * resting pointer takes the box of an instance with one copy from the
 * frame's boundary list, and a failed measurement during a host's element
 * pick shows no outline and ends no pick.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { Box } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import { elementBox, elementBoxes, hover } from "./canvas_hover_fixture.js";
import { flush } from "./data_fakes.js";
import {
  ACTION,
  renderElementCanvas,
  TOOLBAR,
} from "./element_canvas_fixture.js";

/** The Action's box, which a hover over it carries. */
const ACTION_BOX: Box = { x: 5, y: 6, width: 70, height: 20 };

test("in the compact layout a hover over a component shows no outline", async (t) => {
  const canvas = await renderElementCanvas(t, { narrow: true });
  const { emit, hovered, registry, session } = canvas;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  emit(hover(ACTION, 3, [ACTION_BOX]));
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
  emit({ type: "click", key: TOOLBAR, boxes: [], element: 1 });
  emit(hover(TOOLBAR, 1));
  await act(flush);
  const outline = {
    frame: plan.key,
    kind: "element",
    name: "div.toolbar",
    box: elementBox(1),
  };
  assert.deepEqual(hovered(), outline);
  emit(hover(TOOLBAR, 1));
  assert.deepEqual(hovered(), outline);
  await act(flush);
  assert.deepEqual(hovered(), outline);
  assert.deepEqual(measured, [[1]]);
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
  emit(hover(ACTION, 3, [ACTION_BOX]));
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
  emit(hover(TOOLBAR, 1));
  await act(flush);
  assert.equal(hovered(), undefined);
  assert.deepEqual(errors, []);
});
