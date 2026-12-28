import assert from "node:assert/strict";
import test from "node:test";

import { act, fireEvent, within } from "@testing-library/react";

import type { FrameEvent } from "@mokly/frame";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";

import {
  ActiveCanvas,
  activeCanvas,
  dims,
  frames,
  twoPlans,
} from "./canvas_active_frame_fixture.js";
import {
  fakeAdapter,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import { flush } from "./data_fakes.js";

test("a frame forwards its plain wheel and the others dim once a press in its document makes it the active frame", async (t) => {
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
    // No frame is active on arrival, so both documents forward the wheel,
    // and no frame dims.
    assert.deepEqual(
      mounts.map((mount) => mount.canvasScroll),
      [true, true],
    );
    assert.deepEqual(dims(view.container), [false, false]);
    emit(0, { type: "canvas-press" });
    assert.deepEqual(scrolls, [[false], []]);
    assert.deepEqual(dims(view.container), [false, true]);
    // A press in another frame moves the active frame there.
    emit(1, { type: "canvas-press" });
    assert.deepEqual(scrolls, [[false, true], [false]]);
    assert.deepEqual(dims(view.container), [true, false]);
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
    act(() => activeCanvas.end());
    assert.deepEqual(scrolls, [
      [false, true, false, true],
      [false, true],
    ]);
    assert.deepEqual(dims(view.container), [false, false]);
  } finally {
    view.unmount();
  }
});

test("a selected frame mounts as the active frame, and every frame of the compact layout is active and clear", async (t) => {
  registerDom(t);
  const [first, second] = twoPlans();
  for (const [plans, compact, expected, dimmed] of [
    [
      [{ ...first, selected: true }, second],
      false,
      [false, true],
      [false, true],
    ],
    [
      [{ ...first, selected: true }, second],
      true,
      [false, false],
      [false, false],
    ],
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
      assert.deepEqual(dims(view.container), dimmed);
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

test("the active frame belongs to its entry, so a frame of the next entry with its key is not active, also after a return to the first entry", async (t) => {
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
    assert.deepEqual(dims(view.container), [false, true]);
    view.rerender(node("two"));
    await act(flush);
    assert.deepEqual(scrolls, [[false, true], []]);
    assert.deepEqual(dims(view.container), [false, false]);
    // Back to the first entry, with no press on the second: no frame is
    // active, so each frame forwards the wheel and none dims.
    view.rerender(node("one"));
    await act(flush);
    assert.deepEqual(
      mounts.map((mount) => mount.canvasScroll),
      [true, true],
    );
    assert.deepEqual(scrolls, [[false, true], []]);
    assert.deepEqual(dims(view.container), [false, false]);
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
    const before = activeCanvas.contexts.at(-1);
    emit({ type: "canvas-press" });
    assert.equal(activeCanvas.contexts.at(-1), before);
    const inspection = activeCanvas.registry!.inspection;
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

test("Escape on a control of the catalogue's search row keeps the active frame", async (t) => {
  registerDom(t);
  const plans = twoPlans();
  const { adapter, mounts, scrolls } = fakeAdapter();
  const view = renderInShell(
    adapter,
    plans[0].entry.path,
    <ActiveCanvas>
      {frames(plans)}
      <div data-mokly-search-row="">
        <button type="button">In the row</button>
      </div>
      <button type="button">Outside the row</button>
    </ActiveCanvas>,
  );
  const escape = (name: string) =>
    fireEvent.keyDown(within(view.container).getByRole("button", { name }), {
      key: "Escape",
    });
  try {
    await act(flush);
    act(() => mounts[0]!.onEvent!({ type: "canvas-press" }));
    escape("In the row");
    assert.deepEqual(scrolls, [[false], []]);
    escape("Outside the row");
    assert.deepEqual(scrolls, [[false, true], []]);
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

test("Escape ends the active frame from a focused checkbox or radio and stays with a text input", async (t) => {
  registerDom(t);
  const plans = twoPlans();
  const { adapter, mounts } = fakeAdapter();
  const view = renderInShell(
    adapter,
    plans[0].entry.path,
    <ActiveCanvas>{frames(plans)}</ActiveCanvas>,
  );
  try {
    await act(flush);
    for (const [type, expected] of [
      ["text", [false, true]],
      ["checkbox", [false, false]],
      ["radio", [false, false]],
    ] as const) {
      act(() => mounts[0]!.onEvent!({ type: "canvas-press" }));
      assert.deepEqual(dims(view.container), [false, true]);
      const input = document.createElement("input");
      input.type = type;
      view.container.firstElementChild!.append(input);
      input.focus();
      assertSameElement(document.activeElement, input);
      const escape = new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        key: "Escape",
      });
      act(() => input.dispatchEvent(escape));
      assert.deepEqual(dims(view.container), expected, type);
      assert.equal(escape.defaultPrevented, false, type);
      input.remove();
    }
  } finally {
    view.unmount();
  }
});
