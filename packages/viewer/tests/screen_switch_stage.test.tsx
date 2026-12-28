/**
 * What a switch between two screens keeps and what it clears on the stage,
 * now that the stage stays mounted. The view that the reader left stays, as
 * the next entry kept it when the stage mounted again, and Fit fits the new
 * screen. Both hold as they did before the stage stayed mounted. The host hears at the click that nothing stays selected, and a
 * marker of the old screen's view is unavailable because the stage shows
 * another view.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import type { EntryDetailV6 } from "@mokly/model";

import { flush } from "./data_fakes.js";
import { RICH_INSTANCE, richDetails } from "./reader_unknown_fixtures.js";
import { DESKTOP, HOME, stageViewer } from "./stage_presence_fixture.js";

const EMPTY = "product/browse/home/empty";

/** Every fixture detail with records, which home's usage fills. */
function details(): (path: string) => EntryDetailV6 {
  const files = new Map(richDetails().map((file) => [file.path, file]));
  return (path) => {
    const file = files.get(path);
    if (!file) throw new Error(`No detail for ${path}`);
    return file;
  };
}

test("the view that the reader left stays at a switch to another screen, and Fit then fits the new screen", async (t) => {
  const { handle, mounts, nextFrame, viewer, views } = await stageViewer(
    t,
    HOME,
  );
  const fitted = views.at(-1)?.view;
  assert.ok(fitted);
  act(() => mounts[0]!.onEvent!({ type: "canvas-key", key: "zoom-out" }));
  nextFrame();
  const moved = views.at(-1)?.view;
  assert.equal(moved?.zoom, 0.8);

  await act(async () => {
    handle.current!.select({ screenPath: EMPTY });
    await flush();
  });
  nextFrame();
  const kept = views.at(-1)?.view;
  assert.deepEqual(kept && { zoom: kept.zoom, x: kept.x, y: kept.y }, {
    zoom: moved.zoom,
    x: moved.x,
    y: moved.y,
  });
  assert.equal(kept?.frame.screenPath, EMPTY);

  fireEvent.click(
    within(viewer.getByRole("group", { name: "Zoom" })).getByRole("button", {
      name: "Fit",
    }),
  );
  nextFrame();
  const fit = views.at(-1)?.view;
  assert.deepEqual(fit && { zoom: fit.zoom, x: fit.x, y: fit.y }, {
    zoom: fitted.zoom,
    x: fitted.x,
    y: fitted.y,
  });
});

test("the host hears at the switch that nothing stays selected, and the old screen's marker is in another view", async (t) => {
  const instance = { ...DESKTOP, key: RICH_INSTANCE };
  const { handle, markers, mounts, selections, viewer } = await stageViewer(
    t,
    HOME,
    false,
    false,
    {
      detail: details(),
      markers: [{ id: "note", instance, content: <span>Note</span> }],
    },
  );
  fireEvent.click(viewer.getByRole("tab", { name: "Inspect" }));
  const home = mounts.find(
    ({ url }) =>
      url.pathname.includes("/home/") && url.href.includes("desktop"),
  );
  assert.ok(home?.onEvent);
  await act(async () => {
    home.onEvent!({ type: "click", key: RICH_INSTANCE, boxes: [] });
    await flush();
  });
  assert.equal(selections.at(-1)?.key, RICH_INSTANCE);
  assert.equal(markers.at(-1)?.[0]?.cause === "other-view", false);

  await act(async () => {
    handle.current!.select({ screenPath: EMPTY });
    await flush();
  });
  assert.equal(selections.at(-1), null);
  assert.deepEqual(markers.at(-1), [
    { id: "note", status: "unavailable", cause: "other-view" },
  ]);
});

test("after a host's move of the view, the next screen opens fitted, as before", async (t) => {
  const { handle, nextFrame, views } = await stageViewer(t, HOME);
  const fitted = views.at(-1)?.view;
  assert.ok(fitted);
  act(() =>
    handle.current!.setStageView({ frame: DESKTOP, zoom: 2, x: 100, y: 200 }),
  );
  nextFrame();
  await act(async () => {
    handle.current!.select({ screenPath: EMPTY });
    await flush();
  });
  nextFrame();
  const opened = views.at(-1)?.view;
  assert.deepEqual(opened && { zoom: opened.zoom, x: opened.x, y: opened.y }, {
    zoom: fitted.zoom,
    x: fitted.x,
    y: fitted.y,
  });
  assert.equal(opened?.frame.screenPath, EMPTY);
});
