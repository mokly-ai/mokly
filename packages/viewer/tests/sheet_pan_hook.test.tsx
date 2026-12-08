import assert from "node:assert/strict";

import { act } from "@testing-library/react";

import type { CanvasSelected } from "../src/shell/canvas_selection.js";

import { press, testPan } from "./sheet_pan_hook_fixture.js";

testPan(
  "a waiting pan moves the canvas once, as the host, only after the page scroll ends",
  async ({ layout, probe, scrolled, view }) => {
    press(view, "In the sheet");
    layout.runFrames();
    assert.deepEqual(probe.pans, []);
    await scrolled();
    assert.deepEqual(probe.pans, [[0, -162, "host"]]);
    layout.runFrames();
    assert.deepEqual(probe.pans, [[0, -162, "host"]]);
  },
);

testPan(
  "a press on the canvas drops a waiting pan",
  async ({ probe, scrolled, view }) => {
    press(view, "On the canvas");
    await scrolled();
    assert.deepEqual(probe.pans, []);
  },
);

testPan(
  "a press in a frame drops a waiting pan",
  async ({ probe, scrolled, session }) => {
    act(() => probe.registry!.emit(session, { type: "canvas-press" }));
    await scrolled();
    assert.deepEqual(probe.pans, []);
  },
);

testPan(
  "a sheet that closes drops a waiting pan",
  async ({ layout, node, probe, scrolled, target, view }) => {
    // With no selection drawn, the sheet that opens again asks for no pan.
    view.rerender(node());
    act(() => probe.store!.setSheet(undefined));
    act(() => probe.store!.setSheet("panel"));
    await scrolled();
    view.rerender(node(target));
    layout.runFrames();
    assert.deepEqual(probe.pans, []);
  },
);

testPan(
  "the wide layout drops a waiting pan",
  async ({ layout, probe, scrolled }) => {
    layout.narrow(false);
    await scrolled();
    layout.narrow(true);
    layout.runFrames();
    assert.deepEqual(probe.pans, []);
  },
);

testPan("the next request drops a waiting pan", async ({ probe, scrolled }) => {
  const other: CanvasSelected = {
    kind: "instance",
    frame: "x",
    key: "y",
    copy: undefined,
  };
  act(() => probe.pan!.request({ target: other }));
  await scrolled();
  assert.deepEqual(probe.pans, []);
});

testPan(
  "a press on a panel link to the route that shows pans the selection that it names, once",
  async ({ layout, probe, scrolled, view }) => {
    const link = [...view.container.querySelectorAll("button")].find(
      (item) => item.textContent === "In the sheet",
    );
    assert.ok(link);
    // The route is installed already, so no installation follows the press.
    act(() => probe.elements!.pressRoute(link, probe.store!.state.route));
    layout.runFrames();
    assert.deepEqual(probe.pans, [[0, -162, "host"]]);
    // The press took its record, so an installation of the same route by a
    // host finds none, and the scroll of the request that it replaced ends.
    assert.equal(probe.elements!.takePanelRoute(), undefined);
    await scrolled();
    assert.deepEqual(probe.pans, [[0, -162, "host"]]);
  },
);
