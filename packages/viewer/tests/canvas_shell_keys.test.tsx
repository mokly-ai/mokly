/**
 * The shell's keys from inside a canvas frame: Escape clears what the shown
 * tab draws, and a search key moves focus to the search field.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { act } from "@testing-library/react";

import {
  canvasPlans,
  fakeAdapter,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import {
  Root,
  SearchKeys,
  selectionInShell,
} from "./canvas_shell_keys_fixture.js";
import { flush } from "./data_fakes.js";

test("Escape from inside a frame clears a selected frame in Inspect and in the Browse tab, and Highlight components, a host pick and Changes keep it", async (t) => {
  const { escape, node, plan, seen, view } = selectionInShell(t);
  try {
    await act(flush);
    const selected = { kind: "frame", frame: plan.key };
    act(() => seen.selection!.selectFrame(plan.key));
    assert.deepEqual(seen.selection!.state.selected, selected);
    // Escape ends Highlight components or a host pick first.
    const inspection = seen.registry!.inspection;
    for (const kind of ["workspace", "pick"] as const) {
      const claim = inspection.claim(kind);
      escape();
      inspection.release(claim);
      assert.deepEqual(seen.selection!.state.selected, selected, kind);
    }
    // Changes selects nothing, and its Escape keeps Inspect's selection.
    view.rerender(node("changes"));
    escape();
    assert.deepEqual(seen.selection!.state.selected, selected, "Changes");
    view.rerender(node("inspect"));
    escape();
    assert.equal(seen.selection!.state.selected, undefined);
    // The Browse tab draws a selected frame, and its Escape clears it.
    act(() => seen.selection!.selectFrame(plan.key));
    view.rerender(node("browse"));
    escape();
    assert.equal(seen.selection!.state.selected, undefined, "Browse");
  } finally {
    view.unmount();
  }
});

test("the Browse tab keeps an instance that Inspect selected, and only Inspect's Escape clears it", async (t) => {
  const { escape, node, plan, seen, view } = selectionInShell(t);
  try {
    await act(flush);
    const selected = {
      kind: "instance",
      frame: plan.key,
      key: "toolbar",
      copy: undefined,
    };
    act(() => seen.selection!.selectInstance(plan.key, "toolbar", false));
    assert.deepEqual(seen.selection!.state.selected, selected);
    view.rerender(node("browse"));
    escape();
    assert.deepEqual(seen.selection!.state.selected, selected, "Browse");
    view.rerender(node("inspect"));
    escape();
    assert.equal(seen.selection!.state.selected, undefined);
  } finally {
    view.unmount();
  }
});

test("a search key from inside a frame moves focus to the search field, and Escape does not", async (t) => {
  registerDom(t);
  const [plan] = canvasPlans("product/browse/home");
  assert.ok(plan);
  const { adapter, mounts } = fakeAdapter();
  const requests: string[] = [];
  const bar = { current: { focusSearch: () => requests.push("search") } };
  const view = renderInShell(
    adapter,
    plan.entry.path,
    <Root plan={plan}>
      <SearchKeys bar={bar} />
    </Root>,
  );
  try {
    await act(flush);
    for (const key of ["escape", "search"] as const)
      act(() => mounts[0]!.onEvent!({ type: "canvas-key", key }));
    assert.deepEqual(requests, ["search"]);
  } finally {
    view.unmount();
  }
});
