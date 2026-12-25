import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import {
  DESKTOP,
  HOME,
  HOME_NAMES,
  stageViewer,
} from "./stage_presence_fixture.js";

test("the host reads, sets and replays an anchored view and receives reader moves", async (t) => {
  const { handle, mounts, nextFrame, viewer, views } = await stageViewer(
    t,
    HOME,
  );
  const initial = views.at(-1);
  assert.deepEqual(initial, {
    view: { frame: DESKTOP, zoom: 1, x: 857, y: 401, ...HOME_NAMES },
    reader: false,
  });
  const target = { frame: DESKTOP, zoom: 2, x: 100, y: 200 };
  act(() => handle.current!.setStageView(target));
  nextFrame();
  assert.deepEqual(views.at(-1), {
    view: { ...target, ...HOME_NAMES },
    reader: false,
  });

  const count = views.length;
  act(() => handle.current!.setStageView({ ...target, x: 100.1 }));
  nextFrame();
  assert.equal(views.length, count);

  act(() => mounts[0]!.onEvent!({ type: "canvas-key", key: "zoom-out" }));
  nextFrame();
  assert.deepEqual(views.at(-1), {
    view: { ...target, zoom: 1.6, ...HOME_NAMES },
    reader: true,
  });
  fireEvent.click(
    within(viewer.getByRole("group", { name: "Zoom" })).getByRole("button", {
      name: "Fit",
    }),
  );
  nextFrame();
  assert.deepEqual(views.at(-1), { ...initial, reader: true });

  act(() => {
    handle.current!.setStageView({ ...target, zoom: 1.5 });
    handle.current!.setStageView({ ...target, zoom: 3 });
  });
  nextFrame();
  assert.deepEqual(views.at(-1), {
    view: { ...target, zoom: 3, ...HOME_NAMES },
    reader: false,
  });

  act(() =>
    handle.current!.setStageView({
      ...target,
      frame: { ...DESKTOP, screenPath: "absent" },
      zoom: 5,
    }),
  );
  nextFrame();
  assert.deepEqual(views.at(-1), {
    view: { ...target, zoom: 4, ...HOME_NAMES },
    reader: false,
  });
});

test("a controlled Frames-filter refit is a reader move when its proposal commits", async (t) => {
  const { handle, nextFrame, proposals, selection, update, viewer, views } =
    await stageViewer(t, HOME, true);
  assert.equal(views.at(-1)?.reader, false);
  const before = views.length;
  fireEvent.click(viewer.getByRole("checkbox", { name: /mobile/i }));
  nextFrame();
  assert.equal(views.length, before);
  assert.deepEqual(proposals, [{ ...selection, viewport: "desktop" }]);
  update(proposals[0]!);
  nextFrame();
  assert.equal(views.at(-1)?.reader, true);
  assert.equal(views.at(-1)?.view?.frame.viewport, "desktop");

  update({ ...selection, viewport: "mobile" });
  nextFrame();
  assert.equal(views.at(-1)?.reader, false);
  assert.equal(views.at(-1)?.view?.frame.viewport, "mobile");
  update({ ...selection, screenPath: null });
  nextFrame();
  assert.deepEqual(views.at(-1), { view: null, reader: false });
  const empty = views.length;
  act(() =>
    handle.current!.setStageView({ frame: DESKTOP, zoom: 2, x: 1, y: 1 }),
  );
  nextFrame();
  assert.equal(views.length, empty);
});

test("a resize waits for the fitted view and reports without reader input", async (t) => {
  const { measureStage, nextFrame, room, selection, update, views } =
    await stageViewer(t, HOME, true);
  const before = views.length;
  room.width = 1400;
  update({ ...selection, search: "search" });
  nextFrame();
  assert.equal(views.length, before);
  measureStage();
  nextFrame();
  assert.equal(views.length, before + 1);
  assert.equal(views.at(-1)?.reader, false);
  assert.ok(views.at(-1)!.view!.zoom < 1);

  room.width = 0;
  measureStage();
  nextFrame();
  assert.deepEqual(views.slice(before + 1), [{ view: null, reader: false }]);
});

test("a selected variant frame reports its own entry path and clears on Escape", async (t) => {
  const variant = "components/action/default";
  const { selections, viewer } = await stageViewer(t, variant);
  const selected = {
    frame: { ...DESKTOP, screenPath: variant },
    names: { screen: "Default" },
  };
  assert.deepEqual(selections, [selected]);
  const root = viewer.container.querySelector("[data-mokly-shell]");
  assert.ok(root);
  fireEvent.keyDown(root, { key: "Escape" });
  assert.deepEqual(selections, [selected, null]);
});

