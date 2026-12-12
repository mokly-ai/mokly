/**
 * The Escape action on the canvas selection: a step up on the document that
 * holds the selection, with the frame's listed layers, or a clear.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { MountedFrame } from "@mokly/frame";

import { escapeAction } from "../src/shell/canvas_escape_step.js";
import {
  NO_SELECTION,
  type CanvasSelected,
} from "../src/shell/canvas_selection.js";

import {
  addFrame,
  elementMount,
  elementRegistry,
} from "./frame_elements_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";
import { listedPage } from "./layers_fixture.js";

const frame = "desktop-light";

const instanceOf = (key: string, copy?: string): CanvasSelected => ({
  kind: "instance",
  frame,
  key,
  copy,
});
const elementOf = (element: number): CanvasSelected => ({
  kind: "element",
  frame,
  element,
});

test("an Escape action steps up on the document that holds the selection with its listed layers, and clears on a replaced document", async () => {
  const page = listedPage();
  const { registry } = elementRegistry();
  const { session } = addFrame(registry, {
    mounted: elementMount(async () => page.list),
    usage: page.usage,
  });
  const elements = await registry.elements.prepare(session);
  assert.equal(elements.kind, "ready");
  const [toolbar, action] = page.usage.instances.map(({ key }) => key) as [
    string,
    string,
  ];
  const state = (
    selected: CanvasSelected,
    generation = session.generation,
  ) => ({
    ...NO_SELECTION,
    generation,
    selected,
  });
  const step = (selected: CanvasSelected) => ({
    type: "select",
    generation: session.generation,
    selected,
    reveal: true,
  });
  assert.deepEqual(
    escapeAction(state(instanceOf(action, "r-2")), session, elements),
    step(instanceOf(toolbar, "r-0")),
  );
  // The Action's `button` has the session id 4.
  assert.deepEqual(
    escapeAction(state(elementOf(4)), session, elements),
    step(instanceOf(action, "r-2")),
  );
  assert.deepEqual(
    escapeAction(state(elementOf(4)), session, { kind: "pending" }),
    { type: "clear" },
  );
  assert.deepEqual(
    escapeAction(
      state(instanceOf(action, "r-2"), session.generation - 1),
      session,
      elements,
    ),
    { type: "clear" },
  );
  // A selection without a generation steps up on the frame's document.
  const unset = { ...NO_SELECTION, selected: instanceOf(action, "r-2") };
  assert.equal(unset.generation, undefined);
  assert.deepEqual(
    escapeAction(unset, session, elements),
    step(instanceOf(toolbar, "r-0")),
  );
  // A page that still loads, and usage beyond the inspector's bounds, clear.
  const loading = addFrame(registry, {
    loading: deferred<MountedFrame>().promise,
    usage: page.usage,
  }).session;
  const extra = Array.from({ length: 4094 }, (_, index) => ({
    id: `r-${index + 3}`,
    target: { kind: "slot" as const, slotKey: "d".repeat(64) },
  }));
  const usage = { ...page.usage, ranges: [...page.usage.ranges, ...extra] };
  const beyond = addFrame(registry, { usage }).session;
  for (const other of [loading, beyond])
    assert.deepEqual(
      escapeAction(
        state(instanceOf(action, "r-2"), other.generation),
        other,
        undefined,
      ),
      { type: "clear" },
      other.status,
    );
});
