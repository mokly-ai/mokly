import assert from "node:assert/strict";

import { act } from "@testing-library/react";

import type { CanvasSelected } from "../src/shell/canvas_selection.js";
import { routeFromUrl } from "../src/shell/routes.js";
import type { ShellClickEvent } from "../src/shell/store_browser_routes.js";

import { press, testPan, VARIANT } from "./sheet_pan_hook_fixture.js";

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
  "a waiting pan moves the canvas only after the selected frame holds its nominal size",
  async ({ layout, node, probe, scrolled, target, view }) => {
    probe.sized = false;
    view.rerender(node(target));
    await scrolled();
    layout.runFrames();
    assert.deepEqual(probe.pans, []);
    probe.sized = true;
    view.rerender(node(target));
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

/** A primary click on the panel's link, as the shell root hears it. */
function panelLink(view: { container: HTMLElement }): ShellClickEvent {
  const link = view.container.querySelector("section a[href]");
  assert.ok(link instanceof HTMLAnchorElement);
  return {
    altKey: false,
    button: 0,
    ctrlKey: false,
    currentTarget: view.container,
    defaultPrevented: false,
    metaKey: false,
    preventDefault() {},
    shiftKey: false,
    target: link,
  } as ShellClickEvent;
}

/** A Back or Forward step of the browser to an entry's address. */
function historyStep(path: string): void {
  act(() => {
    history.pushState(null, "", `/view/${path}/`);
    window.dispatchEvent(new window.PopStateEvent("popstate"));
  });
}

testPan(
  "a press on a panel link pans once, when its route installs",
  async ({ layout, probe, scrolled, view }) => {
    act(() => probe.store!.onShellClick(panelLink(view)));
    assert.equal(location.pathname, `/view/${VARIANT}/`);
    layout.runFrames();
    assert.deepEqual(probe.pans, [[0, -162, "host"]]);
    await scrolled();
    assert.deepEqual(probe.pans, [[0, -162, "host"]]);
  },
);

testPan(
  "a history step with no press pans nothing",
  async ({ layout, probe }) => {
    historyStep(VARIANT);
    layout.runFrames();
    // The waiting request still waits for its page scroll.
    assert.deepEqual(probe.pans, []);
  },
);

testPan(
  "a history step to another route removes a waiting record, so a step to its own route pans nothing",
  async ({ layout, probe, view }) => {
    const link = view.container.querySelector("section a[href]");
    assert.ok(link);
    const pressed = routeFromUrl(
      probe.store!.catalogue,
      new URL(`/view/${VARIANT}/`, location.href),
    );
    act(() => probe.elements!.pressRoute(link, pressed));
    historyStep("product/browse/home");
    historyStep(VARIANT);
    layout.runFrames();
    assert.deepEqual(probe.pans, []);
  },
);