test("unmount clears the reported selection, view and pointer once", async (t) => {
  const variant = "components/action/default";
  const { canvas, mounts, nextFrame, pointers, selections, viewer, views } =
    await stageViewer(t, variant);
  const ref = { ...DESKTOP, screenPath: variant };
  const stage = canvas.querySelector(".mbk-canvas-stage");
  const frame = canvas.querySelector(
    `iframe[data-workspace-variant="${variant}"]`,
  );
  const mount = mounts.find(({ url }) => url.pathname.includes(variant));
  assert.ok(stage && frame && mount?.onEvent);
  t.mock.method(
    stage,
    "getBoundingClientRect",
    () => new DOMRect(0, 0, 1800, 1100),
  );
  t.mock.method(
    frame,
    "getBoundingClientRect",
    () => new DOMRect(533, 603, 100, 100),
  );
  fireEvent.pointerOver(frame, {
    pointerType: "mouse",
    clientX: 543,
    clientY: 623,
  });
  mount.onEvent({
    type: "canvas-pointer",
    x: 10,
    y: 20,
    scrollX: 0,
    scrollY: 0,
  });
  nextFrame();
  assert.deepEqual(pointers.at(-1), { frame: ref, x: 10, y: 20, dx: 0, dy: 0 });
  assert.deepEqual(selections.at(-1), {
    frame: ref,
    names: { screen: "Default" },
  });
  assert.ok(views.at(-1)?.view);
  const starts = {
    pointers: pointers.length,
    selections: selections.length,
    views: views.length,
  };

  mount.onEvent({
    type: "canvas-pointer",
    x: 11,
    y: 21,
    scrollX: 0,
    scrollY: 0,
  });
  viewer.unmount();
  assert.deepEqual(selections.slice(starts.selections), [null]);
  assert.deepEqual(views.slice(starts.views), [{ view: null, reader: false }]);
  assert.deepEqual(pointers.slice(starts.pointers), [null]);
  nextFrame();
  assert.equal(views.length, starts.views + 1);
  assert.equal(pointers.length, starts.pointers + 1);
  assert.equal(selections.length, starts.selections + 1);
});

test("the pointer uses document points and gap offsets, and skips touch and frames without pointer reports", async (t) => {
  const { canvas, mounts, nextFrame, pointers } = await stageViewer(t, HOME);
  const stage = canvas.querySelector(".mbk-canvas-stage");
  const desktop = canvas.querySelector(
    'iframe[data-workspace-frame="desktop"]',
  );
  const mobile = canvas.querySelector('iframe[data-workspace-frame="mobile"]');
  assert.ok(stage && desktop && mobile);
  t.mock.method(
    stage,
    "getBoundingClientRect",
    () => new DOMRect(0, 0, 1800, 1100),
  );
  t.mock.method(
    desktop,
    "getBoundingClientRect",
    () => new DOMRect(43, 149, 1280, 800),
  );
  const desktopMount = mounts.find(({ url }) =>
    url.pathname.endsWith(".desktop.html"),
  );
  assert.ok(
    desktopMount?.onEvent,
    mounts.map(({ url }) => url.pathname).join(", "),
  );
  const send = (x: number | null, y: number | null, scrollY: number) =>
    desktopMount.onEvent!({
      type: "canvas-pointer",
      x,
      y,
      scrollX: 11,
      scrollY,
    });

  fireEvent.pointerOver(desktop, {
    pointerType: "mouse",
    clientX: 73,
    clientY: 189,
  });
  send(41, 54, 14);
  send(42, 55, 14);
  assert.deepEqual(pointers, []);
  nextFrame();
  assert.deepEqual(pointers, [{ frame: DESKTOP, x: 42, y: 55, dx: 0, dy: 0 }]);

  fireEvent.pointerMove(canvas, {
    pointerType: "pen",
    clientX: 1331,
    clientY: 189,
  });
  send(42, 67, 26);
  nextFrame();
  const gap = { frame: DESKTOP, x: 1291, y: 66, dx: 8, dy: 0 };
  assert.deepEqual(pointers.at(-1), gap);
  fireEvent.pointerOver(mobile, {
    pointerType: "touch",
    clientX: 1400,
    clientY: 189,
  });
  nextFrame();
  assert.deepEqual(pointers, [
    { frame: DESKTOP, x: 42, y: 55, dx: 0, dy: 0 },
    gap,
  ]);

  fireEvent.pointerOver(desktop, {
    pointerType: "mouse",
    clientX: 73,
    clientY: 189,
  });
  nextFrame();
  assert.deepEqual(pointers.at(-1), gap);
  send(41, 66, 26);
  nextFrame();
  assert.deepEqual(pointers.at(-1), {
    frame: DESKTOP,
    x: 41,
    y: 66,
    dx: 0,
    dy: 0,
  });

  fireEvent.pointerOver(mobile, {
    pointerType: "mouse",
    clientX: 1400,
    clientY: 189,
  });
  nextFrame();
  assert.equal(pointers.at(-1), null);
  fireEvent.pointerMove(canvas, {
    pointerType: "mouse",
    clientX: 1331,
    clientY: 189,
  });
  nextFrame();
  assert.deepEqual(pointers.at(-1), gap);
  fireEvent.pointerLeave(canvas, { pointerType: "mouse" });
  nextFrame();
  assert.equal(pointers.at(-1), null);
});
