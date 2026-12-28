import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { act } from "@testing-library/react";
import type { ReactNode } from "react";

import { DESKTOP_FRAME_SIZE } from "../src/shell/canvas_frame_size.js";
import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import type { CanvasMode } from "../src/shell/canvas_modes.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "../src/shell/frame_registry.js";
import { useShellRoot } from "../src/shell/root_context.js";
import { useShellStore, type ShellStore } from "../src/shell/store_context.js";
import {
  useCanvasSelection,
  useCanvasSelectionState,
  type WorkspaceCanvasSelection,
} from "../src/shell/use_canvas_selection.js";
import type { WorkspaceData } from "../src/shell/workspace_data.js";
import { useWorkspaceSelection } from "../src/shell/workspace_selection_view.js";

import {
  canvasPlans,
  fakeAdapter,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";
import { workspace } from "./canvas_workspace_fixture.js";
import { flush } from "./data_fakes.js";
import { NO_EDITS } from "./layers_input_fixture.js";

const PATH = "components/action";

/** What the test reads of the workspace after each step. */
interface Seen {
  picks?: WorkspaceCanvasSelection;
  registry?: ShellFrameRegistry | undefined;
  store?: ShellStore;
  views?: ReturnType<typeof useWorkspaceSelection>;
}

/** The Action's variant set: its canvas selection and what the canvas shows. */
function Workspace({
  data,
  mode,
  plans,
  seen,
}: {
  data: WorkspaceData;
  mode: CanvasMode;
  plans: readonly CanvasFramePlan[];
  seen: Seen;
}) {
  const [state, dispatch] = useCanvasSelectionState("entry", undefined);
  const picks = useCanvasSelection({
    dispatch,
    mode: () => mode,
    plans,
    routed: {
      compact: false,
      path: PATH,
      preview: "light",
      savedVariant: false,
      scheme: "light",
    },
    set: true,
    state,
  });
  seen.picks = picks;
  seen.registry = useOptionalShellFrameRegistry();
  seen.store = useShellStore();
  seen.views = useWorkspaceSelection({
    comparing: mode === "compare",
    owner: "entry",
    data,
    frames: plans,
    chooseFrame: (frame) => picks.selectFrame(frame.key),
    picks,
    edited: NO_EDITS,
    previewViews: [],
    tab: mode === "compare" ? "browse" : mode,
    wide: true,
  });
  return null;
}

/** The root of an embedded shell around the first frame of the set. */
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

/** Render the set's workspace in a mode, with its first frame mounted. */
function workspaceInShell(t: TestContext) {
  registerDom(t);
  const plans = canvasPlans(PATH);
  const [plan] = plans;
  assert.ok(plan);
  const data = workspace(PATH, true);
  const seen: Seen = {};
  const node = (mode: CanvasMode) => (
    <Root plan={plan}>
      <Workspace data={data} mode={mode} plans={plans} seen={seen} />
    </Root>
  );
  const view = renderInShell(fakeAdapter().adapter, PATH, node("inspect"));
  return { node, plan, seen, view };
}

test("the Browse tab draws and clears only a selected frame, Inspect every selection, and a compare mode none, a frame's label selects outside a compare mode, and a click on a frame selects in Inspect only", async (t) => {
  const { node, plan, seen, view } = workspaceInShell(t);
  // For each tab and selection: whether the canvas marks the frame, which
  // lights its label and makes it active, whether it draws the selection
  // over the frames, whether the empty canvas clears the selection, whether
  // a frame's label selects its frame, and whether a click on an instance in
  // the frame's page selects that instance.
  const cases = [
    {
      mode: "browse",
      kind: "frame",
      marked: true,
      drawn: true,
      clears: true,
      label: true,
      clicks: false,
    },
    {
      mode: "inspect",
      kind: "frame",
      marked: true,
      drawn: true,
      clears: true,
      label: true,
      clicks: true,
    },
    {
      mode: "compare",
      kind: "frame",
      marked: false,
      drawn: false,
      clears: false,
      label: false,
      clicks: false,
    },
    {
      mode: "browse",
      kind: "instance",
      marked: false,
      drawn: false,
      clears: false,
      label: true,
      clicks: false,
    },
    {
      mode: "inspect",
      kind: "instance",
      marked: true,
      drawn: true,
      clears: true,
      label: true,
      clicks: true,
    },
  ] as const;
  try {
    await act(flush);
    const [session] = seen.registry!.values();
    assert.ok(session);
    for (const { kind, mode, ...expected } of cases) {
      view.rerender(node(mode));
      act(() =>
        kind === "frame"
          ? seen.picks!.selectFrame(plan.key)
          : seen.picks!.selectInstance(plan.key, "toolbar", false),
      );
      const views = seen.views!;
      const frame = views.frames.find((item) => item.key === plan.key);
      act(() => views.canvas.onEmptyClick?.());
      const clears = seen.picks!.state.selected === undefined;
      act(() =>
        seen.registry!.emit(session, {
          type: "click",
          key: "clicked",
          boxes: [],
        }),
      );
      const selected = seen.picks!.state.selected;
      assert.deepEqual(
        {
          marked: frame?.selected,
          drawn: views.canvas.overlay !== undefined,
          clears,
          label: views.canvas.onFrameSelect !== undefined,
          clicks: selected?.kind === "instance" && selected.key === "clicked",
        },
        expected,
        `${kind} in ${mode}`,
      );
    }
  } finally {
    view.unmount();
  }
});

test("the hover outline under a resting pointer shows in Inspect, and a new render in the Browse tab, then in a compare mode, shows none", async (t) => {
  const { node, seen, view } = workspaceInShell(t);
  try {
    await act(flush);
    const [session] = seen.registry!.values();
    assert.ok(session);
    const box = { x: 5, y: 6, width: 70, height: 20 };
    act(() =>
      seen.registry!.emit(session, {
        type: "hover",
        key: "toolbar",
        boxes: [box],
      }),
    );
    await act(flush);
    // Without a selection, the canvas draws only the outline over a frame.
    const outlined = [seen.views!.canvas.overlay !== undefined];
    for (const mode of ["browse", "compare"] as const) {
      view.rerender(node(mode));
      outlined.push(seen.views!.canvas.overlay !== undefined);
    }
    assert.deepEqual(outlined, [true, false, false]);
  } finally {
    view.unmount();
  }
});

test("a highlight label selects its instance and selects Inspect from the Browse tab, also in a compare mode", async (t) => {
  const { node, plan, seen, view } = workspaceInShell(t);
  try {
    await act(flush);
    const [session] = seen.registry!.values();
    assert.ok(session);
    for (const mode of ["browse", "compare"] as const) {
      act(() => seen.store!.setPanelTab("browse"));
      view.rerender(node(mode));
      act(() => seen.picks!.clear());
      act(() =>
        seen.views!.selectLabel!({
          copy: "r-1",
          id: "toolbar",
          key: "toolbar",
          left: 0,
          session,
          text: "Toolbar",
          top: 0,
        }),
      );
      assert.deepEqual(
        seen.picks!.state.selected,
        { kind: "instance", frame: plan.key, key: "toolbar", copy: undefined },
        mode,
      );
      assert.equal(seen.store!.state.panelTab, "inspect", mode);
    }
  } finally {
    view.unmount();
  }
});
