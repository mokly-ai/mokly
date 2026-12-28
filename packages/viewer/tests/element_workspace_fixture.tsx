/**
 * A workspace's selection views around a page with element details, in a
 * live shell: the frame of the page with the overlay that the workspace
 * gives its canvas, Inspect with the Selection section that the workspace
 * gives, and the compact layout's pill. The page is `listedPage` of
 * `element_canvas_fixture.tsx`, whose Action records the line where the
 * entry uses it, on the frame of the Action's set that the test chooses. The
 * routed entry is the Action, as on the Action's component page. The
 * component titles are those of the Layers fixtures. The test can render the
 * same workspace again in another tab. With `presence`, the workspace reports
 * its selection to that stage presence.
 */

import type { TestContext } from "node:test";

import { useMemo } from "react";

import type { CanvasFramePlan } from "../src/shell/canvas_frames.js";
import { CanvasLiveFrame } from "../src/shell/canvas_live_frame.js";
import type { CanvasMode } from "../src/shell/canvas_modes.js";
import { useOptionalShellFrameRegistry } from "../src/shell/frame_registry.js";
import { useShellRoot } from "../src/shell/root_context.js";
import {
  StagePresenceContext,
  type StagePresence,
} from "../src/shell/stage_presence.js";
import { useShellStore, type ShellStore } from "../src/shell/store_context.js";
import {
  useCanvasSelection,
  useCanvasSelectionState,
} from "../src/shell/use_canvas_selection.js";
import type { WorkspaceData } from "../src/shell/workspace_data.js";
import { WorkspaceInspect } from "../src/shell/workspace_inspect.js";
import { useWorkspaceSelection } from "../src/shell/workspace_selection_view.js";

import { workspace } from "./canvas_workspace_fixture.js";
import {
  PAGE,
  renderElementShell,
  type ElementShellOptions,
  type Seen,
} from "./element_canvas_fixture.js";
import { NO_EDITS } from "./layers_input_fixture.js";
import { TITLES } from "./layers_pages_fixture.js";

/** The size that the workspace's canvas gives the frame. */
export const FRAME_SIZE = { width: 320, height: 240 };

/** Where the entry uses the page's Action. */
export const ACTION_USE = { path: "specs/catalogue.tsx", line: 27, column: 7 };

/** The page, whose Action records the line where the entry uses it. */
export const WORKSPACE_PAGE = {
  ...PAGE,
  usage: {
    ...PAGE.usage,
    instances: PAGE.usage.instances.map((record) =>
      record.componentId === "components/action"
        ? { ...record, source: ACTION_USE }
        : record,
    ),
  },
};

/** What the test reads of the workspace after each step. */
export interface WorkspaceSeen extends Seen {
  store?: ShellStore;
  views?: ReturnType<typeof useWorkspaceSelection>;
}

/** The workspace's data, with the titles of every component of the page. */
function workspaceData(): WorkspaceData {
  const data = workspace("components/action", true);
  return {
    ...data,
    components: [...TITLES].map(([path, title]) => ({ path, title })),
  };
}

/** The frame, Inspect, and the pill of a workspace in a tab. */
function Workspace({
  data,
  mode,
  plan,
  seen,
  wide,
}: {
  data: WorkspaceData;
  mode: CanvasMode;
  plan: CanvasFramePlan;
  seen: WorkspaceSeen;
  wide: boolean;
}) {
  const root = useShellRoot();
  const [state, dispatch] = useCanvasSelectionState("entry", undefined);
  seen.registry = useOptionalShellFrameRegistry();
  seen.store = useShellStore();
  // The workspace's frames keep their identity between renders.
  const plans = useMemo(() => [plan], [plan]);
  const picks = useCanvasSelection({
    dispatch,
    mode: () => mode,
    plans,
    routed: {
      compact: !wide,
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
    comparing: mode === "compare",
    owner: "entry",
    data,
    frames: plans,
    chooseFrame: (frame) => picks.selectFrame(frame.key),
    picks,
    edited: NO_EDITS,
    previewViews: [],
    tab: mode === "compare" ? "browse" : mode,
    wide,
  });
  seen.views = views;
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
          shown: mode === "inspect",
        }}
      />
      {views.pill}
    </div>
  );
}

/** Render the workspace of the page in `mode`, wide unless `wide` is false. */
export async function renderElementWorkspace(
  t: TestContext,
  {
    mode = "inspect",
    presence,
    wide = true,
    ...options
  }: ElementShellOptions & {
    mode?: CanvasMode;
    presence?: StagePresence;
    wide?: boolean;
  } = {},
) {
  const data = workspaceData();
  const seen: WorkspaceSeen = {};
  const workspace = (tab: CanvasMode) => (plan: CanvasFramePlan) => (
    <StagePresenceContext.Provider value={presence}>
      <Workspace data={data} mode={tab} plan={plan} seen={seen} wide={wide} />
    </StagePresenceContext.Provider>
  );
  const shell = await renderElementShell(
    t,
    { page: WORKSPACE_PAGE, ...options },
    seen,
    workspace(mode),
  );
  /** Render the same workspace again in another tab, which keeps its state. */
  const showTab = (tab: CanvasMode) => shell.rerender(workspace(tab));
  return { ...shell, seen, showTab };
}
