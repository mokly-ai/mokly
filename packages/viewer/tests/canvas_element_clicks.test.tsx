/**
 * The clicks of a frame in Inspect, under the element selection's "Clicks":
 * the innermost component under the pointer decides each click, a later
 * click selects the element under the pointer only when that component
 * holds it, a click outside every component selects its element once the
 * frame's runtime check passed, and Highlight components and a host pick
 * keep their own rules. On a frame whose ready usage is malformed, a click in
 * the Browse tab and in Inspect throws nothing, and the later listeners of the
 * frame's events hear it.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { FrameEvent } from "@mokly/frame";

import { flush } from "./data_fakes.js";
import {
  ACTION,
  MALFORMED_USAGE,
  renderElementCanvas,
  TOOLBAR,
} from "./element_canvas_fixture.js";
import { deferred } from "./frame_inspection_fixture.js";

const click = (key: string | null, element: number) =>
  ({ type: "click", key, boxes: [], element }) as const;

test("the first click selects the component under the pointer, a later click selects an element that it holds, and a click on its own text keeps the selection", async (t) => {
  const canvas = await renderElementCanvas(t);
  const { emit, plan, registry, selected, session } = canvas;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  const frame = plan.key;
  const toolbar = { kind: "instance", frame, key: TOOLBAR, copy: "r-0" };
  emit(click(TOOLBAR, 1));
  assert.deepEqual(selected(), toolbar);
  emit(click(TOOLBAR, 1));
  assert.deepEqual(selected(), { kind: "element", frame, element: 1 });
  // The Toolbar's own text stands in `main`, which the Toolbar does not hold.
  emit(click(TOOLBAR, 0));
  assert.deepEqual(selected(), { kind: "element", frame, element: 1 });
  // The Action inside the Toolbar decides its click.
  emit(click(ACTION, 3));
  assert.deepEqual(selected(), {
    kind: "instance",
    frame,
    key: ACTION,
    copy: "r-2",
  });
  emit(click(ACTION, 3));
  assert.deepEqual(selected(), { kind: "element", frame, element: 3 });
  // The paragraph in the Toolbar's slot belongs to the Toolbar, which the
  // selected button's Action does not hold, so the Toolbar takes the click.
  emit(click(TOOLBAR, 2));
  assert.deepEqual(selected(), toolbar);
});

test("a click outside every component selects its element once the frame's runtime check passed, and a click that follows a link takes its selection back", async (t) => {
  const check = deferred<void>();
  const canvas = await renderElementCanvas(t, { check: () => check.promise });
  const { emit, plan, registry, selected, session } = canvas;
  const prepared = registry.elements.prepare(session);
  await act(flush);
  assert.equal(registry.elements.getState(session).kind, "pending");
  emit(click(null, 0));
  assert.equal(selected(), undefined);
  check.resolve();
  await act(() => prepared);
  emit(click(null, 0));
  const main = { kind: "element", frame: plan.key, element: 0 };
  assert.deepEqual(selected(), main);
  // On a mount without the Inspect state, the click on the button follows
  // its link, and the navigation takes the click's selection back.
  t.mock.method(window, "open", () => null);
  emit(click(ACTION, 3));
  assert.equal(selected()?.kind, "instance");
  emit({
    type: "navigation",
    navigation: {
      screenPath: "components/action",
      target: { kind: "self" },
      activation: "modified",
    },
  });
  assert.deepEqual(selected(), main);
});

test("a navigation takes back only the selection of its own click: after a click that keeps the selection, or that a host pick takes, the earlier click's selection stays", async (t) => {
  const canvas = await renderElementCanvas(t);
  const { emit, plan, registry, selected, session } = canvas;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  t.mock.method(window, "open", () => null);
  const navigation = {
    type: "navigation",
    navigation: {
      screenPath: "components/action",
      target: { kind: "self" },
      activation: "modified",
    },
  } as const;
  const frame = plan.key;
  emit(click(TOOLBAR, 1));
  // The Toolbar's own text stands in `main`, so its click keeps the
  // selection, and the navigation that follows it takes nothing back.
  emit(click(TOOLBAR, 0));
  emit(navigation);
  assert.deepEqual(selected(), {
    kind: "instance",
    frame,
    key: TOOLBAR,
    copy: "r-0",
  });
  emit(click(TOOLBAR, 1));
  const element = { kind: "element", frame, element: 1 };
  assert.deepEqual(selected(), element);
  // A host pick takes the click on the Action.
  act(() => void registry.inspection.claim("pick"));
  emit(click(ACTION, 3));
  emit(navigation);
  assert.deepEqual(selected(), element);
});

test("while Highlight components is on a click selects components only, and a host pick takes the click", async (t) => {
  const canvas = await renderElementCanvas(t);
  const { emit, plan, registry, selected, session } = canvas;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  const toolbar = {
    kind: "instance",
    frame: plan.key,
    key: TOOLBAR,
    copy: "r-0",
  };
  const highlight = registry.inspection.claim("workspace");
  emit(click(TOOLBAR, 1));
  emit(click(TOOLBAR, 1));
  assert.deepEqual(selected(), toolbar);
  emit(click(null, 0));
  assert.deepEqual(selected(), toolbar);
  registry.inspection.release(highlight);
  registry.inspection.claim("pick");
  emit(click(ACTION, 3));
  assert.deepEqual(selected(), toolbar);
});

for (const { mode, tab } of [
  { mode: "browse", tab: "the Browse tab" },
  { mode: "inspect", tab: "Inspect" },
] as const)
  test(`on a frame whose ready usage is malformed, a click in ${tab} throws nothing and reaches a later listener of the frame's events`, async (t) => {
    const canvas = await renderElementCanvas(t, { mode });
    const { emit, registry, session } = canvas;
    session.usage = MALFORMED_USAGE;
    const heard: FrameEvent["type"][] = [];
    t.after(
      registry.subscribeEvents((_session, event) => {
        heard.push(event.type);
      }),
    );
    assert.doesNotThrow(() => emit(click(ACTION, 3)));
    assert.deepEqual(heard, ["click"]);
  });
