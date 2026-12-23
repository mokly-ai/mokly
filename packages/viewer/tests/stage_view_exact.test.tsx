import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import {
  DESKTOP,
  HOME,
  HOME_NAMES,
  stageViewer,
} from "./stage_presence_fixture.js";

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
    view: { ...target, frame: mobile, ...HOME_NAMES },
    reader: false,
  });
});
