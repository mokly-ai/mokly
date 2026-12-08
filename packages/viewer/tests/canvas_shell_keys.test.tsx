import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { act } from "@testing-library/react";
import type { ReactNode, RefObject } from "react";

import type { TopBarHandle } from "@mokly/ui/top-bar";

import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import type { CanvasMode } from "../src/shell/canvas_modes.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "../src/shell/frame_registry.js";
import { useShellRoot } from "../src/shell/root_context.js";
import { useSearchKeys } from "../src/shell/search_keys.js";
import {
  useCanvasSelection,
  useCanvasSelectionState,
  type WorkspaceCanvasSelection,
} from "../src/shell/use_canvas_selection.js";

import {
  canvasPlans,
  fakeAdapter,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import { flush } from "./data_fakes.js";

/**
 * The root of an embedded shell, which hears the shell's keys, and a frame
 * inside it, whose document forwards its keys through the fake adapter.
 */
function Root({
  children,
  plan,
}: {
  children: ReactNode;
  plan: CanvasFramePlan;
}) {
  const root = useShellRoot();
  return (
    <div ref={root?.ref}>
      <CanvasLiveFrame
        hasDarkFragments={false}
        plan={plan}
        size={DESKTOP_FRAME_SIZE}
      />
      {children}
    </div>
  );
}

/** What the test reads of the shell after each step. */
interface Seen {
  registry?: ShellFrameRegistry | undefined;
  selection?: WorkspaceCanvasSelection;
}

/** The canvas selection of the Action's variant set, as its workspace holds it. */
function Selection({
  mode,
  plans,
  seen,
}: {
  mode: CanvasMode;
  plans: readonly CanvasFramePlan[];
  seen: Seen;
}) {
  const [state, dispatch] = useCanvasSelectionState(undefined);
  seen.registry = useOptionalShellFrameRegistry();
  seen.selection = useCanvasSelection({
    dispatch,
    mode: () => mode,
    plans,
    routed: {
      compact: false,
      path: "components/action",
      savedVariant: false,
      scheme: "light",
    },
    set: true,
    state,
  });
  return null;
}

/** The top bar's search keys, for a bar that the test gives. */
function SearchKeys({ bar }: { bar: RefObject<TopBarHandle | null> }) {
  useSearchKeys(bar);
  return null;
}

/**
 * Render the Action's first frame with its canvas selection in a mode, and
 * the Escape that the frame's document forwards.
 */
function selectionInShell(t: TestContext) {
  registerDom(t);
  const plans = canvasPlans("components/action").slice(0, 1);
  const [plan] = plans;
  assert.ok(plan);
  const { adapter, mounts } = fakeAdapter();
  const seen: Seen = {};
  const node = (mode: CanvasMode) => (
    <Root plan={plan}>
      <Selection mode={mode} plans={plans} seen={seen} />
    </Root>
  );
  const view = renderInShell(adapter, plan.entry.path, node("inspect"));
  const escape = () =>
    act(() => mounts[0]!.onEvent!({ type: "canvas-key", key: "escape" }));
  return { escape, node, plan, seen, view };
}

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
    const selected = { kind: "instance", frame: plan.key, key: "toolbar" };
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

test("an element-only frame click preserves the canvas selection", async (t) => {
  registerDom(t);
  const [plan] = canvasPlans("components/action");
  assert.ok(plan);
  const { adapter, mounts } = fakeAdapter();
  const seen: Seen = {};
  const view = renderInShell(
    adapter,
    plan.entry.path,
    <Root plan={plan}>
      <Selection mode="inspect" plans={[plan]} seen={seen} />
    </Root>,
  );
  try {
    await act(flush);
    act(() => seen.selection!.selectFrame(plan.key));
    const selected = seen.selection!.state;
    assert.deepEqual(selected.selected, { kind: "frame", frame: plan.key });

    act(() =>
      mounts[0]!.onEvent!({ type: "click", key: null, boxes: [], element: 0 }),
    );

    assert.deepEqual(seen.selection!.state, selected);
  } finally {
    view.unmount();
  }
});
