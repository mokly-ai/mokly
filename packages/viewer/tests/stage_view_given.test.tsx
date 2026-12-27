import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import {
  DESKTOP,
  HOME,
  HOME_NAMES,
  stageViewer,
} from "./stage_presence_fixture.js";

test("a stage with its centre on half a pixel reports the host's view as given until its layout changes", async (t) => {
  const { handle, measureStage, nextFrame, room, views } = await stageViewer(
    t,
    HOME,
  );
  room.width = 1801;
  room.height = 1101;
  measureStage();
  nextFrame();
  const target = { frame: DESKTOP, zoom: 1, x: 400, y: 201 };
  act(() => handle.current!.setStageView(target));
  nextFrame();
  assert.deepEqual(views.at(-1), {
    view: { ...target, ...HOME_NAMES },
    reader: false,
  });

  room.width = 1811;
  measureStage();
  nextFrame();
  assert.deepEqual(views.at(-1), {
    view: { ...target, x: 404.5, y: 200.5, ...HOME_NAMES },
    reader: false,
  });
});
