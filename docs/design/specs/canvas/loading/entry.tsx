import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { COMPONENT_NAVIGATION } from "../../parts/component_nav_data.js";
import { detailsFrames } from "../parts/changes_sketches.js";
import {
  CANVAS_PAGES as C,
  type CanvasDestination,
} from "../parts/destinations.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import type { CanvasFrameSpec } from "../parts/frames.js";
import { lateFrames } from "../parts/late_frames.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { actionSetFrames } from "../parts/set_sketches.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS, SET_FITS, welcomeFrames } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

import type { PendingDetails } from "./parts/details.js";
import { ActionStageStateBrowse, StageStateBrowse } from "./parts/inspect.js";
import { LiveFailedStage } from "./parts/live.js";
import { DetailsStage } from "./parts/stage_state.js";

/** A state of an entry whose detail has not arrived. */
type EntryState =
  "component" | "component-failed" | "failed" | "loading" | "switch";

/**
 * The selected entry of a state, its artboard, its detail, and the stage
 * before the click, whose pages the late frames keep.
 */
interface EntryStateSpec {
  subject: "action" | "welcome";
  design: CanvasDestination;
  details: PendingDetails;
  /** The frames of the stage before the click; none on a first page load. */
  previous?: () => CanvasFrameSpec[];
}

/**
 * The state of each artboard: the detail loads, on a first page load or
 * after a switch from Details, or it failed, where Try again opens the same
 * entry loading.
 */
const STATES: Record<EntryState, EntryStateSpec> = {
  loading: {
    subject: "welcome",
    design: C.loadingEntry,
    details: { status: "loading" },
  },
  switch: {
    subject: "welcome",
    design: C.loadingEntrySwitch,
    details: { status: "loading" },
    previous: () => detailsFrames({ inert: true }),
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
};

/**
 * What each depicted entry shows while its detail is pending: Welcome, a
 * screen, and the Action, a component that opens as its variant set, with
 * the row that the catalogue selects, the frames that the index places,
 * the zooms that fit them, on a desktop and in the compact form, and the
 * entry's Browse.
 */
const PENDING_ENTRIES = {
  welcome: {
    entry: CANVAS_ENTRIES.welcome,
    row: "welcome",
    frames: welcomeFrames,
    fit: { zoom: FITS.welcome, compact: FITS.phone },
    Browse: StageStateBrowse,
  },
  action: {
    entry: CANVAS_ENTRIES.action,
    row: COMPONENT_NAVIGATION.action.id,
    frames: actionSetFrames,
    fit: { zoom: SET_FITS.action.zoom, compact: SET_FITS.action.phoneSet },
    Browse: ActionStageStateBrowse,
  },
} as const;

/**
 * An entry, selected from All, while its detail loads or after it failed. A
 * full page load opens Browse, so the catalogue and Browse stay in place.
 * While the detail loads, the stage holds the entry's section from the
 * catalogue index, with the zoom pill and the dock's Fit, and each frame is
 * late: it keeps the page of the previous stage's frame at its place, or
 * holds no page. After a failure, the stage holds the shipped failure in
 * place of the section, with no zoom controls. On a phone, the compact entry
 * bar names the entry, a screen's frame picker picks its frame, and the
 * Browse sheet is open.
 */
function EntryStage({
  state,
  viewport,
}: {
  state: EntryState;
  viewport: ArtboardViewport;
}) {
  const { design, details, previous, subject } = STATES[state];
  const { Browse, entry, fit, frames, row } = PENDING_ENTRIES[subject];
  const loading = details.status === "loading";
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: row }}
      compactZoom={loading ? fit.compact : undefined}
      design={design}
      entry={entry}
      panel={<Browse details={details} />}
      sheet="panel"
      tab="browse"
      viewport={viewport}
      zoom={loading ? fit.zoom : undefined}
    >
      {details.status === "failed" ? (
        <DetailsStage details={details} entry={entry} frames={frames()} />
      ) : (
        <CanvasStage
          entry={entry}
          frames={lateFrames(frames(), previous?.())}
          zoom={fit.zoom}
        />
      )}
    </CanvasShell>
  );
}

export const canvasEntryLoadingScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "The canvas on a first page load of Welcome, one second after its frames started to load: the catalogue and Browse stay, and the stage shows Welcome's section from the catalogue index at once, with its head, its four frames at their sizes, their labels, the zoom pill, and the dock's Fit. Each frame is late and has no earlier page, so it holds Loading… alone in its middle, and the stage has one Loading preview… status for a screen reader. A late frame takes no input. A frame whose page paints within one second shows no loading state. Browse's head shows Welcome's title, status, and Details rows from the index at once, and Loading description… while the description waits for the detail. The Changes section offers the compare modes, and its comparison details wait for the detail too.",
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
          "A switch from Details to Welcome, one second after the click: the catalogue row, the section head, and Browse's head name Welcome at once, and each frame keeps Details' page at its place until Welcome's page paints. The late frames dim that page and hold Loading… in their middle. On a phone, the picked frame keeps its page in the same way.",
        desktop: <EntryStage state="switch" viewport="desktop" />,
        mobile: <EntryStage state="switch" viewport="mobile" />,
        slug: "switch",
        title: "Switch",
      },
      {
        description:
          "The entry's detail could not be loaded. The catalogue and Browse stay in place, the stage holds no zoom controls, and Try again loads the detail again, which shows the loading stage. In Browse, the head reads Description couldn’t be loaded. with the same Try again, and Highlight components keeps waiting for the component preview.",
        desktop: <EntryStage state="failed" viewport="desktop" />,
        mobile: <EntryStage state="failed" viewport="mobile" />,
        slug: "failed",
        title: "Entry unavailable",
      },
      {
        description:
          "The Action, a component, on a first page load: the stage shows its variant set from the catalogue index, with the zoom pill and the dock's Fit, and each late frame holds Loading… alone. On a phone, the whole set shows, and the compact entry bar names the Action with no frame picker, because no frame is picked. Browse's head shows the Component tag and the Details rows at once, and Loading description… where the description stands.",
        desktop: <EntryStage state="component" viewport="desktop" />,
        mobile: <EntryStage state="component" viewport="mobile" />,
        slug: "component",
        title: "Component loading",
      },
      {
        description:
          "The Action's detail could not be loaded: the stage says that the component could not be shown, and Browse's head reads Description couldn’t be loaded. Each Try again loads the detail again, which shows the component loading.",
        desktop: <EntryStage state="component-failed" viewport="desktop" />,
        mobile: <EntryStage state="component-failed" viewport="mobile" />,
        slug: "component-failed",
        title: "Component unavailable",
      },
      {
        description:
          "Welcome on Browse after its live screens did not start. The catalogue, the section, and Browse stand as on the overview. Each frame keeps its static page, clear and open to input, and a note at its bottom reads This screen could not start. with Try again, which starts the live screen again and shows Welcome as the overview does. On a phone, the picked frame holds the same note.",
        desktop: <LiveFailedStage viewport="desktop" />,
        mobile: <LiveFailedStage viewport="mobile" />,
        slug: "live-failed",
        title: "Live screen did not start",
      },
    ],
  ),
  slug: "entry",
  title: "Entry loading",
});
