/**
 * The deadline of a late frame belongs to the page that the frame waits
 * for. A new element for the same page during the wait, such as after a
 * change of the page's document key, keeps the deadline and the late state.
 * Another page starts a new deadline.
 */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act, render } from "@testing-library/react";

import {
  LATE_FRAME_DELAY_MS,
  useFrameLate,
  type LateFrameInput,
} from "../src/shell/frame_late.js";

import { registerDom } from "./canvas_frame_fixture.js";

/** Render one frame's late state, on fake timers. */
function lateFrame(t: TestContext, first: LateFrameInput) {
  // The frame unmounts before the DOM goes.
  let unmount = () => {};
  t.after(() => unmount());
  registerDom(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const states: (string | undefined)[] = [];
  function Frame(props: { frame: LateFrameInput }) {
    states.push(useFrameLate(props.frame, true));
    return null;
  }
  const view = render(<Frame frame={first} />);
  unmount = view.unmount;
  return {
    late: () => states.at(-1),
    show: (frame: LateFrameInput) =>
      act(() => view.rerender(<Frame frame={frame} />)),
    tick: (ms: number) => act(() => t.mock.timers.tick(ms)),
  };
}

const loading = { status: "loading", waiting: false } as const;

test("a new element for the same page during a load keeps the deadline and the late state", (t) => {
  const frame = lateFrame(t, { ...loading, generation: 0, target: "a" });
  frame.tick(600);
  frame.show({ ...loading, generation: 1, target: "a" });
  frame.tick(LATE_FRAME_DELAY_MS - 601);
  assert.equal(frame.late(), undefined);
  frame.tick(1);
  assert.equal(frame.late(), "empty");
  frame.show({ ...loading, generation: 2, target: "a" });
  assert.equal(frame.late(), "empty");
});

test("another page during a load starts a new deadline", (t) => {
  const frame = lateFrame(t, { ...loading, generation: 0, target: "a" });
  frame.tick(600);
  frame.show({ ...loading, generation: 0, target: "b" });
  frame.tick(LATE_FRAME_DELAY_MS - 1);
  assert.equal(frame.late(), undefined);
  frame.tick(1);
  assert.equal(frame.late(), "empty");
});
