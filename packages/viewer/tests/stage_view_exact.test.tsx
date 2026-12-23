import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { DESKTOP, HOME, stageViewer } from "./stage_presence_fixture.js";

test("an exact view of a hidden desktop frame leaves the compact mobile stage in Fit", async (t) => {
  const { handle, measureStage, nextFrame, room, views } = await stageViewer(
    t,
    HOME,
    false,
    true,
  );
  const mobile = { ...DESKTOP, viewport: "mobile" } as const;
  const initial = views.at(-1)?.view;
  assert.deepEqual(initial?.frame, mobile);
  const count = views.length;
  const target = { frame: DESKTOP, zoom: 2, x: 100, y: 200 };
  act(() => handle.current!.setStageView(target, { exactFrame: true }));
  nextFrame();
  assert.deepEqual(views.slice(count), []);

  room.width = 260;
  measureStage();
  nextFrame();
  assert.equal(views.length, count + 1);
  assert.equal(views.at(-1)?.reader, false);
  assert.ok(views.at(-1)!.view!.zoom < initial!.zoom);

  act(() =>
    handle.current!.setStageView(
      { ...target, frame: mobile },
      { exactFrame: true },
    ),
  );
  nextFrame();
  assert.deepEqual(views.at(-1), {
    view: { ...target, frame: mobile },
    reader: false,
  });
});

test("a view above the sheet places its point in the middle of the free canvas", async (t) => {
  const { handle, nextFrame, views } = await stageViewer(t, HOME, false, true);
  const boxes: Record<string, { top: number; bottom: number }> = {
    "mbk-canvas-stage": { top: 48, bottom: 848 },
    "mbk-entry-bar": { top: 48, bottom: 100 },
  };
  t.mock.method(
    Element.prototype,
    "getBoundingClientRect",
    function (this: Element) {
      const name = [...this.classList].find((name) => name in boxes);
      const { top, bottom } = (name && boxes[name]) || { top: 0, bottom: 0 };
      return new DOMRect(0, top, name ? 420 : 0, bottom - top);
    },
  );
  const frame = { ...DESKTOP, viewport: "mobile" } as const;
  const target = { frame, zoom: 1, x: 100, y: 200 };
  const place = (y: number) => {
    act(() =>
      handle.current!.setStageView(
        { ...target, y },
        { exactFrame: true, aboveSheet: true },
      ),
    );
    nextFrame();
    return views.at(-1)?.view;
  };
  assert.deepEqual(place(200), target, "a closed sheet covers nothing");

  // The sheet's area is not laid out here, so its own top stands at 334.
  boxes["mbk-float"] = { top: 334, bottom: 848 };
  // The free canvas spans y 100 to 334, 231px above the stage's centre.
  assert.deepEqual(place(300), { ...target, y: 300 + 231 });
});
