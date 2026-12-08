/**
 * The hover outline over two canvas frames: each frame sends its own
 * events, so the exit of the frame that the pointer left can come after the
 * first hover of the frame that it entered, and only the exit of the frame
 * under the pointer ends the outline.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { CanvasHoverReader } from "../src/shell/canvas_hover_reader.js";

import { flush } from "./data_fakes.js";
import {
  addFrame,
  atMapUrl,
  elementRegistry,
} from "./frame_elements_fixture.js";
import { checkedPage } from "./layers_fixture.js";
import { TITLES } from "./layers_pages_fixture.js";

test("the late exit of the frame that the pointer left keeps the outline of the frame that it entered, and that frame's own exit ends it", async (t) => {
  const page = checkedPage();
  const action = page.usage.instances[1]!.key;
  const { registry } = elementRegistry((url) => atMapUrl(url, page.map));
  const left = addFrame(registry, { usage: page.usage }).session;
  const entered = addFrame(registry, { usage: page.usage }).session;
  const reader = new CanvasHoverReader(registry);
  t.after(reader.connect());
  reader.update({
    mode: "inspect",
    selected: undefined,
    sessions: new Map([
      ["light", left],
      ["dark", entered],
    ]),
    titles: TITLES,
    wide: true,
  });
  const box = { x: 5, y: 6, width: 70, height: 20 };
  registry.emit(left, { type: "hover", key: action, boxes: [box] });
  registry.emit(entered, { type: "hover", key: action, boxes: [box] });
  registry.emit(left, { type: "hover", key: null, boxes: [] });
  await flush();
  const outline = { kind: "instance", name: "Action", box };
  assert.deepEqual(reader.snapshot(), { frame: "dark", ...outline });
  registry.emit(entered, { type: "hover", key: null, boxes: [] });
  assert.equal(reader.snapshot(), undefined);
});
