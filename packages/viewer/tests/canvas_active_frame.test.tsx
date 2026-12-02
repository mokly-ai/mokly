import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";
import type { ReactNode } from "react";

import type { FrameEvent } from "@mokly/frame";

import {
  CanvasActiveFrameContext,
  useCanvasActiveFrame,
  type CanvasActiveFrame,
} from "../src/shell/canvas_active_frame.js";
import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "../src/shell/frame_registry.js";
import { useShellRoot } from "../src/shell/root_context.js";

import {
  canvasPlans,
  fakeAdapter,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import { flush } from "./data_fakes.js";

/** Ends the active frame, as a click on the empty canvas does. */
let endActive: () => void = () => {};

/** The active frame's context of each render, the last one last. */
const contexts: CanvasActiveFrame[] = [];

/** The frame registry of the shell, which holds Highlight components. */
let registry: ShellFrameRegistry | undefined;

/** A canvas's active frame around its frames, outside the canvas stage. */
function ActiveCanvas({
  children,
  compact = false,
  path = "product/browse/home",
}: {
  children: ReactNode;
  compact?: boolean;
  path?: string;
}) {
  const active = useCanvasActiveFrame(compact, path);
  const root = useShellRoot();
  registry = useOptionalShellFrameRegistry();
  endActive = active.end;
  contexts.push(active.context);
  // The shell's root hears the Escape that a frame forwards.
  return (
    <div ref={root?.ref}>
      <CanvasActiveFrameContext value={active.context}>
        {children}
      </CanvasActiveFrameContext>
    </div>
  );
}

/** The live frames of a screen, each with its own key. */
function frames(plans: readonly CanvasFramePlan[]) {
  return plans.map((plan) => (
    <CanvasLiveFrame
      hasDarkFragments={false}
      key={plan.key}
      plan={plan}
      size={DESKTOP_FRAME_SIZE}
    />
  ));
}

/** The first two frames of the fixture's screen. */
function twoPlans(): [CanvasFramePlan, CanvasFramePlan] {
  const [first, second] = canvasPlans("product/browse/home");
  assert.ok(first && second);
  return [first, second];
}

test("a frame forwards its plain wheel until a press in its document makes it the active frame", async (t) => {
  registerDom(t);
  const plans = twoPlans();
  const { adapter, mounts, scrolls } = fakeAdapter();
  const view = renderInShell(
    adapter,
    plans[0].entry.path,
    <ActiveCanvas>{frames(plans)}</ActiveCanvas>,
  );
  const emit = (index: number, event: FrameEvent) =>
    act(() => mounts[index]!.onEvent!(event));
  try {
    await act(flush);
    assert.equal(mounts.length, 2);
    // No frame is active on arrival, so both documents forward the wheel.
    assert.deepEqual(
      mounts.map((mount) => mount.canvasScroll),
      [true, true],
    );
    emit(0, { type: "canvas-press" });
    assert.deepEqual(scrolls, [[false], []]);
    // A press in another frame moves the active frame there.
    emit(1, { type: "canvas-press" });
    assert.deepEqual(scrolls, [[false, true], [false]]);
    // Focus by the pointer leaves the active frame where it is, and a move
    // into a document by Tab, which shows focus, activates its frame.
    emit(0, { type: "canvas-focus", visible: false });
    assert.deepEqual(scrolls, [[false, true], [false]]);
    emit(0, { type: "canvas-focus", visible: true });
    assert.deepEqual(scrolls, [
      [false, true, false],
      [false, true],
    ]);
    // A blur keeps the active frame, and the end of it, such as a click on
    // the empty canvas, makes every frame forward the wheel again.
    emit(0, { type: "canvas-blur" });
    act(() => endActive());
    assert.deepEqual(scrolls, [
      [false, true, false, true],
      [false, true],
    ]);
  } finally {
    view.unmount();
  }
});

test("a selected frame mounts as the active frame, and every frame of the compact layout is active", async (t) => {
  registerDom(t);
  const [first, second] = twoPlans();
  for (const [plans, compact, expected] of [
    [[{ ...first, selected: true }, second], false, [false, true]],
    [[first, second], true, [false, false]],
  ] as const) {
    const { adapter, mounts } = fakeAdapter();
    const view = renderInShell(
      adapter,
      first.entry.path,
      <ActiveCanvas compact={compact}>{frames(plans)}</ActiveCanvas>,
    );
    try {
      await act(flush);
      assert.deepEqual(
        mounts.map((mount) => mount.canvasScroll),
        expected,
      );
    } finally {
      view.unmount();
    }
  }
});

test("a press in another frame keeps the active frame there while the first frame holds the selection", async (t) => {
  registerDom(t);
  const [first, second] = twoPlans();
  const { adapter, mounts, scrolls } = fakeAdapter();
  const view = renderInShell(
    adapter,
    first.entry.path,
    <ActiveCanvas>
      {frames([{ ...first, selected: true }, second])}
    </ActiveCanvas>,
  );
  try {
    await act(flush);
    assert.deepEqual(
      mounts.map((mount) => mount.canvasScroll),
      [false, true],
    );
    act(() => mounts[1]!.onEvent!({ type: "canvas-press" }));
    await act(flush);
    // The selected frame does not take the active frame back.
    assert.deepEqual(scrolls, [[true], [false]]);
  } finally {
    view.unmount();
  }
});

test("the active frame belongs to its entry, so a frame of the next entry with its key is not active", async (t) => {
  registerDom(t);
  const [first, second] = twoPlans();
  const { adapter, mounts, scrolls } = fakeAdapter();
  const node = (path: string) => (
    <ActiveCanvas path={path}>{frames([first, second])}</ActiveCanvas>
  );
  const view = renderInShell(adapter, first.entry.path, node("one"));
  try {
    await act(flush);
    act(() => mounts[0]!.onEvent!({ type: "canvas-press" }));
    assert.deepEqual(scrolls, [[false], []]);
    view.rerender(node("two"));
    await act(flush);
    assert.deepEqual(scrolls, [[false, true], []]);
  } finally {
    view.unmount();
  }
});

test("Escape and a change of layout end the active frame, and an Escape that ends Highlight components keeps it", async (t) => {
  registerDom(t);
  const plans = twoPlans();
  const { adapter, mounts, scrolls } = fakeAdapter();
  const node = (compact: boolean) => (
    <ActiveCanvas compact={compact}>{frames(plans)}</ActiveCanvas>
  );
  const view = renderInShell(adapter, plans[0].entry.path, node(false));
  const emit = (event: FrameEvent) => act(() => mounts[0]!.onEvent!(event));
  try {
    await act(flush);
    emit({ type: "canvas-press" });
    assert.deepEqual(scrolls, [[false], []]);
    // A second press in the active frame changes nothing on the canvas.
    const before = contexts.at(-1);
    emit({ type: "canvas-press" });
    assert.equal(contexts.at(-1), before);
    const inspection = registry!.inspection;
    const claim = inspection.claim("workspace");
    emit({ type: "canvas-key", key: "escape" });
    inspection.release(claim);
    assert.deepEqual(scrolls, [[false], []]);
    emit({ type: "canvas-key", key: "escape" });
    assert.deepEqual(scrolls, [[false, true], []]);
    // The compact layout makes every frame active, and the wide layout after
    // it has no active frame.
    emit({ type: "canvas-press" });
    view.rerender(node(true));
    await act(flush);
    view.rerender(node(false));
    await act(flush);
    assert.deepEqual(scrolls, [
      [false, true, false, true],
      [false, true],
    ]);
  } finally {
    view.unmount();
  }
});

test("a frame outside a canvas asks for no scroll forwarding", async (t) => {
  registerDom(t);
  const [first] = twoPlans();
  const { adapter, mounts } = fakeAdapter();
  const view = renderInShell(adapter, first.entry.path, frames([first]));
  try {
    await act(flush);
    assert.equal(mounts[0]?.canvasScroll, false);
  } finally {
    view.unmount();
  }
});
