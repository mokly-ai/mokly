import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import { framePlan } from "../src/shell/canvas_stage_geometry.js";

import { DESKTOP, HOME, stageViewer } from "./stage_presence_fixture.js";

const MOBILE = { ...DESKTOP, viewport: "mobile" } as const;

test("showFrame turns on the hidden frame's viewport in the wide canvas's Frames filter", async (t) => {
  const { handle, viewer } = await stageViewer(t, HOME);
  const toggle = (name: string) => {
    const found = viewer.container.querySelector<HTMLInputElement>(
      `[data-frames-toggle="${name}"]`,
    );
    assert.ok(found);
    return found;
  };
  const shown = () => ["desktop", "mobile"].map((name) => toggle(name).checked);
  act(() => toggle("desktop").click());
  assert.deepEqual(shown(), [false, true]);
  act(() => handle.current!.showFrame(DESKTOP));
  assert.deepEqual(shown(), [true, true]);
});

test("showFrame proposes the viewport to a host that controls the selection, and nothing for a frame that shows", async (t) => {
  const { handle, proposals, selection, update } = await stageViewer(
    t,
    HOME,
    true,
  );
  act(() => handle.current!.showFrame(DESKTOP));
  assert.deepEqual(proposals, []);
  act(() => update({ ...selection, viewport: "mobile" }));
  act(() => handle.current!.showFrame(DESKTOP));
  assert.deepEqual(
    proposals.map(({ viewport }) => viewport),
    ["both"],
  );
});

test("in the compact layout, showFrame picks the frame", async (t) => {
  const { handle, nextFrame, views } = await stageViewer(t, HOME, false, true);
  assert.deepEqual(views.at(-1)?.view?.frame, MOBILE);
  act(() => handle.current!.showFrame(DESKTOP));
  nextFrame();
  assert.deepEqual(views.at(-1)?.view?.frame, DESKTOP);
});

test("showFrame shows a use case's step in the frame's viewport, and picks the step in the compact layout", async (t) => {
  const { handle, nextFrame, views } = await stageViewer(
    t,
    "tour",
    false,
    true,
  );
  const step = {
    ...DESKTOP,
    screenPath: "product/browse/details",
    stepIndex: 1,
  };
  act(() => handle.current!.showFrame(step));
  nextFrame();
  assert.deepEqual(views.at(-1)?.view?.frame, step);
});

test("a view that a use case's step does not have changes neither its choice nor its step", async (t) => {
  const { handle, nextFrame, viewer, views } = await stageViewer(
    t,
    "tour",
    false,
    true,
  );
  const before = views.at(-1);
  const count = views.length;
  const bar = () =>
    viewer.container.querySelector(".mbk-entry-bar")?.textContent;
  const name = bar();
  act(() =>
    handle.current!.showFrame({
      screenPath: "product/browse/details",
      stepIndex: 1,
      viewport: "desktop",
      colorScheme: "dark",
    }),
  );
  nextFrame();
  assert.equal(views.length, count);
  assert.equal(views.at(-1), before);
  assert.equal(bar(), name);
});

test("a planned frame without a view of its own is no frame to show", () => {
  const view = { viewport: "mobile", colorScheme: "light" };
  const plan = (scheme: "light" | "dark", own: object | undefined) =>
    ({
      entry: { path: HOME },
      key: `mobile-${scheme}`,
      scheme,
      view: own,
      viewport: "mobile",
    }) as unknown as CanvasFramePlan;
  const plans = [plan("light", view), plan("dark", undefined)];
  assert.equal(framePlan(plans, MOBILE), plans[0]);
  assert.equal(framePlan(plans, { ...MOBILE, colorScheme: "dark" }), undefined);
});

test("a frame that the shown entry does not have changes nothing", async (t) => {
  const { handle, proposals, selection, update } = await stageViewer(
    t,
    HOME,
    true,
  );
  act(() => update({ ...selection, viewport: "mobile" }));
  act(() => {
    handle.current!.showFrame({
      ...DESKTOP,
      screenPath: "product/browse/details",
    });
    handle.current!.showFrame({ ...DESKTOP, stepIndex: 0 });
  });
  assert.deepEqual(proposals, []);
});
