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
import { BADGE, COPY_MAP, renderCopies } from "./copy_selection_fixture.js";
import { flush } from "./data_fakes.js";
import { inst, instance, ranges, root } from "./layers_fixture.js";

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

test("Escape from inside a frame steps a nested instance up to the instance that holds it, then clears an outermost one", async (t) => {
  registerDom(t);
  const [base] = canvasPlans("components/action");
  assert.ok(base?.preview?.usage);
  // The component page's root range holds a Toolbar, which holds an Icon.
  const [toolbar, icon] = ["a", "b"].map((digit) => digit.repeat(64)) as [
    string,
    string,
  ];
  const usage = {
    ...base.preview.usage,
    instances: [
      instance(toolbar, "components/toolbar", "top"),
      instance(icon, "components/icon", "glyph", toolbar),
    ],
    slots: [],
    ranges: ranges([root()], [inst(toolbar), 0], [inst(icon), 1]),
  };
  const plan = { ...base, preview: { ...base.preview, usage } };
  const { adapter, mounts } = fakeAdapter();
  const seen: Seen = {};
  const view = renderInShell(
    adapter,
    plan.entry.path,
    <Root plan={plan}>
      <Selection mode="inspect" plans={[plan]} seen={seen} />
    </Root>,
  );
  const escape = () =>
    act(() => mounts[0]!.onEvent!({ type: "canvas-key", key: "escape" }));
  try {
    await act(flush);
    act(() => seen.selection!.selectInstance(plan.key, icon, false));
    const selected = { kind: "instance", frame: plan.key } as const;
    assert.deepEqual(seen.selection!.state.selected, {
      ...selected,
      key: icon,
      copy: "r-2",
    });
    escape();
    assert.deepEqual(seen.selection!.state.selected, {
      ...selected,
      key: toolbar,
      copy: "r-1",
    });
    assert.equal(seen.selection!.state.reveal, 1);
    // The root range is no instance, and a set's frame does not stay.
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

test("Escape from inside a frame steps a selected element up with the frame's checked map", async (t) => {
  const copies = await renderCopies(t, async () => [], "", COPY_MAP);
  const { escape, plan, registry, seen, session } = copies;
  assert.equal((await registry.elements.prepare(session)).kind, "ready");
  act(() =>
    seen.dispatch!({
      type: "select",
      generation: session.generation,
      selected: { kind: "element", frame: plan.key, element: 2 },
      reveal: false,
    }),
  );
  // The `b` of the Badge's second copy is a top element of that copy.
  escape();
  assert.deepEqual(seen.picks!.state.selected, {
    kind: "instance",
    frame: plan.key,
    key: BADGE,
    copy: "r-5",
  });
});
