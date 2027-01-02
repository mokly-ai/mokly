/**
 * A press on a Layers row while Highlight components is on in Inspect. The
 * press moves the highlight's nested focus, so the frame takes the keys of
 * the new depth under the workspace's own claim, and the press still scrolls
 * the frame's page to the selection.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { act, fireEvent, within } from "@testing-library/react";
import { useMemo, useRef } from "react";

import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import { useOptionalShellFrameRegistry } from "../src/shell/frame_registry.js";
import { useShellRoot } from "../src/shell/root_context.js";
import {
  useCanvasSelection,
  useCanvasSelectionState,
} from "../src/shell/use_canvas_selection.js";
import type { WorkspaceData } from "../src/shell/workspace_data.js";
import { WorkspaceInspect } from "../src/shell/workspace_inspect.js";
import { useWorkspaceInspection } from "../src/shell/workspace_inspection.js";
import type { WorkspaceInspectionResult } from "../src/shell/workspace_inspection_runtime.js";
import { useWorkspaceSelection } from "../src/shell/workspace_selection_view.js";

import { workspace } from "./canvas_workspace_fixture.js";
import { flush } from "./data_fakes.js";
import {
  ACTION,
  renderElementShell,
  TOOLBAR,
  type Seen,
} from "./element_canvas_fixture.js";
import { FRAME_SIZE, WORKSPACE_PAGE } from "./element_workspace_fixture.js";
import { NO_EDITS } from "./layers_input_fixture.js";
import { TITLES } from "./layers_pages_fixture.js";
import { measured, reader } from "./workspace_layers_fixture.js";

interface HighlightSeen extends Seen {
  inspection?: WorkspaceInspectionResult;
}

/** The workspace's frame, its Inspect, and its highlight, in Inspect. */
function HighlightWorkspace({
  data,
  plan,
  seen,
}: {
  data: WorkspaceData;
  plan: CanvasFramePlan;
  seen: HighlightSeen;
}) {
  const root = useShellRoot();
  const [state, dispatch] = useCanvasSelectionState("entry", undefined);
  seen.registry = useOptionalShellFrameRegistry();
  // The workspace's frames and views keep their identity between renders.
  const plans = useMemo(() => [plan], [plan]);
  const previewViews = useMemo(
    () => (plan.preview ? [plan.preview] : []),
    [plan],
  );
  const picks = useCanvasSelection({
    dispatch,
    mode: () => "inspect",
    plans,
    routed: {
      compact: false,
      path: data.entry.path,
      preview: "light",
      savedVariant: false,
      scheme: "light",
    },
    set: false,
    state,
  });
  seen.picks = picks;
  const views = useWorkspaceSelection({
    comparing: false,
    owner: "entry",
    data,
    frames: plans,
    chooseFrame: (frame) => picks.selectFrame(frame.key),
    picks,
    edited: NO_EDITS,
    previewViews,
    tab: "inspect",
    wide: true,
  });
  const workspaceRef = useRef<HTMLElement>(null);
  const highlightRef = useRef<HTMLElement>(null);
  const inspection = useWorkspaceInspection({
    owner: "entry",
    browse: false,
    canvas: { mode: views.mode, picks },
    comparisonActive: false,
    data,
    delivery: { status: "ready" },
    highlightRef,
    invalidSelection: false,
    onLabel: views.selectLabel,
    views: views.shown,
    workspaceRef,
  });
  seen.inspection = inspection;
  const [frame] = views.frames;
  return (
    <div ref={root?.ref}>
      {frame ? (
        <CanvasLiveFrame
          hasDarkFragments={false}
          overlay={views.canvas.overlay?.(frame, FRAME_SIZE)}
          plan={frame}
          size={FRAME_SIZE}
        />
      ) : null}
      <WorkspaceInspect
        model={{
          layers: views.layers,
          onSelectHolder: views.selectHolder,
          props: null,
          reveal: picks.state.reveal,
          selection: views.details,
          shown: true,
        }}
      />
      {inspection.overlay}
    </div>
  );
}

test("a press on a nested component's Layers row with Highlight components on moves the highlight's depth under the workspace's claim and still scrolls the frame's page", async (t) => {
  // The keys to which the frame's page scrolled, and the frame's highlights.
  const scrolls: string[] = [];
  const highlights: { keys: readonly string[]; mode: string }[] = [];
  const data: WorkspaceData = {
    ...workspace("components/action", true),
    components: [...TITLES].map(([path, title]) => ({ path, title })),
  };
  const seen: HighlightSeen = {};
  const { container, registry } = await renderElementShell(
    t,
    {
      page: WORKSPACE_PAGE,
      shape: (mounted) => {
        measured([])(mounted);
        mounted.scrollTo = async (key) => {
          scrolls.push(key);
        };
        mounted.highlight = async (keys, mode) => {
          highlights.push({ keys: [...keys], mode });
        };
      },
    },
    seen,
    (plan) => <HighlightWorkspace data={data} plan={plan} seen={seen} />,
  );
  act(() => seen.inspection?.toggle());
  await act(flush);
  // The outermost depth: the Toolbar, and the Action that the entry writes
  // into the Toolbar's slot.
  assert.deepEqual(highlights.at(-1), {
    keys: [TOOLBAR, ACTION],
    mode: "pick",
  });
  const claim = registry.inspection.getSnapshot().active;
  assert.equal(claim?.kind, "workspace");
  await reader(container).open("Toolbar · top");
  // React renders the press, and runs its effects, before the page scroll
  // resumes, as in a browser.
  fireEvent.click(
    within(container).getByRole("treeitem", { name: "Action · save" }),
  );
  await act(flush);
  assert.deepEqual(scrolls, [ACTION]);
  // The Toolbar holds the Action, so the Action's depth holds it alone.
  assert.deepEqual(highlights.at(-1), { keys: [ACTION], mode: "pick" });
  assert.equal(registry.inspection.getSnapshot().active, claim);
});
