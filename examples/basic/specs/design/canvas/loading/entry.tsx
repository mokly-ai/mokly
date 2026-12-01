import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { COMPONENT_NAVIGATION } from "../../parts/component_nav_data.js";
import {
  CANVAS_PAGES as C,
  type CanvasDestination,
} from "../parts/destinations.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { actionSetFrames } from "../parts/set_sketches.js";
import { CanvasShell } from "../parts/shell.js";
import { welcomeFrames } from "../parts/sketches.js";

import type { PendingDetails } from "./parts/details.js";
import { ActionStageStateInspect, StageStateInspect } from "./parts/inspect.js";
import { entryLoadingMetadata } from "./parts/metadata.js";
import { DetailsStage } from "./parts/stage_state.js";

/** A state of an entry whose detail has not arrived. */
type EntryState = "component" | "component-failed" | "failed" | "loading";

/**
 * The selected entry of each state, its artboard, and its detail: loading,
 * or failed, where Try again opens the same entry loading.
 */
const STATES = {
  loading: {
    subject: "welcome",
    design: C.loadingEntry,
    details: { status: "loading" },
  },
  failed: {
    subject: "welcome",
    design: C.loadingEntryFailed,
    details: { status: "failed", retry: C.loadingEntry },
  },
  component: {
    subject: "action",
    design: C.loadingEntryComponent,
    details: { status: "loading" },
  },
  "component-failed": {
    subject: "action",
    design: C.loadingEntryComponentFailed,
    details: { status: "failed", retry: C.loadingEntryComponent },
  },
} as const satisfies Record<
  EntryState,
  {
    subject: "action" | "welcome";
    design: CanvasDestination;
    details: PendingDetails;
  }
>;

/**
 * What each depicted entry shows while its detail is pending: Welcome, a
 * screen, and the Action, a component that opens as its variant set, with
 * the row that the catalogue selects, the frames that the compact frame
 * picker lists, and the entry's Inspect.
 */
const PENDING_ENTRIES = {
  welcome: {
    entry: CANVAS_ENTRIES.welcome,
    row: "welcome",
    frames: welcomeFrames,
    Inspect: StageStateInspect,
  },
  action: {
    entry: CANVAS_ENTRIES.action,
    row: COMPONENT_NAVIGATION.action.id,
    frames: actionSetFrames,
    Inspect: ActionStageStateInspect,
  },
} as const;

/**
 * An entry, selected from All, while its stage waits for the entry's detail
 * or after that detail failed. The catalogue and Inspect stay in place, and
 * the stage holds the shipped state instead of the frames. The canvas holds
 * no section, so it has no zoom pill and the dock no Fit. On a phone, the
 * compact entry bar names the entry, a screen's frame picker picks its
 * frame, and the Inspect sheet is open, so the stage's state shows above it.
 */
function EntryStage({
  state,
  viewport,
}: {
  state: EntryState;
  viewport: ArtboardViewport;
}) {
  const { design, details, subject } = STATES[state];
  const { entry, frames, Inspect, row } = PENDING_ENTRIES[subject];
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: row }}
      design={design}
      entry={entry}
      panel={<Inspect details={details} />}
      sheet="panel"
      viewport={viewport}
    >
      <DetailsStage details={details} entry={entry} frames={frames()} />
    </CanvasShell>
  );
}

export const canvasEntryLoadingScreen = defineScreen({
  ...entryLoadingMetadata,
  description:
    "The canvas while the selected entry's detail loads: the catalogue and Inspect stay, and the stage holds one status line in place of the frames, with no zoom controls until a section arrives. Inspect's head shows Welcome's title, status, and Details rows at once, and Loading description… where the description stands. The same stage covers a replaced catalogue: after another deployment answers, it keeps loading until the new catalogue arrives.",
  ...artboardStates(
    {
      state: "loading",
      title: "Loading",
      desktop: <EntryStage state="loading" viewport="desktop" />,
      mobile: <EntryStage state="loading" viewport="mobile" />,
    },
    [
      {
        description:
          "The entry's detail could not be loaded. The catalogue and Inspect stay in place, the stage holds no zoom controls, and Try again loads the detail again, which shows the loading stage. In Inspect, the head reads Description couldn’t be loaded., Props and Usage each say that they could not be loaded, each with the same Try again, and Components and Highlight components keep waiting for the component preview.",
        desktop: <EntryStage state="failed" viewport="desktop" />,
        mobile: <EntryStage state="failed" viewport="mobile" />,
        rationale:
          "Recovery states are reached by readers who are already lost, so they keep the chosen appearance, the catalogue, and the right panel instead of resetting to a bare page.",
        slug: "failed",
        title: "Entry unavailable",
      },
      {
        description:
          "The Action, a component, while its detail loads: the stage holds the status line in place of its variant set, and the compact entry bar names the Action with no frame picker, because no frame is picked. Inspect's head shows the Component tag and the Details rows at once, and Loading description… where the description stands. Props and Usage wait too.",
        desktop: <EntryStage state="component" viewport="desktop" />,
        mobile: <EntryStage state="component" viewport="mobile" />,
        slug: "component",
        title: "Component loading",
      },
      {
        description:
          "The Action's detail could not be loaded: the stage says that the component could not be shown, the head reads Description couldn’t be loaded., and Props and Usage say that they could not be loaded. Each Try again loads the detail again, which shows the component loading.",
        desktop: <EntryStage state="component-failed" viewport="desktop" />,
        mobile: <EntryStage state="component-failed" viewport="mobile" />,
        slug: "component-failed",
        title: "Component unavailable",
      },
    ],
  ),
  slug: "entry",
  rationale:
    "The catalogue index names the entry, its views, and the Details rows that it holds, so the catalogue row, Inspect's title, status, and those rows, and the compact entry bar with its frame picker show at once. The entry's detail carries the description, the rationale, and the related docs, as it carries the frames, Props, Usage, and Components, so they all wait for it. The zoom controls act only on a section, so they wait with the frames.",
  title: "Entry loading",
});
