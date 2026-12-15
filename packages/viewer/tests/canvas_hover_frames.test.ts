/**
 * The hover outline over two canvas frames: each frame sends its own
 * events, so the exit of the frame that the pointer left can come after the
 * first hover of the frame that it entered, and only the exit of the frame
 * under the pointer ends the outline. Of the `geometry` events, too, only one
 * of that frame ends it.
 */

import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { CanvasHoverReader } from "../src/shell/canvas_hover_reader.js";

import { flush } from "./data_fakes.js";
import {
  addFrame,
  elementMount,
  elementRegistry,
} from "./frame_elements_fixture.js";
import { listedPage } from "./layers_fixture.js";
import { TITLES } from "./layers_pages_fixture.js";

/** The box of the page's Action, which a hover over it carries. */
const BOX = { x: 5, y: 6, width: 70, height: 20 };

/**
 * The outline's reader over the frames `light` and `dark` of one page, in
 * Inspect with no selection, and the key of the page's Action.
 */
function twoFrames(t: TestContext) {
  const page = listedPage();
  const action = page.usage.instances[1]!.key;
  const { registry } = elementRegistry();
  const frame = () =>
    addFrame(registry, {
      mounted: elementMount(async () => page.list),
      usage: page.usage,
    }).session;
  const light = frame();
  const dark = frame();
  const reader = new CanvasHoverReader(registry);
  t.after(reader.connect());
  reader.update({
    mode: "inspect",
    selected: undefined,
    sessions: new Map([
      ["light", light],
      ["dark", dark],
    ]),
    titles: TITLES,
    wide: true,
  });
  return { action, dark, light, reader, registry };
}

test("the late exit of the frame that the pointer left keeps the outline of the frame that it entered, and that frame's own exit ends it", async (t) => {
  const { action, dark: entered, light: left, reader, registry } = twoFrames(t);
  registry.emit(left, { type: "hover", key: action, boxes: [BOX] });
  registry.emit(entered, { type: "hover", key: action, boxes: [BOX] });
  registry.emit(left, { type: "hover", key: null, boxes: [] });
  await flush();
  const outline = { kind: "instance", name: "Action", box: BOX };
  assert.deepEqual(reader.snapshot(), { frame: "dark", ...outline });
  registry.emit(entered, { type: "hover", key: null, boxes: [] });
  assert.equal(reader.snapshot(), undefined);
});

test("a geometry event of the other frame keeps the outline, and one of the outline's own frame ends it", async (t) => {
  const { action, dark, light, reader, registry } = twoFrames(t);
  registry.emit(dark, { type: "hover", key: action, boxes: [BOX] });
  await flush();
  const outline = { frame: "dark", kind: "instance", name: "Action", box: BOX };
  assert.deepEqual(reader.snapshot(), outline);
  registry.emit(light, { type: "geometry" });
  await flush();
  assert.deepEqual(reader.snapshot(), outline);
  registry.emit(dark, { type: "geometry" });
  assert.equal(reader.snapshot(), undefined);
});
